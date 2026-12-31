import * as ESTree from 'estree'
import { ExecStep, FunctionObject, Heap, HeapObject } from '@/core/types'
import type { Flight, HeapItem, KeptMemory, Layer, ScrollItem } from '@/core/stepViews/types'
import type { Member, RangedNode } from '@/core/stepViews/code'

// The functions of the program as scrolls: papers with instructions that stand beside the main
// program. A scroll is only the code, as it was written: it has no memory and it never runs
// itself. A call is a copy of it that runs, on a card of its own.
//
// A variable does not hold the scroll. It holds the mark of the scroll: a symbol that no other
// function of the run has, not even one made from the very same code.

const MARKS = [...'ΩΨΔΣΦΛΞΘΠΓЖЮЯЭШЧБЦ']
// The functions a class or an object keeps to itself, like a method or a getter, take their
// symbols from a list of their own: most of them never show one.
const MEMBER_MARKS = [...'λψδξφπσθωμζβ']

const LOW_DIGITS = '₀₁₂₃₄₅₆₇₈₉'

// The symbol with this number. After the last one they start again, with a number: Ω, Ψ, … Ω₂.
export const toMark = (position: number, isMember = false) => {
    const marks = isMember ? MEMBER_MARKS : MARKS
    const round = Math.floor(position / marks.length)
    return marks[position % marks.length] + (round === 0 ? '' : [...String(round + 1)].map(digit => LOW_DIGITS[Number(digit)]).join(''))
}

// The way back from a mark to its number: the stage draws a sigil by it.
export const numberOfMark = (mark: string) => {
    const [symbol, ...digits] = [...mark]
    const isMember = MEMBER_MARKS.includes(symbol)
    const marks = isMember ? MEMBER_MARKS : MARKS
    const round = Number(digits.map(digit => LOW_DIGITS.indexOf(digit)).join('') || 1) - 1
    return { number: round * marks.length + Math.max(marks.indexOf(symbol), 0), isMember }
}

// The code of a function that the program wrote. undefined for one that JavaScript brings, and
// for one that bind() made: they have no code to show.
const codeOf = (object: HeapObject | undefined): RangedNode | undefined => {
    if (object?.type !== 'function' || object.native !== undefined || object.builtin || object.bound) return undefined
    return (object.classNode ?? object.node ?? undefined) as RangedNode | undefined
}

// Whether a function belongs to a class or is a getter or a setter. The class, or the object,
// is what the program works with: such a function has a scroll only while something links to it.
const isMemberOnly = (object: FunctionObject, members: Map<ESTree.Node, Member>) =>
    object.memberOf !== undefined || (!!object.node && ['get', 'set'].includes(members.get(object.node)?.kind ?? ''))

// The marks of the functions made so far, by their refs.
export const createMarks = (members: Map<ESTree.Node, Member>) => {
    const marks = new Map<number, string>()
    let count = 0
    let memberCount = 0
    return {
        get: (ref: number) => marks.get(ref),
        // Gives a mark to every new function among `refs`, and says which of them got one of a scroll.
        note: (heap: Heap, refs: Iterable<number>): number[] => {
            const made: number[] = []
            for (const ref of refs) {
                const object = heap[ref] as HeapObject | undefined
                if (marks.has(ref) || object?.type !== 'function' || !codeOf(object)) continue
                const isMember = isMemberOnly(object, members)
                marks.set(ref, toMark(isMember ? memberCount++ : count++, isMember))
                if (!isMember) made.push(ref)
            }
            return made
        },
    }
}

export type Marks = ReturnType<typeof createMarks>

// More scrolls than this are not drawn at once: a run can make a function in every round of a
// loop. Then the ones the step works with come first, then the newest.
export const MAX_SCROLLS = 5

type ScrollOptions = {
    marks: Marks
    // the refs of the functions that have a mark, in the order they were made
    refs: number[]
    members: Map<ESTree.Node, Member>
    // the functions nothing links to any more: they have left the stage
    gone: Set<number>
    // the functions the stage shows the mark of, and the ones among them the step works with
    linked: Set<number>
    active: Set<number>
}

const toScroll = (ref: number, object: FunctionObject, node: RangedNode, mark: string, members: Map<ESTree.Node, Member>): ScrollItem => {
    const member = object.node ? members.get(object.node) : undefined
    const own = 'id' in node && node.id ? (node.id as ESTree.Identifier).name : undefined
    return {
        ref,
        mark,
        type: object.classNode ? 'class' : 'function',
        name: own ?? object.name ?? member?.name ?? '',
        // a method starts at its name, before the ( where its function starts
        range: [member?.start ?? node.range[0], node.range[1]],
    }
}

// The scrolls that stand beside the main program at a step, in the order they were made.
export const collectScrolls = (step: ExecStep, { marks, refs, members, gone, linked, active }: ScrollOptions): ScrollItem[] => {
    const { heap } = step.memorySnapshot
    const found = [...new Set([...refs, ...linked])].sort((a, b) => a - b).flatMap(ref => {
        const object = heap[ref] as HeapObject | undefined
        const mark = marks.get(ref)
        const node = codeOf(object)
        return object?.type === 'function' && node && mark && !gone.has(ref) ? [toScroll(ref, object, node, mark, members)] : []
    })
    if (found.length <= MAX_SCROLLS) return found
    const drawn = new Set<number>()
    const wanted = [...active].filter(ref => found.some(item => item.ref === ref))
    for (const ref of [...wanted, ...found.map(item => item.ref).reverse()]) if (drawn.size < MAX_SCROLLS) drawn.add(ref)
    // the rest is counted, on a paper of its own at the end
    return [
        ...found.filter(item => drawn.has(item.ref)),
        { ref: -1, mark: '', type: 'function', name: '', range: [0, 0], more: found.length - MAX_SCROLLS },
    ]
}

// The functions the stage shows the mark of at a step (`linked`), and the ones among them the
// step works with (`active`). `called` is the function the step calls.
export const findMarked = (layers: Layer[], flights: Flight[], kept: KeptMemory[], objects: HeapItem[], called?: number) => {
    const active = new Set<number>(called === undefined ? [] : [called])
    const linked = new Set<number>()
    const addTo = (marked: Set<number>, values: { ref?: number, mark?: string }[]) => {
        for (const value of values) if (value.mark && value.ref !== undefined) marked.add(value.ref)
    }
    addTo(active, flights)
    for (const { fn, memory, subs, result } of layers) {
        addTo(active, [...(fn ? [fn] : []), ...memory.filter(cell => cell.changed || cell.read), ...subs, ...(result ? [result] : [])])
        addTo(linked, memory)
    }
    for (const { cells } of kept) addTo(linked, cells)
    for (const { entries } of objects) addTo(linked, entries)
    active.forEach(ref => linked.add(ref))
    return { active, linked }
}
