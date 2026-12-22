import { describe, expect, it } from 'vitest'
import { getDropPlace } from '@/components/learn/useLineDrag'
import { moveLine } from '@/lessons/puzzles'

describe('getDropPlace', () => {
    // three other rows of 40 px with 4 px between them: the dragged row is the fourth
    const middles = [20, 64, 108]

    it('is the first place above every other row', () => {
        expect(getDropPlace(middles, 10)).toBe(0)
    })

    it('is the last place below every other row', () => {
        expect(getDropPlace(middles, 150)).toBe(3)
    })

    it('changes when the middle of the dragged row crosses the middle of a row', () => {
        expect(getDropPlace(middles, 63)).toBe(1)
        expect(getDropPlace(middles, 65)).toBe(2)
    })

    it('stays where it is after the list moved the crossed row', () => {
        // The dragged row (40 px) stood at place 0 and crossed the row below it.
        const before = [64, 108, 152]
        const middle = 66
        const to = getDropPlace(before, middle)
        expect(to).toBe(1)
        // the crossed row went up by one row and the space between rows
        const after = [20, 108, 152]
        expect(getDropPlace(after, middle)).toBe(to)
        expect(moveLine([7, 8, 9, 10], 0, to)).toEqual([8, 7, 9, 10])
    })
})
