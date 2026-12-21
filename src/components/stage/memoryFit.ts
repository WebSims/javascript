import { MemoryCell, Shown } from '@/core/stepViews'
import { MEMORY, fitValue } from '@/components/stage/geometry'

// What fits in a row of memory. The stage needs to know before it draws: what does not fit is
// left out, not cut off at the edge.

export const MAX_NAME_LENGTH = 9

// what a variable holds, however it is named
export type Held = Pick<MemoryCell, 'value' | 'type' | 'ref' | 'keeps'>

export const EMPTY: Held = { value: '', type: 'empty', ref: undefined }

export const toShown = (cell: Held): Shown | null =>
    cell.type === 'empty' ? null : { text: cell.value, type: cell.type, ref: cell.ref, keeps: cell.keeps }

// A long value gets less room when its variable has a long name, so both can be read.
export const fitSlot = (value: Shown, name: string) => fitValue(value, name.length > 6 ? 7 : 11)

// A short value is drawn in bigger letters.
export const isBig = (value: Shown, text: string) => text === value.text && text.length <= 5 && value.ref === undefined

// How wide an old value is drawn, in pixels: one character, the token around the text, the
// badge of a link, and the arrow with the room around it.
const WAS = { char: 7.3, token: 15, badge: 14, arrow: 20 }
// A long number or text is cut, but not to less than this.
const MIN_WAS_LENGTH = 3

// The text of an old value that fits in `room` pixels, or null when it does not fit.
export const fitWas = (value: Shown, room: number) => {
    const fixed = WAS.token + WAS.arrow + (value.ref !== undefined ? WAS.badge : 0)
    const max = Math.floor((room - fixed) / WAS.char)
    const text = fitValue(value, Math.max(max, MIN_WAS_LENGTH))
    return text.length <= max ? text : null
}

// how wide an old value with this text is drawn, with its arrow
const getWasWidth = (value: Shown, text: string) =>
    WAS.token + WAS.arrow + (value.ref !== undefined ? WAS.badge : 0) + text.length * WAS.char

// The small words over a variable's name: the part of the code it lives in, like `for loop`,
// or that it is hidden for now. On a narrow screen there is room for one word.
export const getCaption = (cell: MemoryCell, isNarrow: boolean) => {
    if (cell.hiddenBy) return isNarrow ? 'hidden' : `hidden in the ${cell.hiddenBy}`
    if (cell.block) return cell.block === 'block' ? '{ } block' : cell.block
    return null
}

// How wide the parts of a variable's row are drawn, in pixels.
const PANEL_PAD = 11
const ROW_PAD = 12
const EMPTY_WIDTH = 60
const getNameWidth = (cell: MemoryCell) => Math.min(cell.name.length, MAX_NAME_LENGTH) * 8.4 + (cell.kept !== undefined ? 22 : 0)
// on a narrow screen a row is as wide as the wider of the name and the words over it
const getNarrowNameWidth = (cell: MemoryCell) => Math.max(getNameWidth(cell), (getCaption(cell, true)?.length ?? 0) * 6.6) + (cell.block ? 4 : 0)
const getHeldWidth = (cell: MemoryCell) => {
    const value = toShown(cell)
    if (!value) return EMPTY_WIDTH
    const text = fitSlot(value, cell.name)
    return Math.max(36, text.length * (isBig(value, text) ? 10.8 : 8.4) + 22 + (value.ref !== undefined ? 18 : 0))
}

// The room beside a variable's value for the value it held before. The row is as wide as the
// panel allows: its name is on the left, its value on the right.
export const getWasRoom = (cell: MemoryCell) => MEMORY.width - 2 * PANEL_PAD - ROW_PAD - getNameWidth(cell) - getHeldWidth(cell) - 10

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

// On a narrow screen the variables stand in rows under the code, and only some may fit. Shown
// are the newest ones, or else the ones from the variable the step touches on. An old value
// never pushes a variable out: it shows only where its row has room. `width` is how wide the
// panel is.
export const layNarrowCells = (cells: MemoryCell[], width: number, rows = 1): NarrowRows => {
    const room = width - 2 * PANEL_PAD
    const widths = cells.map(cell => ROW_PAD + getNarrowNameWidth(cell) + 8 + getHeldWidth(cell))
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
    const touched = cells.findIndex(cell => cell.changed || cell.read)
    let bounds = pack(touched !== -1 && touched < first ? touched : first)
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
