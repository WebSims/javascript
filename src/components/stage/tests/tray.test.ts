import { describe, expect, it } from 'vitest'
import { MEMORY, SHELF } from '@/components/stage/geometry'
import { CUT_DEPTH, FRONT, MAX_PRINT, OPEN, PAPER, PAPER_LIES, PAPER_MIDDLE, SMALL, WIDTH, getPrintFont, isPrinted } from '@/components/stage/tray'

const CHAR_RATIO = 0.6

// where a point of the sheet is seen, from the middle of the front wall's upper edge
const see = (matrix: string, x: number, y: number) => {
    const m = matrix.slice('matrix3d('.length, -1).split(',').map(Number)
    const w = m[3] * x + m[7] * y + m[15]
    return { x: (m[0] * x + m[4] * y + m[12]) / w, y: (m[1] * x + m[5] * y + m[13]) / w }
}

describe('the tray', () => {
    it('is as high as the row of a variable, and of a property', () => {
        expect(MEMORY.box).toBe(OPEN + FRONT)
        expect(SHELF.box).toBe((OPEN + FRONT) * SMALL)
    })

    it('has room for the name under the cut-out', () => {
        expect(FRONT - CUT_DEPTH).toBeGreaterThanOrEqual(17)
    })
})

describe('the sheet of paper in it', () => {
    it('lies between the walls, and gets narrower toward the back', () => {
        const front = see(PAPER_LIES.normal, PAPER.width / 2, 0)
        const back = see(PAPER_LIES.normal, PAPER.width / 2, -PAPER.height)
        expect(front.x).toBeLessThan(WIDTH / 2)
        expect(back.x).toBeLessThan(front.x)
        expect(back.y).toBeLessThan(front.y)
        expect(-back.y).toBeLessThan(OPEN)
    })

    it('has its middle where the values land', () => {
        expect(-see(PAPER_LIES.normal, 0, -PAPER.height / 2).y).toBeCloseTo(PAPER_MIDDLE, 1)
    })

    it('is the same sheet in the smaller tray', () => {
        const [large, small] = [PAPER_LIES.normal, PAPER_LIES.small].map(matrix => see(matrix, PAPER.width / 2, -PAPER.height))
        expect(small.x).toBeCloseTo(large.x * SMALL, 1)
        expect(small.y).toBeCloseTo(large.y * SMALL, 1)
    })

    it('has room for the longest print', () => {
        for (let length = 1; length <= MAX_PRINT; length++) {
            expect(getPrintFont('x'.repeat(length)) * CHAR_RATIO * length).toBeLessThan(PAPER.width)
        }
        expect(getPrintFont('7')).toBeGreaterThan(getPrintFont('undefined'))
    })

    it('is for plain values: a link and a function of the program stand in the tray', () => {
        expect(isPrinted({ text: '5', type: 'number' })).toBe(true)
        expect(isPrinted({ text: 'array', type: 'array', ref: 1 })).toBe(false)
        expect(isPrinted({ text: 'function', type: 'function', ref: 1, mark: 'Ω' })).toBe(false)
    })
})
