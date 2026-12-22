import * as ESTree from 'estree'
import { LOOPS, LoopNode, MAX_QUOTE, nameJumpTarget } from '@/core/stepViews/code'
import { findScopeIndexOf } from '@/core/stepViews/memory'
import type { FrameState, Moment, Tools } from '@/core/stepViews/reading'

// The words for what a loop goes through, and for `break` and `continue`.

type Loop = NonNullable<FrameState['loops']>[number]

// What a for...of or for...in loop takes in each round, in a word: an item of an array, a
// letter of a text, a property name of an object. With the name of what it goes through, when
// that is short.
export const nameLoopItems = (node: LoopNode, memory: Moment['memory'], src: Tools['src']): { kind: string, plural: string, of: string | null } | null => {
    if (node.type !== 'ForOfStatement' && node.type !== 'ForInStatement') return null
    const { right } = node
    const written = src(right)
    const of = written.length <= MAX_QUOTE / 2 ? written : null
    if (node.type === 'ForInStatement') return { kind: 'property name', plural: 'property names', of }
    const held = right.type === 'Identifier' ? memory.scopes[findScopeIndexOf(memory.scopes, right.name)]?.variables[right.name]?.value : undefined
    const isText = (held?.type === 'primitive' && typeof held.value === 'string') || (right.type === 'Literal' && typeof right.value === 'string') || right.type === 'TemplateLiteral'
    return isText ? { kind: 'letter', plural: 'letters', of } : { kind: 'item', plural: 'items', of }
}

// What a round of such a loop takes: "the first item of prices", "the next letter of word".
export const describeLoopSource = (loop: Loop | undefined, memory: Moment['memory'], src: Tools['src']) => {
    const items = loop ? nameLoopItems(loop.node, memory, src) : null
    return `the ${(loop?.rounds ?? 1) > 1 ? 'next' : 'first'} ${items?.kind ?? 'item'}${items?.of ? ` of ${items.of}` : ''}`
}

// A for...of or for...in loop ends because nothing is left: "prices has no more items".
export const describeLoopOut = (node: ESTree.Node, memory: Moment['memory'], src: Tools['src']) => {
    const items = nameLoopItems(node as LoopNode, memory, src)
    // A for await loop has said so already, a turn earlier.
    if (!items || (node as ESTree.ForOfStatement).await) return null
    return items.of && (node as ESTree.ForOfStatement).right.type === 'Identifier' ? `${items.of} has no more ${items.plural}` : `No more ${items.plural} are left`
}

// A loop as a sentence names it. Loops written inside each other get a word, so that the
// sentence says which one it is about: "the inner loop", "the outer loop".
export const nameLoop = (tools: Tools, loop: ESTree.Node | undefined) => {
    const place = loop && tools.nests.get(loop)
    return place ? `the ${place} loop` : 'the loop'
}

// " of the inner loop" after "Round 2". '' for a loop with no other loop around or inside it.
export const ofLoop = (tools: Tools, loop: ESTree.Node | undefined) => loop && tools.nests.has(loop) ? ` of ${nameLoop(tools, loop)}` : ''

// The loop or the switch a `break` or a `continue` leaves, as a sentence names it.
const nameTarget = (tools: Tools, statement: ESTree.BreakStatement | ESTree.ContinueStatement, target: ESTree.Node | undefined) =>
    target && tools.nests.has(target) && !statement.label ? nameLoop(tools, target) : statement.label ? `the ${target && nameJumpTarget(target) === 'switch' ? 'switch' : target && nameJumpTarget(target) ? 'loop' : 'block'} named ${statement.label.name}`
        : `the ${(target && nameJumpTarget(target)) ?? 'loop'}`

// The loop that runs around `loop` in this card.
const loopAround = (frame: FrameState, loop: ESTree.Node) => {
    const loops = frame.loops ?? []
    const index = loops.findIndex(item => (item.node as ESTree.Node) === loop)
    return index > 0 ? loops[index - 1].node as ESTree.Node : undefined
}

// A break in a loop that runs inside another loop ends only its own loop: " The outer loop goes on."
const describeLoopLeft = (tools: Tools, frame: FrameState, statement: ESTree.BreakStatement, target: ESTree.Node | undefined) => {
    const around = target && !statement.label && LOOPS.includes(target.type) ? loopAround(frame, target) : undefined
    return around ? ` ${nameLoop(tools, around).replace('t', 'T')} goes on.` : ''
}

// The step before a `break` or a `continue` runs.
export const describeJump = (tools: Tools, frame: FrameState, statement: ESTree.BreakStatement | ESTree.ContinueStatement) => {
    const target = tools.jumps.get(statement)
    const loop = frame.loops?.find(item => (item.node as ESTree.Node) === target)
    const word = `${statement.type === 'BreakStatement' ? 'break' : 'continue'}${statement.label ? ` ${statement.label.name}` : ''}`
    if (statement.type === 'ContinueStatement') {
        return `Next: ${word}. It skips the rest of ${loop ? `round ${loop.rounds}` : 'this round'}${statement.label ? ` of ${nameTarget(tools, statement, target)}` : ofLoop(tools, target)}.`
    }
    if (target?.type === 'SwitchStatement' && !statement.label) {
        const last = target.cases[target.cases.length - 1] as ESTree.SwitchCase | undefined
        const isLast = !!last && last.consequent.some(part => part === statement)
        return isLast ? `Next: ${word}. It ends the switch.` : `Next: ${word}. It ends the switch, so the cases below do not run.`
    }
    return `Next: ${word}. It ends ${nameTarget(tools, statement, target)} right away.${describeLoopLeft(tools, frame, statement, target)}`
}

// The step of a `break` or a `continue` that ran.
export const describeJumped = (tools: Tools, frame: FrameState, statement: ESTree.Node, kind: 'break' | 'continue') => {
    const target = statement.type === 'BreakStatement' || statement.type === 'ContinueStatement' ? tools.jumps.get(statement) : undefined
    const loop = frame.loops?.find(item => (item.node as ESTree.Node) === target)
    if (kind === 'continue') return loop ? `The rest of round ${loop.rounds}${ofLoop(tools, target)} is skipped.` : 'Skip to the next round of the loop.'
    if (target?.type === 'SwitchStatement') return 'The switch stops here.'
    const named = target && tools.nests.has(target) ? nameLoop(tools, target).slice(4) : target && nameJumpTarget(target)
    return loop && target ? `The ${named} stops here, in round ${loop.rounds}.` : 'Jump out now.'
}
