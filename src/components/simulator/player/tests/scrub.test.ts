import { describe, expect, it } from 'vitest'
import { Hand, STEP_ROOM, Strip, getPressedStep, moveHand, takeKnob } from '@/components/simulator/player/scrub'

// Moves the hand from where it is to `to` at a steady speed, in pixels per millisecond, with
// an event every 16 ms like a real pointer. Gives every place the knob was at.
const drag = (hand: Hand, to: number, speed: number, strip: Strip) => {
    const places: number[] = []
    const way = Math.sign(to - hand.x) * speed * 16
    let now = hand
    while (now.x !== to) {
        const x = Math.abs(to - now.x) <= Math.abs(way) ? to : now.x + way
        now = moveHand(now, x, now.at + 16, strip)
        places.push(now.place)
    }
    return { hand: now, places }
}

const isRising = (places: number[]) => places.every((place, index) => index === 0 || place >= places[index - 1])

describe('a press on the strip', () => {
    const strip: Strip = { room: 60, last: 25 }

    it('goes to a whole step, the nearest one', () => {
        expect(getPressedStep(20.3 * 60, 2, 14, strip)).toBe(20)
        expect(getPressedStep(19.6 * 60, 2, 14, strip)).toBe(20)
        expect(getPressedStep(4000, 2, 14, strip)).toBe(25)
        expect(getPressedStep(-30, 2, 14, strip)).toBe(0)
    })

    it('at the side of the knob leaves it where it is, also where steps are narrow', () => {
        expect(getPressedStep(2 * 60 + 13, 2, 14, strip)).toBe(2)
        expect(getPressedStep(108, 12, 14, { room: 8, last: 149 })).toBe(12)
    })
})

describe('scrub', () => {
    const long: Strip = { room: 8, last: 149 }
    const huge: Strip = { room: 0.05, last: 24_000 }

    it('gives a slow hand the same room for a step in every run', () => {
        for (const strip of [long, huge]) {
            const start = takeKnob(400, 0, strip)
            const { hand } = drag(start, 400 + STEP_ROOM, 0.1, strip)
            expect(hand.place - start.place).toBeCloseTo(1, 5)
        }
    })

    it('goes back over the same step', () => {
        const start = takeKnob(400, 0, long)
        const there = drag(start, 430, 0.1, long)
        const back = drag(there.hand, 400, 0.1, long)
        expect(there.hand.place).toBeCloseTo(50.5, 5)
        expect(back.hand.place).toBeCloseTo(50, 5)
    })

    it('crosses the run with a quick hand', () => {
        for (const strip of [long, huge]) {
            const { hand, places } = drag(takeKnob(0, 0, strip), 1000, 2, strip)
            expect(hand.place * strip.room).toBeGreaterThan(950)
            expect(hand.place * strip.room).toBeLessThan(1010)
            expect(isRising(places)).toBe(true)
        }
    })

    it('brings the knob back under a hand that gets quick again', () => {
        const slow = drag(takeKnob(200, 0, long), 400, 0.1, long)
        expect(slow.hand.place * long.room).toBeLessThan(250)
        const quick = drag(slow.hand, 900, 2, long)
        expect(Math.abs(quick.hand.place * long.room - 900)).toBeLessThan(30)
    })

    it('never moves against the hand', () => {
        const slow = drag(takeKnob(200, 0, long), 700, 0.1, long)
        const back = drag(slow.hand, 300, 2, long)
        expect(isRising([...back.places].reverse())).toBe(true)
    })

    it('ends the run when a quick hand leaves the strip', () => {
        const slow = drag(takeKnob(600, 0, long), 1000, 0.1, long)
        expect(drag(slow.hand, 1250, 2, long).hand.place).toBe(149)
        expect(drag(slow.hand, -20, 2, long).hand.place).toBe(0)
    })

    it('counts a hand that rests as slow', () => {
        const quick = drag(takeKnob(0, 0, long), 400, 2, long).hand
        const rested = moveHand(quick, 403, quick.at + 600, long)
        expect(rested.place - quick.place).toBeCloseTo(3 / STEP_ROOM, 2)
    })

    it('keeps the knob under the hand when every step has room', () => {
        const short: Strip = { room: 80, last: 10 }
        const { hand } = drag(takeKnob(80, 0, short), 200, 0.1, short)
        expect(hand.place).toBeCloseTo(2.5, 5)
        expect(drag(hand, 5000, 0.1, short).hand.place).toBe(10)
    })
})
