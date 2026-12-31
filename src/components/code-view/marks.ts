import { Range } from '@/components/code-view/source'

// A part of the code as it stands on screen: where it is in the source, what type of node it
// is, and the cheat sheet entry that explains it.
export type PartRef = {
    range: Range
    type?: string
}

export type PartInfo = {
    range: Range
    type: string
    // the entry of the part itself or, when it has none, of the part around it
    id: string | null
    label: string
}

export type Marked = {
    id: string
    type: string
    range: Range
}

export const isSamePart = (a: PartRef | null | undefined, b: PartRef | null | undefined) =>
    Boolean(a && b && a.range[0] === b.range[0] && a.range[1] === b.range[1] && (!a.type || !b.type || a.type === b.type))

// True for an entry and everything below it: 'exp-read' holds 'exp-read-var'.
export const isUnder = (id: string, parent: string) => id === parent || id.startsWith(`${parent}-`)

// Names only stand for an entry when they are one: a variable that is read.
// The name of a function, of an input or of a variable that changes belongs to the part around it.
const NAME_ENTRIES = ['exp-read-var', 'data-value-undefined']

type Raw = {
    id: string
    type: string
    // the place in the list of the closest part around this one, if any
    parent: number | null
}

// Says which parts count for their cheat sheet entry. A part that only repeats what the part
// around it says is an echo and does not count: the `result = fib(4)` inside `let result = fib(4)`,
// or a property inside an object. A call inside a call is no echo: both are calls.
// Parts come in the order they are written, so a part comes after the parts around it.
export const dropEchoes = (parts: Raw[]): boolean[] => {
    const counted: boolean[] = []
    parts.forEach((part, index) => {
        if (part.type === 'Identifier' && !NAME_ENTRIES.includes(part.id)) {
            counted[index] = false
            return
        }
        let around = part.parent
        while (around !== null && !(counted[around] && parts[around].id === part.id)) around = parts[around].parent
        counted[index] = around === null || parts[around].type === part.type
    })
    return counted
}

const toRange = (key: string | undefined): Range | null => {
    const [start, end] = (key ?? '').split(':').map(Number)
    return Number.isFinite(start) && Number.isFinite(end) ? [start, end] : null
}

export const readPart = (element: HTMLElement): PartInfo | null => {
    const range = toRange(element.dataset.range)
    if (!range) return null
    const entry = element.closest<HTMLElement>('[data-cheat-sheet-id]')
    return {
        range,
        type: element.dataset.node ?? '',
        id: entry?.dataset.cheatSheetId ?? null,
        label: element.dataset.label ?? '',
    }
}
