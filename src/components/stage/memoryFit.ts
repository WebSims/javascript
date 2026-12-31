import { MemoryCell, Shown, ValueType } from '@/core/stepViews'
import { isGhost } from '@/components/stage/faces'
import { MEMORY, fitValue, shorten } from '@/components/stage/geometry'
import { MAX_PRINT, SMALL, WIDTH } from '@/components/stage/tray'

// What fits on the box of a variable: its name on the front, and its value inside. Every box is
// as wide as any other, so what does not fit is cut. The stage needs to know before it draws.

// A name is cut after this many letters on a tab, where room is short.
export const MAX_NAME_LENGTH = 9
// the longest name on a box, and on the smaller box of a property and of a narrow screen
const LABEL_LENGTH = 14
export const SMALL_LABEL_LENGTH = 12
// A name with more letters than this is written smaller.
export const LARGE_LABEL_LENGTH = 11

// what a variable holds, however it is named
export type Held = Pick<MemoryCell, 'value' | 'type' | 'ref' | 'mark' | 'keeps'>

export const EMPTY: Held = { value: '', type: 'empty', ref: undefined }

export const toShown = (cell: Held): Shown | null =>
    cell.type === 'empty' ? null : { text: cell.value, type: cell.type, ref: cell.ref, ...(cell.mark ? { mark: cell.mark } : null), keeps: cell.keeps }

// Whether a value is only a link to a thing that lives elsewhere: an object, an array, a promise
// or a function. Every other value is in the box itself.
export const isReference = (type: ValueType) => type === 'object' || type === 'array' || type === 'promise' || type === 'function'

// beside the boxes, inside the panel
const PANEL_PAD = 11
// the room between a box and what stands at its right
const SIDE_GAP = 8

type Named = Pick<MemoryCell, 'name' | 'kept' | 'block' | 'hiddenBy'>

// The words at the right of a box: the part of the code the variable lives in, like
// `for loop`, or that it is hidden for now.
export const getCaption = (cell: Named) =>
    cell.hiddenBy ? 'hidden' : cell.block === 'block' ? '{ } block' : cell.block ?? null

// how wide the backpack and the words at the right of a box are, with the room before them
const getSideWidth = (cell: Named) => {
    const caption = getCaption(cell)
    if (cell.kept === undefined && !caption) return 0
    return SIDE_GAP + (cell.kept !== undefined ? 20 : 0) + (caption ? caption.length * 6 : 0)
}

// The name of a variable and the text of what it holds, each cut to fit its box.
export const fitCell = (cell: Named, held: Held, isSmall = false): { name: string, text: string } => {
    const value = toShown(held)
    return {
        name: shorten(cell.name, isSmall ? SMALL_LABEL_LENGTH : LABEL_LENGTH),
        text: value ? fitValue(value, MAX_PRINT) : '',
    }
}

// The room beside the code for the value a variable held before, at the right of its box.
export const WAS_ROOM = MEMORY.width - 2 * PANEL_PAD - WIDTH - SIDE_GAP

// How wide an old value is drawn, in pixels: one character, the paper around the text, the
// badge of a link, and a ghost.
const WAS = { char: 7.3, token: 13, badge: 14, ghost: 24 }
// A long number or text is cut, but not to less than this.
const MIN_WAS_LENGTH = 3

// The text of an old value that fits in `room` pixels, or null when it does not fit.
export const fitWas = (value: Shown, room: number) => {
    if (isGhost(value)) return getWasWidth(value, value.text) <= room ? value.text : null
    const fixed = WAS.token + (value.ref !== undefined ? WAS.badge : 0)
    const max = Math.floor((room - fixed) / WAS.char)
    const text = fitValue(value, Math.max(max, MIN_WAS_LENGTH))
    return text.length <= max ? text : null
}

// how wide an old value with this text is drawn
const getWasWidth = (value: Shown, text: string) => isGhost(value) ? WAS.ghost : WAS.token + (value.ref !== undefined ? WAS.badge : 0) + text.length * WAS.char

// on a narrow screen: the smaller box, and what stands beside it
const getNarrowWidth = (cell: MemoryCell) => Math.ceil(WIDTH * SMALL) + getSideWidth(cell)

const NARROW_GAP = 8
// The most room an old value gets on a narrow screen.
export const NARROW_WAS_ROOM = 110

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
            wasRooms[index] = Math.min(NARROW_WAS_ROOM, spare - SIDE_GAP)
            const text = fitWas(was, wasRooms[index])
            if (text) spare -= getWasWidth(was, text) + SIDE_GAP
        }
    }
    return { bounds, wasRooms }
}
