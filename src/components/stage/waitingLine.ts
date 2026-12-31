import { Shown } from '@/core/stepViews'
import { isGhost } from '@/components/stage/faces'
import { Piece, fitValue } from '@/components/stage/geometry'

// What fits on the strip on top of a card: the line of the caller that waits for this call. The
// call it waits for matters most, so the line gives up what stands after it, then what stands
// before it, and only then the middle of the call itself. Where something is left out stands
// "…", at the end of a word: nothing is half cut.

// the size of the code on the strip, and how wide one character of it is
export const WAITING_FONT = 15
const CHAR = WAITING_FONT * 0.6
// how wide a value is drawn: the paper around its text, or all of it for a picture
const TILE = { paper: 28, badge: 20, builtIn: 26, ghost: 32, spirit: 42 }
// A long value is cut to this many letters when the line is too long.
const SHORT_VALUE = 8

const MORE = '…'

const getValueWidth = (value: Shown) => {
    const badge = value.keeps !== undefined ? TILE.badge : 0
    if (value.mark) return TILE.spirit + badge
    if (isGhost(value)) return TILE.ghost
    return TILE.paper + value.text.length * CHAR + badge + (value.type === 'function' ? TILE.builtIn : 0)
}

const getPieceWidth = (piece: Piece) => piece.value ? getValueWidth(piece.value) : piece.text.length * CHAR

export const getLineWidth = (pieces: Piece[]) => pieces.reduce((sum, piece) => sum + getPieceWidth(piece), 0)

const shortenValue = (piece: Piece): Piece => {
    if (!piece.value) return piece
    const text = fitValue(piece.value, SHORT_VALUE)
    return { ...piece, text, value: { ...piece.value, text } }
}

// The piece as plain text, for the place where the line is cut.
const toText = (piece: Piece, text: string): Piece => ({ ...piece, text, isValue: false, value: undefined })

// The start of `pieces` that fits in `room`, with "…" and `end` after it.
const cutEnd = (pieces: Piece[], room: number, end = ''): Piece[] => {
    if (getLineWidth(pieces) <= room) return pieces
    // one more character of room: a space may have to come after a comma
    let left = room - (MORE.length + end.length + 1) * CHAR
    for (const [index, piece] of pieces.entries()) {
        const width = getPieceWidth(piece)
        // the cut is in this piece, or right after it
        if (width <= left && index < pieces.length - 1) {
            left -= width
            continue
        }
        const whole = piece.value ? '' : piece.text.slice(0, Math.max(0, Math.floor(left / CHAR)))
        const words = whole.length === piece.text.length ? whole : whole.replace(/[^\s([{,]+$/, '').replace(/,$/, ', ')
        return [...pieces.slice(0, index), toText(piece, words + MORE + end)]
    }
    return pieces
}

// The end of `pieces` that fits in `room`, with "…" before it.
const cutStart = (pieces: Piece[], room: number): Piece[] => {
    if (getLineWidth(pieces) <= room) return pieces
    let left = room - 2 * CHAR
    for (let index = pieces.length - 1; index >= 0; index--) {
        const piece = pieces[index]
        const width = getPieceWidth(piece)
        if (width <= left && index > 0) {
            left -= width
            continue
        }
        const count = piece.value ? 0 : Math.max(0, Math.floor(left / CHAR))
        const whole = count > 0 ? piece.text.slice(-count) : ''
        const words = whole.length === piece.text.length ? whole : whole.replace(/^\S+/, '')
        return [toText(piece, `${MORE} ${words.trimStart()}`), ...pieces.slice(index + 1)]
    }
    return pieces
}

export const fitLine = (line: Piece[], room: number): Piece[] => {
    if (getLineWidth(line) <= room) return line
    const pieces = line.map(shortenValue)
    if (getLineWidth(pieces) <= room) return pieces

    const first = Math.max(0, pieces.findIndex(piece => piece.inFocus))
    const last = first + pieces.filter(piece => piece.inFocus).length
    const [before, call, after] = [pieces.slice(0, first), pieces.slice(first, last), pieces.slice(last)]
    // the least that what stands around the call takes
    const leastBefore = Math.min(getLineWidth(before), 2 * CHAR)
    const leastAfter = Math.min(getLineWidth(after), CHAR)

    const isCall = call.length > 0 && call[call.length - 1].text.endsWith(')')
    const middle = cutEnd(call, room - leastBefore - leastAfter, isCall ? ')' : '')
    const start = cutStart(before, room - getLineWidth(middle) - leastAfter)
    return [...start, ...middle, ...cutEnd(after, room - getLineWidth(middle) - getLineWidth(start))]
}
