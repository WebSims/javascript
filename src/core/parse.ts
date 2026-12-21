import * as ESTree from 'estree'
import { parse } from 'hermes-parser'

// Code as a tree of parts (ESTree), with its tokens.
//
// hermes-parser cannot read an await at the top level of a program. Code that has one is parsed
// inside an async function instead. The statements of that function then become the program, and
// every place in the tree moves back by the length of the wrapper's first part.

const BEFORE = '(async () => {'
const AFTER = '\n})()'
// How far behind the code the function's body ends: after the line break and the brace.
const CLOSING = 2

type Place = { line: number, column: number }
type Placed = { range?: [number, number], loc?: { start: Place, end: Place } }

const FUNCTIONS = ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']

// Moves a part of the tree, and every part inside it, back to where it stands in the code as
// written. `inFunction`: the part is inside a function of the code itself.
const moveBack = (value: unknown, seen: Set<object>, inFunction: boolean) => {
    if (typeof value !== 'object' || value === null || seen.has(value)) return
    seen.add(value)
    if (Array.isArray(value)) {
        for (const item of value) moveBack(item, seen, inFunction)
        return
    }
    const part = value as Placed & { type?: string }
    // A return outside every function is a mistake, which the wrapper would hide.
    if (part.type === 'ReturnStatement' && !inFunction) throw new SyntaxError('return outside of a function')
    if (part.range) part.range = [part.range[0] - BEFORE.length, part.range[1] - BEFORE.length]
    if (part.loc) {
        // Only the first line holds the wrapper's first part.
        const move = (place: Place): Place => place.line === 1 ? { ...place, column: place.column - BEFORE.length } : place
        part.loc = { ...part.loc, start: move(part.loc.start), end: move(part.loc.end) }
    }
    const inside = inFunction || FUNCTIONS.includes(part.type ?? '')
    for (const [key, item] of Object.entries(value)) {
        if (key !== 'range' && key !== 'loc') moveBack(item, seen, inside)
    }
}

type Parsed = Omit<ESTree.Program, 'comments'> & Placed & { tokens?: Placed[], comments?: Placed[] }

const parseWrapped = (code: string): ESTree.Program => {
    const wrapped = parse(BEFORE + code + AFTER, { tokens: true }) as Parsed
    const statement = wrapped.body.length === 1 ? wrapped.body[0] : undefined
    const call = statement?.type === 'ExpressionStatement' ? statement.expression : undefined
    const fn = call?.type === 'CallExpression' ? call.callee : undefined
    const end = BEFORE.length + code.length
    // Code that closes the wrapper itself, like `})(); (() => {`, is not what was written.
    if (fn?.type !== 'ArrowFunctionExpression' || fn.body.type !== 'BlockStatement' || (fn.body as Placed).range?.[1] !== end + CLOSING) {
        throw new SyntaxError('The code does not fit in one function')
    }
    const isInside = (item: Placed) => item.range !== undefined && item.range[0] >= BEFORE.length && item.range[1] <= end
    const program: Parsed = {
        ...wrapped,
        body: fn.body.body as ESTree.Program['body'],
        tokens: wrapped.tokens?.filter(isInside),
        comments: wrapped.comments?.filter(isInside),
    }
    const seen = new Set<object>()
    moveBack(program.body, seen, false)
    moveBack(program.tokens, seen, false)
    moveBack(program.comments, seen, false)
    const lines = code.split('\n')
    program.range = [0, code.length]
    program.loc = { ...wrapped.loc, start: { line: 1, column: 0 }, end: { line: lines.length, column: lines[lines.length - 1].length } }
    return program as ESTree.Program
}

// Throws where the code has a mistake.
export const parseCode = (code: string): ESTree.Program => {
    try {
        return parse(code, { tokens: true })
    } catch (error) {
        if (!/\bawait\b/.test(code)) throw error
        try {
            return parseWrapped(code)
        } catch {
            // The mistake is told for the code as written.
            throw error
        }
    }
}
