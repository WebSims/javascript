import { MemoryCell, Shown, ValueType } from '@/core/stepViews'
import { isGhost } from '@/components/stage/faces'
import { MEMORY, clamp, fitValue, shorten } from '@/components/stage/geometry'

// What fits on the box of a variable: its name on the front, and its value inside. The stage
// needs to know before it draws: what does not fit is left out, not cut off at the edge.

// A name is cut after this many letters where room is short: on a narrow screen and on a tab.
// Beside the code a name has more room.
export const MAX_NAME_LENGTH = 9
const WIDE_NAME_LENGTH = 20
// However little room there is, a name is not cut to less than this.
const MIN_NAME_LENGTH = 5
const MAX_VALUE_LENGTH = 12
const NARROW_VALUE_LENGTH = 11

// what a variable holds, however it is named
export type Held = Pick<MemoryCell, 'value' | 'type' | 'ref' | 'mark' | 'keeps'>

export const EMPTY: Held = { value: '', type: 'empty', ref: undefined }

export const toShown = (cell: Held): Shown | null =>
    cell.type === 'empty' ? null : { text: cell.value, type: cell.type, ref: cell.ref, ...(cell.mark ? { mark: cell.mark } : null), keeps: cell.keeps }

// Whether a value is only a link to a thing that lives elsewhere: an object, an array, a promise
// or a function. Every other value is in the box itself.
export const isReference = (type: ValueType) => type === 'object' || type === 'array' || type === 'promise' || type === 'function'

// A short value is drawn in bigger letters, and so are the spirit of a function and the ghost of an object.
export const isBig = (value: Shown, text: string) => value.mark !== undefined || isGhost(value) || (text === value.text && text.length <= 5 && value.ref === undefined)

// How wide the parts of a variable's box are drawn, in pixels.
const PANEL_PAD = 11
// beside the label on the front, with the room in the label around the name
const FRONT_PAD = 38
// beside the value, inside the box
const OPEN_PAD = 28
const EMPTY_WIDTH = 44
const CHAR = 8.4
// the backpack of a kept variable, the lock of a const, and one letter of the printed words
const KEPT_BADGE = 22
const LOCK_BADGE = 20
const PRINT_CHAR = 6.6
const PRINT_GAP = 6
// the hole and the string at the end of a tag, and the badge at its start
const TAG_END = 13
const TAG_BADGE = 18
// the backpack on the tag of a function that keeps memory alive
const TAG_KEPT = 19
// the spirit of a function, which needs no tag, and the ghost of an object
const SPIRIT = 40
const GHOST = 38

// how wide a value is drawn with this text: its block, its spirit, its ghost or its tag
const getTokenWidth = (value: Shown, text: string) => isGhost(value) ? GHOST : value.mark !== undefined ? SPIRIT + (value.keeps !== undefined ? TAG_KEPT : 0) :
    Math.max(36, text.length * (isBig(value, text) ? 10.8 : CHAR) + 22 + (isReference(value.type) ? TAG_BADGE + TAG_END : 0) + (value.keeps !== undefined ? TAG_KEPT : 0))

type Named = Pick<MemoryCell, 'name' | 'kept' | 'block' | 'locked' | 'hiddenBy'>

// The words printed on the front of a box: the part of the code the variable lives in, like
// `for loop`, or that it is hidden for now.
export const getCaption = (cell: Named) =>
    cell.hiddenBy ? 'hidden' : cell.block === 'block' ? '{ } block' : cell.block ?? null

// the room the front has to keep beside the label
const getPrintWidth = (cell: Named) => {
    const caption = getCaption(cell)
    return (cell.kept !== undefined ? KEPT_BADGE : 0) + (cell.locked ? LOCK_BADGE : 0) + (caption ? caption.length * PRINT_CHAR + PRINT_GAP : 0)
}

// The name of a variable and the text of what it holds, each cut to fit. The name is on the
// front of the box and the value inside, so neither takes room from the other. `width` is how
// wide memory is beside the code. Without it the box is one of a narrow screen, which is as wide
// as what is on it and in it.
export const fitCell = (cell: Named, held: Held, width?: number): { name: string, text: string } => {
    const value = toShown(held)
    if (width === undefined) {
        // each sign takes the room of two letters of the name
        const badge = (cell.kept !== undefined ? 2 : 0) + (cell.locked ? 2 : 0)
        return { name: shorten(cell.name, MAX_NAME_LENGTH - badge), text: value ? fitValue(value, NARROW_VALUE_LENGTH) : '' }
    }
    const box = width - 2 * PANEL_PAD
    const nameRoom = Math.floor((box - FRONT_PAD - getPrintWidth(cell)) / CHAR)
    return {
        name: shorten(cell.name, clamp(nameRoom, MIN_NAME_LENGTH, WIDE_NAME_LENGTH)),
        text: value ? fitValue(value, MAX_VALUE_LENGTH) : '',
    }
}

// The room memory keeps at each side of the longest value, for the value it held before: a
// short number whole, or the start of a longer value.
const WAS_ROOM = 58

// How wide memory is beside the code, so that the longest name and the longest value can be
// read whole. `widestCell` is how many characters the longer of the two has.
export const getMemoryWidth = (widestCell: number) =>
    clamp(Math.ceil(2 * PANEL_PAD + OPEN_PAD + 22 + widestCell * CHAR + 2 * WAS_ROOM), MEMORY.width, MEMORY.maxWidth)

// How wide an old value is drawn, in pixels: one character, the token around the text, the
// badge of a link, and the arrow with the room around it.
const WAS = { char: 7.3, token: 15, badge: 14, arrow: 20, ghost: 24 }
// A long number or text is cut, but not to less than this.
const MIN_WAS_LENGTH = 3

// The text of an old value that fits in `room` pixels, or null when it does not fit.
export const fitWas = (value: Shown, room: number) => {
    if (isGhost(value)) return getWasWidth(value, value.text) <= room ? value.text : null
    const fixed = WAS.token + WAS.arrow + (value.ref !== undefined ? WAS.badge : 0)
    const max = Math.floor((room - fixed) / WAS.char)
    const text = fitValue(value, Math.max(max, MIN_WAS_LENGTH))
    return text.length <= max ? text : null
}

// how wide an old value with this text is drawn, with its arrow
const getWasWidth = (value: Shown, text: string) => isGhost(value) ? WAS.ghost + WAS.arrow : WAS.token + WAS.arrow + (value.ref !== undefined ? WAS.badge : 0) + text.length * WAS.char

const getHeldWidth = (cell: MemoryCell, width?: number) => {
    const value = toShown(cell)
    return value ? getTokenWidth(value, fitCell(cell, cell, width).text) : EMPTY_WIDTH
}

// The room beside a variable's value for the value it held before, in a memory that is `width`
// wide: the value lies in the middle of its box, the old one at its left.
export const getWasRoom = (cell: MemoryCell, width: number) =>
    (width - 2 * PANEL_PAD - OPEN_PAD - getHeldWidth(cell, width)) / 2

// on a narrow screen a box is as wide as its front or what it holds needs
const getNarrowWidth = (cell: MemoryCell) =>
    Math.max(FRONT_PAD + fitCell(cell, cell).name.length * CHAR + getPrintWidth(cell), OPEN_PAD + getHeldWidth(cell))

// The names that a scope makes at once are marked together, beside the code: one mark over their
// labels, from the first box to the last.
export type NameMark = {
    // the first row it covers, and how many
    from: number
    count: number
    // how wide it is, from the left of the boxes
    width: number
}

// what a mark covers beside the letters of the longest name: the label with its tapes
const MARK_PAD = 32

// The marks on these rows of memory, which is `width` wide. Rows that were there already part them.
export const markNames = (cells: MemoryCell[], width: number): NameMark[] => {
    const marks: NameMark[] = []
    cells.forEach((cell, row) => {
        if (!cell.changed || !cell.isMade) return
        const own = MARK_PAD + fitCell(cell, cell, width).name.length * CHAR
        const last = marks[marks.length - 1]
        if (last && last.from + last.count === row) {
            last.count++
            last.width = Math.max(last.width, own)
        } else marks.push({ from: row, count: 1, width: own })
    })
    return marks
}

const NARROW_GAP = 8
// The most room an old value gets on a narrow screen.
export const NARROW_WAS_ROOM = 110
// the room between an old value and what stands before it
const WAS_GAP = 6

export type NarrowRows = {
    // Where each row starts, and after those where the last row ends: `[0, 2, 3]` is a row of
    // two and a row of one.
    bounds: number[]
    // for every variable, the room its row has left for the value it held before
    wasRooms: number[]
}

// Where the variables that are shown start, when not all of them fit. `newest` is the start
// that shows the newest ones, `endFrom` says where the shown ones end for a start. The
// variable the step reads or changes comes first: the view starts there when it would be left
// out. So does the variable the line puts its value in, as long as the first one stays in view.
export const pickStart = (cells: MemoryCell[], newest: number, endFrom: (start: number) => number): number => {
    const touched = cells.findIndex(cell => cell.changed || cell.read)
    const target = cells.findIndex(cell => cell.isTarget)
    let start = touched !== -1 && touched < newest ? touched : newest
    if (target !== -1 && target < start && (touched === -1 || endFrom(target) > touched)) start = target
    return start
}

// The variables a wide memory shows: at most `maxRows` of them, as [first, end].
export const layWideCells = (cells: MemoryCell[], maxRows: number): [number, number] => {
    const first = pickStart(cells, Math.max(0, cells.length - maxRows), start => start + maxRows)
    return [first, Math.min(cells.length, first + maxRows)]
}

// On a narrow screen the variables stand in rows under the code, and only some may fit. Shown
// are the newest ones, or else the ones from the variable the step touches on. An old value
// never pushes a variable out: it shows only where its row has room. `width` is how wide the
// panel is.
export const layNarrowCells = (cells: MemoryCell[], width: number, rows = 1): NarrowRows => {
    const room = width - 2 * PANEL_PAD
    const widths = cells.map(getNarrowWidth)
    const getUsed = (from: number, end: number) => widths.slice(from, end).reduce((sum, item) => sum + item, 0) + Math.max(0, end - from - 1) * NARROW_GAP
    // how many fit in one row, from this one on: at least one
    const fill = (from: number, end = cells.length) => {
        let count = 1
        while (from + count < end && getUsed(from, from + count + 1) <= room) count++
        return Math.min(count, end - from)
    }
    // as many as fit in each row, from this one on
    const pack = (from: number) => {
        const bounds = [from]
        for (let row = 0; row < rows && bounds[row] < cells.length; row++) bounds.push(bounds[row] + fill(bounds[row]))
        return bounds
    }
    const endOf = (bounds: number[]) => bounds[bounds.length - 1]
    if (cells.length === 0) return { bounds: [0, 0], wasRooms: [] }
    let first = 0
    while (endOf(pack(first)) !== cells.length) first++
    let bounds = pack(pickStart(cells, first, start => endOf(pack(start))))
    // Two rows share the variables evenly when that fits: no row stays empty, and a variable
    // seldom changes its row when a value gets wider.
    if (rows === 2) {
        const [start, end] = [bounds[0], endOf(bounds)]
        const half = start + Math.ceil((end - start) / 2)
        if (end - start > 2 && fill(start, half) === half - start && fill(half, end) === end - half) bounds = [start, half, end]
    }
    const wasRooms = cells.map(() => 0)
    for (let row = 0; row + 1 < bounds.length; row++) {
        let spare = room - getUsed(bounds[row], bounds[row + 1])
        for (let index = bounds[row]; index < bounds[row + 1]; index++) {
            const { was } = cells[index]
            if (!was) continue
            wasRooms[index] = Math.min(NARROW_WAS_ROOM, spare - WAS_GAP)
            const text = fitWas(was, wasRooms[index])
            if (text) spare -= getWasWidth(was, text) + WAS_GAP
        }
    }
    return { bounds, wasRooms }
}
