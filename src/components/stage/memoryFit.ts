import { MemoryCell, Shown } from '@/core/stepViews'
import { MEMORY, clamp, fitValue, shorten } from '@/components/stage/geometry'

// What fits in a row of memory. The stage needs to know before it draws: what does not fit is
// left out, not cut off at the edge.

// A name is cut after this many letters where room is short: in a row of a narrow screen and
// on a tab. Beside the code a name has more room.
export const MAX_NAME_LENGTH = 9
const WIDE_NAME_LENGTH = 14
// Where a name and a value do not both fit, neither is cut to less than this.
const MIN_NAME_LENGTH = 5
const MIN_VALUE_LENGTH = 5
const MAX_VALUE_LENGTH = 12

// what a variable holds, however it is named
export type Held = Pick<MemoryCell, 'value' | 'type' | 'ref' | 'mark' | 'keeps'>

export const EMPTY: Held = { value: '', type: 'empty', ref: undefined }

export const toShown = (cell: Held): Shown | null =>
    cell.type === 'empty' ? null : { text: cell.value, type: cell.type, ref: cell.ref, ...(cell.mark ? { mark: cell.mark } : null), keeps: cell.keeps }

// A short value is drawn in bigger letters, and so is the seal of a function.
export const isBig = (value: Shown, text: string) => value.mark !== undefined || (text === value.text && text.length <= 5 && value.ref === undefined)

// How wide the parts of a variable's row are drawn, in pixels.
const PANEL_PAD = 11
const ROW_PAD = 12
const ROW_GAP = 8
const EMPTY_WIDTH = 60
const CHAR = 8.4
const KEPT_BADGE = 22
const LOCK_BADGE = 17
const BLOCK_BAR = 4
const SEAL = 40

// how wide a value is drawn with this text: its token, and the badge of a link
const getTokenWidth = (value: Shown, text: string) => value.mark !== undefined ? SEAL + (value.keeps !== undefined ? KEPT_BADGE : 0) :
    Math.max(36, text.length * (isBig(value, text) ? 10.8 : CHAR) + 22 + (value.ref !== undefined ? 18 : 0))

type Named = Pick<MemoryCell, 'name' | 'kept' | 'block' | 'locked'>

// the room the signs beside a name take: the backpack of a kept variable, the lock of a const
const getBadgeWidth = (cell: Named) => (cell.kept !== undefined ? KEPT_BADGE : 0) + (cell.locked ? LOCK_BADGE : 0)

// The name of a variable and the text of what it holds, cut so that both fit in its row.
// `width` is how wide memory is beside the code. Without it the row is one of a narrow screen,
// which is as wide as what it holds: there a long value gets less room beside a long name.
export const fitCell = (cell: Named, held: Held, width?: number): { name: string, text: string } => {
    const value = toShown(held)
    // each sign takes the room of two letters of the name
    const badge = (cell.kept !== undefined ? 2 : 0) + (cell.locked ? 2 : 0)
    if (width === undefined) {
        return { name: shorten(cell.name, MAX_NAME_LENGTH - badge), text: value ? fitValue(value, cell.name.length > 6 ? 7 : 11) : '' }
    }
    const room = width - 2 * PANEL_PAD - ROW_PAD - ROW_GAP - (cell.block ? BLOCK_BAR : 0) - getBadgeWidth(cell)
    const cutName = (heldWidth: number) => shorten(cell.name, clamp(Math.floor((room - heldWidth) / CHAR), MIN_NAME_LENGTH, WIDE_NAME_LENGTH - badge))
    if (!value) return { name: cutName(EMPTY_WIDTH), text: '' }
    // The value gives way first, down to a few characters. Then the name does.
    const whole = shorten(cell.name, WIDE_NAME_LENGTH - badge)
    const link = value.ref !== undefined ? 18 : 0
    const text = fitValue(value, clamp(Math.floor((room - whole.length * CHAR - 22 - link) / CHAR), MIN_VALUE_LENGTH, MAX_VALUE_LENGTH))
    return { name: cutName(getTokenWidth(value, text)), text }
}

// The room memory keeps beside the longest value for the value it held before: a short number
// whole, or the start of a longer value.
const WAS_ROOM = 64

// How wide memory is beside the code, so that the longest name with its value can be read
// whole. `widestCell` is how many characters the two have together.
export const getMemoryWidth = (widestCell: number) =>
    clamp(Math.ceil(2 * PANEL_PAD + ROW_PAD + ROW_GAP + 22 + BLOCK_BAR + widestCell * CHAR + WAS_ROOM), MEMORY.width, MEMORY.maxWidth)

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

// how wide a letter of the small words over a name is
const CAPTION_CHAR = 6.6

const getNameWidth = (cell: MemoryCell, width?: number) => fitCell(cell, cell, width).name.length * CHAR + getBadgeWidth(cell)
// on a narrow screen a row is as wide as the wider of the name and the words over it
const getNarrowNameWidth = (cell: MemoryCell) => Math.max(getNameWidth(cell), (getCaption(cell, true)?.length ?? 0) * CAPTION_CHAR) + (cell.block ? BLOCK_BAR : 0)
const getHeldWidth = (cell: MemoryCell, width?: number) => {
    const value = toShown(cell)
    return value ? getTokenWidth(value, fitCell(cell, cell, width).text) : EMPTY_WIDTH
}

// The room beside a variable's value for the value it held before, in a row of memory that is
// `width` wide: its name is on the left, its value on the right.
export const getWasRoom = (cell: MemoryCell, width: number) =>
    width - 2 * PANEL_PAD - ROW_PAD - (cell.block ? BLOCK_BAR : 0) - getNameWidth(cell, width) - getHeldWidth(cell, width) - 10

// The names that a scope makes at once are marked together, beside the code: one mark behind the
// names, from the first row to the last, that leaves the values out.
export type NameMark = {
    // the first row it covers, and how many
    from: number
    count: number
    // how wide it is, from the left of the rows
    width: number
}

// The room a mark keeps at the right of the longest name.
const MARK_PAD = 8

// The marks on these rows of memory, which is `width` wide. Rows that were there already part them.
export const markNames = (cells: MemoryCell[], width: number): NameMark[] => {
    const marks: NameMark[] = []
    cells.forEach((cell, row) => {
        if (!cell.changed || !cell.isMade) return
        const pad = 8 + (cell.block ? BLOCK_BAR : 0) + MARK_PAD
        const own = pad + Math.max(getNameWidth(cell, width), (getCaption(cell, false)?.length ?? 0) * CAPTION_CHAR)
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
