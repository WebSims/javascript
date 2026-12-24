import * as ESTree from 'estree'
import { LOOPS, LoopNode, MAX_QUOTE, nameJumpTarget } from '@/core/stepViews/code'
import { findScopeIndexOf } from '@/core/stepViews/memory'
import type { FrameState, Moment, Tools } from '@/core/stepViews/reading'
import { say } from '@/core/stepViews/level'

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

// What a loop goes through, when a sentence may name it: `prices`, `Object.entries(user)`, `[1, 2]`.
const PLAIN_SOURCE = /^([\w$.]+(\([\w$., "']*\))?|\[[\w$., "']*\])$/

// The words of an advanced learner for what a round takes.
const ADVANCED_KINDS: Record<string, { kind: string, plural: string }> = {
    'item': { kind: 'value', plural: 'values' },
    'letter': { kind: 'character', plural: 'characters' },
    'property name': { kind: 'key', plural: 'keys' },
}

// `kind` is the beginner's word, `plural` its plural when the sentence needs that.
const sayKind = (kind: string, plural?: string) => {
    const advanced = ADVANCED_KINDS[kind] as { kind: string, plural: string } | undefined
    if (!advanced) return plural ?? kind
    return plural ? say(plural, advanced.plural) : say(kind, advanced.kind)
}

// What a round of such a loop takes: "the first item of prices", "the next letter of word".
// Only a name, a call with plain inputs or a list of plain values is named: other code is not
// quoted, the stage marks it.
export const describeLoopSource = (loop: Loop | undefined, memory: Moment['memory'], src: Tools['src']) => {
    const items = loop ? nameLoopItems(loop.node, memory, src) : null
    const of = items?.of && PLAIN_SOURCE.test(items.of) ? ` of ${items.of}` : ''
    return `the ${(loop?.rounds ?? 1) > 1 ? 'next' : 'first'} ${sayKind(items?.kind ?? 'item')}${of}`
}

// A for...of or for...in loop ends because nothing is left: "prices has no more items".
export const describeLoopOut = (node: ESTree.Node, memory: Moment['memory'], src: Tools['src']) => {
    const items = nameLoopItems(node as LoopNode, memory, src)
    // A for await loop has said so already, a turn earlier.
    if (!items || (node as ESTree.ForOfStatement).await) return null
    const plural = sayKind(items.kind, items.plural)
    return items.of && (node as ESTree.ForOfStatement).right.type === 'Identifier' ? `${items.of} has no more ${plural}` : `No more ${plural} are left`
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
    target && tools.nests.has(target) && !statement.label ? nameLoop(tools, target) : statement.label ? `the ${target && nameJumpTarget(target) === 'switch' ? 'switch' : target && nameJumpTarget(target) ? 'loop' : 'block'} ${say('named', 'labeled')} ${statement.label.name}`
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
    return around ? ` ${nameLoop(tools, around).replace('t', 'T')} ${say('goes on', 'continues')}.` : ''
}

// The step before a `break` or a `continue` runs.
export const describeJump = (tools: Tools, frame: FrameState, statement: ESTree.BreakStatement | ESTree.ContinueStatement) => {
    const target = tools.jumps.get(statement)
    const loop = frame.loops?.find(item => (item.node as ESTree.Node) === target)
    const keyword = statement.type === 'BreakStatement' ? 'break' : 'continue'
    const word = say(`${keyword}${statement.label ? ` ${statement.label.name}` : ''}`, `a ${statement.label ? 'labeled ' : ''}${keyword} statement`)
    if (statement.type === 'ContinueStatement') {
        const of = statement.label ? ` of ${nameTarget(tools, statement, target)}` : ofLoop(tools, target)
        return say(
            `Next: ${word}. It skips the rest of ${loop ? `round ${loop.rounds}` : 'this round'}${of}.`,
            `Next: ${word}. It ends ${loop ? `iteration ${loop.rounds}` : 'this iteration'}${of} early and goes on with the next one.`,
        )
    }
    if (target?.type === 'SwitchStatement' && !statement.label) {
        const last = target.cases[target.cases.length - 1] as ESTree.SwitchCase | undefined
        const isLast = !!last && last.consequent.some(part => part === statement)
        return isLast ? say(`Next: ${word}. It ends the switch.`, `Next: ${word}. It exits the switch.`)
            : say(`Next: ${word}. It ends the switch, so the cases below do not run.`, `Next: ${word}. It exits the switch, so execution does not fall through to the cases below.`)
    }
    const left = describeLoopLeft(tools, frame, statement, target)
    return say(`Next: ${word}. It ends ${nameTarget(tools, statement, target)} right away.${left}`, `Next: ${word}. It terminates ${nameTarget(tools, statement, target)} immediately.${left}`)
}

// The step of a `break` or a `continue` that ran.
export const describeJumped = (tools: Tools, frame: FrameState, statement: ESTree.Node, kind: 'break' | 'continue') => {
    const target = statement.type === 'BreakStatement' || statement.type === 'ContinueStatement' ? tools.jumps.get(statement) : undefined
    const loop = frame.loops?.find(item => (item.node as ESTree.Node) === target)
    if (kind === 'continue') {
        return loop ? say(`The rest of round ${loop.rounds}${ofLoop(tools, target)} is skipped.`, `Iteration ${loop.rounds}${ofLoop(tools, target)} ends early.`)
            : say('Skip to the next round of the loop.', 'Control jumps to the next iteration.')
    }
    if (target?.type === 'SwitchStatement') return say('The switch stops here.', 'Control exits the switch.')
    const named = target && tools.nests.has(target) ? nameLoop(tools, target).slice(4) : target && nameJumpTarget(target)
    return loop && target ? say(`The ${named} stops here, in round ${loop.rounds}.`, `The ${named} terminates in iteration ${loop.rounds}.`)
        : say('Jump out now.', 'Control jumps out of the statement.')
}
