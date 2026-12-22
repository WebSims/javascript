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
    // The words and the place are told as the parser tells them.
    if (part.type === 'ReturnStatement' && !inFunction) {
        const at = part.loc?.start
        throw Object.assign(new SyntaxError(`'return' not in a function${at ? ` (${at.line}:${at.column})` : ''}`), at ? { loc: at } : null)
    }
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

const PLACE = /\((\d+):(\d+)\)$/

// The mistake of the wrapped code, with its places moved back to the code as written.
// undefined when it has no place, or when it is the mistake of the code as written: an await
// in a function that is not async stops both.
const moveError = (inside: unknown, code: string, written: unknown): Error | undefined => {
    const lines = code.split('\n')
    const move = (line: number, column: number): Place => line > lines.length
        ? { line: lines.length, column: lines[lines.length - 1].length }
        : { line, column: line === 1 ? Math.max(0, column - BEFORE.length) : column }
    const texts = inside instanceof Error ? inside.message.split('\n') : []
    const first = PLACE.exec(texts[0] ?? '')
    if (!first) return undefined
    const at = move(Number(first[1]), Number(first[2]))
    const stop = (written as { loc?: Place } | null)?.loc
    if (stop?.line === at.line && stop.column === at.column) return undefined
    // The parser's pictures of the code show the wrapper, so only its words are kept.
    const told = texts.filter((text, index) => index === 0 || text.startsWith('note:')).map(text => text.replace(PLACE, (_, line: string, column: string) => {
        const place = move(Number(line), Number(column))
        return `(${place.line}:${place.column})`
    }))
    return Object.assign(new SyntaxError(told.join('\n')), { loc: at })
}

// The code as it is written, or inside the wrapper when it has an await at its top level.
const parseWhole = (code: string): Parsed => {
    try {
        return parse(code, { tokens: true }) as Parsed
    } catch (error) {
        if (!/\bawait\b/.test(code)) throw error
        try {
            return parseWrapped(code) as Parsed
        } catch (inside) {
            // The parser stops at the first await of the top level, which is no mistake. What
            // else is wrong shows when each await is another word that fits in its place:
            // `void ` is as long, so every place stays where it is.
            if (!/\bfor\s+await\b/.test(code)) parse(code.replace(/\bawait\b/g, 'void '), { tokens: true })
            // Nothing else: an await is in a place of its own where it does not work.
            throw moveError(inside, code, error) ?? error
        }
    }
}

// hermes-parser also refuses code that gives a const variable a new value (`const a = 1; a = 2`).
// JavaScript itself reads such code and only throws when that line runs: a TypeError the
// program can catch, and the simulator can explain. So when code does not parse, it is tried
// with `let` in place of every `const`: same length, so every place in the tree stays right.
// The tree then gets its `const` back.
const CONST = 'const'
const LET = 'let  '

const isNode = (value: unknown): value is ESTree.Node & Placed => typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string'

// Calls `visit` for every part of the tree.
const walk = (value: unknown, visit: (node: ESTree.Node & Placed, parent: ESTree.Node | null) => void, parent: ESTree.Node | null = null) => {
    if (typeof value !== 'object' || value === null) return
    if (Array.isArray(value)) {
        for (const item of value) walk(item, visit, parent)
        return
    }
    const node = isNode(value) ? value : null
    if (node) visit(node, parent)
    for (const [key, item] of Object.entries(value)) {
        if (key !== 'range' && key !== 'loc' && key !== 'parent' && key !== 'tokens' && key !== 'comments') walk(item, visit, node ?? parent)
    }
}

const parseWithConst = (code: string): ESTree.Program | null => {
    if (!/\bconst\b/.test(code)) return null
    // First with every word `const` replaced, also in a text or a comment: that finds where
    // the real ones are, the ones that start a declaration.
    let loose: Parsed
    try {
        loose = parseWhole(code.replace(/\bconst\b/g, LET))
    } catch {
        return null
    }
    const starts = new Set<number>()
    let isComplete = true
    walk(loose.body, (node, parent) => {
        const start = node.range?.[0]
        if (node.type !== 'VariableDeclaration' || start === undefined || !code.startsWith(CONST, start)) return
        starts.add(start)
        // A const without a value is a mistake that `let` would hide.
        const isLoopHead = (parent?.type === 'ForOfStatement' || parent?.type === 'ForInStatement') && parent.left === node
        if (!isLoopHead && node.declarations.some(declarator => !declarator.init)) isComplete = false
    })
    if (!isComplete || starts.size === 0) return null

    // Then with only the real ones replaced, so texts and comments are as written.
    let text = code
    for (const start of starts) text = text.slice(0, start) + LET + text.slice(start + CONST.length)
    let program: Parsed
    try {
        program = parseWhole(text)
    } catch {
        return null
    }
    walk(program.body, node => {
        if (node.type === 'VariableDeclaration' && node.range && starts.has(node.range[0])) node.kind = 'const'
    })
    for (const token of (program.tokens ?? []) as (Placed & { type: string, value: string })[]) {
        if (!token.range || !starts.has(token.range[0])) continue
        const longer = CONST.length - token.value.length
        token.type = 'Keyword'
        token.value = CONST
        token.range = [token.range[0], token.range[1] + longer]
        if (token.loc) token.loc = { ...token.loc, end: { ...token.loc.end, column: token.loc.end.column + longer } }
    }
    return program as ESTree.Program
}

// Throws where the code has a mistake.
export const parseCode = (code: string): ESTree.Program => {
    try {
        return parseWhole(code) as ESTree.Program
    } catch (error) {
        const program = parseWithConst(code)
        if (!program) throw error
        return program
    }
}
