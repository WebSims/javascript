import * as ESTree from 'estree'
import type { Look } from '@/components/code-view/context'
import { Kind, Role, getKind } from '@/components/code-view/kinds'
import { Child, Slot, getChildNodes, withRole } from '@/components/code-view/nodes/types'
import { WITH_PARENS } from '@/components/code-view/pointing'
import { Range, RangedNode, splitAsides } from '@/components/code-view/source'
import { dropEchoes } from '@/components/code-view/marks'

// The parts of a program as a list, for the editor, which draws them on the text itself. The
// components in nodes/ draw the same parts one inside the other: a test keeps the two the same.

export type OutlinePart = {
    range: Range
    type: string
    role?: Role
    look: Look
    label: Kind['label']
    // the cheat sheet entry of the part itself
    id: string | null
    // the entry of the part or, when it has none, of the closest part around it that has one
    entry: string | null
    // the place in the list of the part around this one
    parent: number | null
    // A { } block has no box of its own: the part around it stands for it.
    isContents: boolean
    // the statements it holds, from the first to the last letter, when it holds any
    body: Range | null
    // counts for its cheat sheet entry, and does not only repeat the part around it
    isCounted: boolean
}

// The text that belongs to one part and to none of the parts inside it, like the `+` of `a + b`.
export type Sign = {
    range: Range
    // the part that keeps it sharp while the mouse is on it; null for a comment or a loose paren
    owner: number | null
}

export type Outline = {
    code: string
    // in the order they are written, a part after the parts around it
    parts: OutlinePart[]
    signs: Sign[]
}

const LEAVES = ['Identifier', 'PrivateIdentifier', 'Literal', 'ThisExpression', 'Super']
const CALLS = ['CallExpression', 'NewExpression']
const PLAIN = ['Program', 'BlockStatement', 'StaticBlock', 'ClassBody', 'CatchClause', 'Property', 'TemplateElement', 'VariableDeclarator', 'EmptyStatement']
const CONTENTS = ['BlockStatement', 'StaticBlock', 'ClassBody']
const ROWS = ['ClassExpression', 'MethodDefinition', 'PropertyDefinition', 'SwitchCase']

const getLook = (type: string): Look => {
    if (LEAVES.includes(type)) return 'leaf'
    if (CALLS.includes(type)) return 'call'
    if (PLAIN.includes(type)) return 'none'
    if (ROWS.includes(type) || /(Statement|Declaration)$/.test(type)) return 'statement'
    return /(Expression|Element|Pattern|Literal)$/.test(type) ? 'expression' : 'none'
}

const nameAs = (node: ESTree.Node | null | undefined, role: Role): Slot => (node?.type === 'Identifier' ? withRole(node, role) : node)

// The letters of a written text in a template: its quote and the `${` beside it are signs of the
// template.
const toLetters = (element: ESTree.TemplateElement): Slot => {
    const { range } = element as ESTree.TemplateElement & RangedNode
    const letters: Range = [range[0] + 1, range[1] - (element.tail ? 1 : 2)]
    return letters[0] < letters[1] ? { ...element, range: letters } : null
}

// The parts inside a node, each with what its name does there.
const getSlots = (node: RangedNode): Slot[] => {
    switch (node.type) {
        case 'AssignmentExpression':
            return [nameAs(node.left, 'write'), node.right]
        case 'AssignmentPattern':
            return [nameAs(node.left, 'parameter'), node.right]
        case 'CallExpression':
        case 'NewExpression':
            return [nameAs(node.callee, 'callee'), ...node.arguments]
        case 'CatchClause':
            return [nameAs(node.param, 'declaration'), node.body]
        case 'ClassDeclaration':
        case 'ClassExpression':
            return [withRole(node.id, 'class-name'), node.superClass, node.body]
        case 'FunctionDeclaration':
        case 'FunctionExpression':
            return [withRole(node.id, 'function-name'), ...node.params.map(param => nameAs(param, 'parameter')), node.body]
        case 'ArrowFunctionExpression':
            return [...node.params.map(param => nameAs(param, 'parameter')), node.body]
        case 'MemberExpression':
            return [node.object, node.computed ? node.property : withRole(node.property, 'property-key')]
        case 'MethodDefinition':
            return [node.computed ? node.key : withRole(node.key, 'method-name'), node.value]
        case 'PropertyDefinition':
            return [node.computed ? node.key : withRole(node.key, 'property-key'), node.value]
        case 'Property':
            if (node.shorthand) return [node.value]
            return [node.computed ? node.key : withRole(node.key, node.method ? 'method-name' : 'property-key'), node.value]
        case 'TemplateLiteral':
            return [...node.quasis.map(toLetters), ...node.expressions]
        case 'UpdateExpression':
            return [nameAs(node.argument, 'write')]
        case 'VariableDeclarator':
            return [nameAs(node.id, 'declaration'), node.init]
        default:
            return LEAVES.includes(node.type) || node.type === 'TemplateElement' ? [] : getChildNodes(node)
    }
}

const toChildren = (slots: Slot[]): Child[] => slots
    .filter(slot => !!slot)
    .map(slot => ('type' in slot ? { node: slot } : slot))
    .filter(({ node }) => Array.isArray((node as RangedNode).range))
    .sort((a, b) => (a.node as RangedNode).range[0] - (b.node as RangedNode).range[0])

const trim = (code: string, [start, end]: Range): Range | null => {
    const text = code.slice(start, end)
    if (text.trim() === '') return null
    return [start + text.length - text.trimStart().length, end - (text.length - text.trimEnd().length)]
}

// The inside of { }, or the statements under a `case 1:`.
const findBody = (code: string, node: RangedNode): Range | null => {
    const [start, end] = node.range
    if (CONTENTS.includes(node.type)) return trim(code, [code.indexOf('{', start) + 1, end - 1])
    if (node.type === 'SwitchStatement') return trim(code, [code.indexOf('{', (node.discriminant as RangedNode).range[1]) + 1, end - 1])
    if (node.type === 'SwitchCase') return trim(code, [code.indexOf(':', node.test ? (node.test as RangedNode).range[1] : start) + 1, end])
    return null
}

export const readOutline = (program: ESTree.Program, code: string): Outline => {
    const parts: OutlinePart[] = []
    const signs: Sign[] = []

    const visit = ({ node, role }: Child, parent: number | null) => {
        const { type, range } = node as RangedNode
        const kind = getKind(node, role)
        const index = parts.length
        const isContents = CONTENTS.includes(type)
        parts.push({
            range,
            type,
            role,
            look: getLook(type),
            label: kind.label,
            id: kind.cheatSheetId ?? null,
            entry: kind.cheatSheetId ?? (parent === null ? null : parts[parent].entry),
            parent,
            isContents,
            body: findBody(code, node as RangedNode),
            isCounted: false,
        })

        let owner: number | null = index
        while (owner !== null && parts[owner].isContents) owner = parts[owner].parent
        const hasParens = owner !== null && WITH_PARENS.test(parts[owner].type)
        const addSigns = (from: number, to: number) => {
            if (from >= to) return
            for (const { range, aside } of splitAsides(code, [from, to])) {
                if (code.slice(...range).trim() === '') continue
                signs.push({ range, owner: aside === 'comment' || (aside === 'paren' && !hasParens) ? null : owner })
            }
        }

        let cursor = range[0]
        for (const child of toChildren(getSlots(node as RangedNode))) {
            const inner = (child.node as RangedNode).range
            // a part that shares its place with one already read, like the name in `{ total }`
            if (inner[0] < cursor || inner[1] > range[1]) continue
            addSigns(cursor, inner[0])
            visit(child, index)
            cursor = inner[1]
        }
        // a name or a written value is one piece, whatever signs stand in it
        if (cursor === range[0] && (parts[index].look === 'leaf' || type === 'TemplateElement')) signs.push({ range, owner: index })
        else addSigns(cursor, range[1])
    }
    visit({ node: { ...program, range: [0, code.length] } as ESTree.Program }, null)

    // only the parts with an entry of their own can count for one
    const entries = parts.map((_, index) => index).filter(index => parts[index].id !== null)
    const places = new Map(entries.map((index, place) => [index, place]))
    const counted = dropEchoes(entries.map(index => {
        let around = parts[index].parent
        while (around !== null && !places.has(around)) around = parts[around].parent
        return { id: parts[index].id as string, type: parts[index].type, parent: around === null ? null : places.get(around) as number }
    }))
    entries.forEach((index, place) => { parts[index].isCounted = counted[place] })

    return { code, parts, signs }
}

// The part to show for a part that has no box of its own; nothing for the whole program.
export const toShownPart = ({ parts }: Outline, index: number | null): number | null => {
    let current = index
    while (current !== null && parts[current].isContents) current = parts[current].parent
    return current === null || parts[current].type === 'Program' ? null : current
}

// The smallest part that holds all of `range`: the part the caret stands in. Of parts that cover
// the same code, the inner one.
export const findPlace = (outline: Outline, range: Range): number | null => {
    let best: number | null = null
    outline.parts.forEach((part, index) => {
        if (part.range[0] > range[0] || part.range[1] < range[1]) return
        if (best === null || part.range[1] - part.range[0] <= outline.parts[best].range[1] - outline.parts[best].range[0]) best = index
    })
    return best
}

// What a part works on: the parts right inside it. The statements in its { } are one piece.
export const findOperands = ({ parts }: Outline, index: number): (number | Range)[] => {
    const operands: (number | Range)[] = []
    const { body } = parts[index]
    for (let at = index + 1; at < parts.length && parts[at].range[0] < parts[index].range[1]; at++) {
        if (parts[at].parent !== index) continue
        if (body && parts[at].range[0] >= body[0]) continue
        if (!parts[at].isContents) operands.push(at)
        else if (parts[at].body) operands.push(parts[at].body as Range)
    }
    if (body) operands.push(body)
    return operands
}
