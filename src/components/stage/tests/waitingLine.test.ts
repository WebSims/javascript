import { describe, expect, it } from 'vitest'
import { Piece } from '@/components/stage/geometry'
import { fitLine, getLineWidth } from '@/components/stage/waitingLine'

// `[…]` is the call in focus, `<…>` is a value
const toPieces = (line: string): Piece[] => {
    let inFocus = false
    let position = 0
    return line.split(/([[\]]|<[^>]*>)/).flatMap(part => {
        if (part === '[' || part === ']') inFocus = part === '['
        if (part === '' || part === '[' || part === ']') return []
        const isValue = part.startsWith('<')
        const text = isValue ? part.slice(1, -1) : part
        const range: [number, number] = [position, position += text.length]
        return [{ text, range, inFocus, isValue, isFresh: false, ...(isValue ? { value: { text, type: 'string' as const } } : null) }]
    })
}
const say = (pieces: Piece[]) => pieces.map(piece => piece.text).join('')
const fit = (line: string, room: number) => {
    const pieces = fitLine(toPieces(line), room)
    expect(getLineWidth(pieces)).toBeLessThanOrEqual(room)
    return say(pieces)
}

describe('the line of a waiting call on the strip', () => {
    it('stays whole while it fits', () => {
        expect(fit('let jam = [double(<5>)]', 220)).toBe('let jam = double(5)')
    })

    it('cuts long values before it cuts code', () => {
        expect(fit('let jam = [double(<a very long text here>)]', 300)).toBe('let jam = double(a very …)')
    })

    it('gives up what stands after the call first, at the end of a word', () => {
        expect(fit('if ([isBig(100)] && somethingElse > 120)', 200)).toBe('if (isBig(100) && …')
    })

    it('then gives up what stands before the call, and keeps the call whole', () => {
        expect(fit('const jam = [double(100)] + 1', 150)).toBe('… double(100) …')
        expect(fit('const jam = [double(100)]', 130)).toBe('… double(100)')
    })

    it('cuts the call itself last, and closes its bracket', () => {
        expect(fit('const all = [mix(first, second, third)]', 220)).toBe('… mix(first, second, …)')
        expect(fit('const all = [mix(first, second, third)]', 170)).toBe('… = mix(first, …)')
        expect(fit('const all = [mix(<one>, <two>, <three>)]', 200)).toBe('… = mix(one, …)')
    })

    it('keeps every part that is left under its own place in the code', () => {
        const line = toPieces('const all = [mix(<one>, <two>, <three>)]')
        const ranges = new Set(line.map(piece => String(piece.range)))
        const left = fitLine(line, 200).map(piece => String(piece.range))
        expect(left.every(range => ranges.has(range))).toBe(true)
        expect(new Set(left).size).toBe(left.length)
    })
})
