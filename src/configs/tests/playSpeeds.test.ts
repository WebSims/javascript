import { describe, expect, it } from 'vitest'
import { PLAY_SPEEDS, getNextPlaySpeed, getPlaySpeed } from '../playSpeeds'

describe('play speeds', () => {
    it('go from slow to fast, each with its own mark', () => {
        const paces = PLAY_SPEEDS.map(speed => speed.stepsASecond)
        expect(paces).toEqual([...paces].sort((a, b) => a - b))
        expect(new Set(PLAY_SPEEDS.map(speed => speed.mark)).size).toBe(PLAY_SPEEDS.length)
    })

    it('finds a speed by its steps a second', () => {
        expect(getPlaySpeed(1).name).toBe('Slow')
        expect(getPlaySpeed(4).mark).toBe('2×')
    })

    it('gives the usual speed for a number that is no speed', () => {
        expect(getPlaySpeed(null).mark).toBe('1×')
        expect(getPlaySpeed(7).mark).toBe('1×')
        expect(getPlaySpeed(NaN).mark).toBe('1×')
    })

    it('changes to the next faster speed, and from the fastest to the slowest', () => {
        expect(getNextPlaySpeed(1).name).toBe('Normal')
        expect(getNextPlaySpeed(2).name).toBe('Fast')
        expect(getNextPlaySpeed(4).name).toBe('Slow')
    })
})
