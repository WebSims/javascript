import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import { LEAD } from '@/components/stage/motion'
import { getCues, toNotes } from '@/components/stage/sound'

const FIBONACCI = `function fib(n) {
  if (n <= 1) {
    return n
  }
  return fib(n - 1) + fib(n - 2)
}

let result = fib(4)
`

const views = buildStepViews(runEngine(FIBONACCI), FIBONACCI)
const FLIGHT = 600

const cuesAt = (sentence: string, flight = FLIGHT) => {
    const index = views.findIndex(view => view.sentence === sentence)
    expect(index).toBeGreaterThan(0)
    return getCues(views[index], views[index - 1], { flight, isLastStep: index === views.length - 1 })
}
const namesAt = (sentence: string, flight = FLIGHT) => cuesAt(sentence, flight).map(cue => cue.name)

describe('the sounds of a step', () => {
    it('plays two notes up when a call opens its card', () => {
        expect(namesAt('A new card opens for fib(4). The main program waits for its answer.')).toEqual(['call'])
    })

    it('lets a value be heard leaving, and landing when it arrives', () => {
        expect(cuesAt('fib(4) gets its own memory: n = 4.')).toEqual([
            { name: 'send', at: FLIGHT * LEAD },
            { name: 'land', at: FLIGHT },
        ])
    })

    it('rings when an answer arrives, and closes the card it came from', () => {
        expect(namesAt('The fib(1) card is finished. Its answer, 1, goes back to fib(2).')).toEqual(['close', 'send', 'answer'])
    })

    it('clicks when a part of the code is worked out, and only ticks when nothing changes', () => {
        expect(namesAt('Next: check the if. Is its test true or false?')).toEqual(['tick'])
        const solved = views.findIndex((view, index) => index > 0 && view.flights.length === 0 && /^\d+ [-+] \d+ is \d+\.$/.test(view.sentence))
        expect(solved).toBeGreaterThan(0)
        expect(getCues(views[solved], views[solved - 1], { flight: FLIGHT, isLastStep: false }).map(cue => cue.name)).toEqual(['solve'])
    })

    it('plays a landing at once when nothing moves on the screen', () => {
        expect(cuesAt('fib(4) gets its own memory: n = 4.', 0)).toEqual([{ name: 'land', at: 0 }])
    })

    it('ends the program with its own sound', () => {
        const last = views.length - 1
        const names = getCues(views[last], views[last - 1], { flight: FLIGHT, isLastStep: true }).map(cue => cue.name)
        expect(names[names.length - 1]).toBe('done')
    })
})

describe('a step played backward', () => {
    const cues = [{ name: 'send' as const, at: 100 }, { name: 'land' as const, at: 600 }]

    it('plays like a tape in reverse: the last sound first, every tone turned around', () => {
        const forward = toNotes(cues)
        const backward = toNotes(cues, { isReversed: true, total: 1000 })

        expect(forward.map(note => note.shape)).toEqual(['strike', 'strike'])
        expect(backward).toHaveLength(2)
        // the landing, heard last going forward, is heard first going back, and slides up
        expect(backward[0]).toMatchObject({ from: 250, to: 540, shape: 'swell' })
        expect(backward[0].start).toBeCloseTo(1 - 0.6 - 0.12)
        expect(backward[1]).toMatchObject({ from: 740, to: 360, shape: 'swell' })
        expect(backward[1].start).toBeCloseTo(1 - 0.1 - 0.16)
    })

    it('never starts a sound before the step does', () => {
        const backward = toNotes(cues, { isReversed: true, total: 0 })
        expect(Math.min(...backward.map(note => note.start))).toBeCloseTo(0)
    })

    it('brings the sounds closer together when the step plays faster', () => {
        expect(toNotes(cues, { rate: 2 }).map(note => note.start)).toEqual([0.05, 0.3])
    })
})
