import { describe, expect, it } from 'vitest'
import { MAX_CHASE, countAhead, getBaseRate, getHurryTime, getNextChange, getRate } from '@/components/stage/playhead'

describe('the canvas going after the player', () => {
    it('plays the change to the next step, or the change to its own step backward', () => {
        expect(getNextChange(4, 5)).toEqual({ from: 4, direction: 1, step: 5 })
        expect(getNextChange(4, 3)).toEqual({ from: 4, direction: -1, step: 4 })
    })

    it('plays its way to a step that is near', () => {
        expect(getNextChange(10, 10 + MAX_CHASE)).toEqual({ from: 10, direction: 1, step: 11 })
        expect(getNextChange(10, 10 - MAX_CHASE)).toEqual({ from: 10, direction: -1, step: 10 })
    })

    it('jumps next to a step that is far away, and plays only the last change', () => {
        expect(getNextChange(0, 100)).toEqual({ from: 99, direction: 1, step: 100 })
        expect(getNextChange(100, 0)).toEqual({ from: 1, direction: -1, step: 1 })
    })

    it('counts the changes that wait behind the one that plays', () => {
        expect(countAhead(5, 1, 5)).toBe(0)
        expect(countAhead(5, 1, 8)).toBe(3)
        expect(countAhead(5, -1, 4)).toBe(0)
        expect(countAhead(5, -1, 1)).toBe(3)
    })
})

describe('how fast a change of step plays', () => {
    it('plays the last change before the target at its own speed', () => {
        expect(getRate({ ahead: 0, remaining: 1000, base: 1 })).toBe(1)
        expect(getRate({ ahead: 0, remaining: 1000, base: 2 })).toBe(2)
    })

    it('hurries a change while more of them wait, the more so the more wait', () => {
        const one = getRate({ ahead: 1, remaining: 1000, base: 1 })
        const many = getRate({ ahead: 5, remaining: 1000, base: 1 })
        expect(one).toBeCloseTo(1000 / getHurryTime(1))
        expect(many).toBeGreaterThan(one)
        expect(getHurryTime(5)).toBeGreaterThanOrEqual(40)
        expect(getHurryTime(1)).toBeLessThanOrEqual(120)
    })

    it('never slows a change down to hurry it', () => {
        expect(getRate({ ahead: 1, remaining: 10, base: 1 })).toBe(1)
    })

    it('fits a change into the pace of the player', () => {
        expect(getBaseRate(1000, false, 2)).toBe(1)
        expect(getBaseRate(300, true, 2)).toBe(1)
        expect(getBaseRate(920, true, 2)).toBeCloseTo(2)
    })
})
