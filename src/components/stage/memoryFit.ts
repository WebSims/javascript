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
// On a narrow screen a row is as wide as what it holds, so the old value always has room.
export const NARROW_WAS_ROOM = 110

const getNarrowWas = (cell: MemoryCell) => {
    const text = cell.was ? fitWas(cell.was, NARROW_WAS_ROOM) : null
    return cell.was && text ? getWasWidth(cell.was, text) + 6 : 0
}

// On a narrow screen the variables stand in one row, and only some may fit. Shown are the
// newest ones, or else the ones from the variable the step touches on. Returns the first one
// shown and the one after the last. `width` is how wide the panel is.
export const pickNarrowCells = (cells: MemoryCell[], width: number): [number, number] => {
    const room = width - 2 * PANEL_PAD
    const widths = cells.map(cell => ROW_PAD + getNarrowNameWidth(cell) + 8 + getHeldWidth(cell) + getNarrowWas(cell))
    const fill = (from: number, step: 1 | -1) => {
        let used = 0
        let count = 0
        for (let index = from; index >= 0 && index < cells.length; index += step) {
            const next = used + widths[index] + (count > 0 ? NARROW_GAP : 0)
            if (next > room && count > 0) break
            used = next
            count++
        }
        return count
    }
    const start = cells.length - fill(cells.length - 1, -1)
    const touched = cells.findIndex(cell => cell.changed || cell.read)
    if (touched !== -1 && touched < start) return [touched, touched + fill(touched, 1)]
    return [start, cells.length]
}
