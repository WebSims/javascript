import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import { LEAD, getCues } from '@/components/stage/sound'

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
        expect(namesAt('Next: check the if. Is n <= 1?')).toEqual(['tick'])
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
