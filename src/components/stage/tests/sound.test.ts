import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import { LEAD, PRESS, getBurstTimes } from '@/components/stage/motion'
import { SOUNDS, SoundName, getCues, planSounds } from '@/components/stage/sound'
import { getSoundLength, renderSound, reverseSound } from '@/components/stage/synth'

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
    it('clicks once for each variable a scope makes, in a rapid burst', () => {
        const index = views.findIndex(view => view.sentence.startsWith('First, the computer reads all the code.'))
        expect(getCues(views[index], views[index - 1], { flight: 0, isLastStep: false })).toEqual([{ name: 'tick', at: 0 }, { name: 'tick', at: 55 }])
    })

    it('fires many variables faster, so that a burst stays short', () => {
        const times = getBurstTimes(30)
        expect(times).toHaveLength(30)
        expect(times[29]).toBeCloseTo(440)
        expect(getBurstTimes(0)).toEqual([])
    })

    it('lets a call be heard as one chain: the spirit comes, its button is pressed, the light leaves', () => {
        const index = views.findIndex(view => view.calling)
        const cues = getCues(views[index], views[index - 1], { flight: 0, isLastStep: false })
        expect(cues.map(cue => cue.name)).toEqual(['laser', 'land', 'solve', 'send'])
        expect(cues.map(cue => cue.at)).toEqual(cues.map(cue => cue.at).sort((a, b) => a - b))
        expect(cues[3].at).toBe(PRESS.light)
    })

    it('plays two notes up when a call opens its card', () => {
        expect(namesAt('A new card opens for fib(4). The main program waits for its answer.')).toEqual(['call'])
    })

    it('lets a value handed to a call be heard leaving, its envelope opening, and landing', () => {
        expect(cuesAt('fib(4) gets its own memory: n = 4.')).toEqual([
            { name: 'send', at: FLIGHT * LEAD },
            { name: 'paper', at: FLIGHT - 60 },
            { name: 'land', at: FLIGHT },
        ])
    })

    it('zaps when a beam reads a value out of memory', () => {
        expect(namesAt('n is 4.')).toEqual(['laser', 'land'])
    })

    it('bubbles up the tube when an answer goes back, rings when it arrives, and closes the card it came from', () => {
        expect(namesAt('The fib(1) card is finished. Its answer, 1, goes back to fib(2).')).toEqual(['close', 'tube', 'answer'])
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
    const lengths = (name: SoundName) => ({ send: 0.16, land: 0.12 } as Record<SoundName, number>)[name]

    it('plays like a tape in reverse: the last sound first, each ending where it began going forward', () => {
        const forward = planSounds(cues, {}, lengths)
        const backward = planSounds(cues, { isReversed: true, total: 1000 }, lengths)

        expect(forward.map(play => [play.name, play.delay])).toEqual([['send', 0.1], ['land', 0.6]])
        expect(backward.map(play => play.name)).toEqual(['land', 'send'])
        expect(backward.every(play => play.isReversed)).toBe(true)
        // the landing is over when the film is back at the moment it landed
        expect(backward[0].delay).toBeCloseTo(1 - 0.6 - 0.12)
        expect(backward[1].delay).toBeCloseTo(1 - 0.1 - 0.16)
    })

    it('never starts a sound before the step does', () => {
        const backward = planSounds(cues, { isReversed: true, total: 0 }, lengths)
        expect(Math.min(...backward.map(play => play.delay))).toBeCloseTo(0)
        expect(backward.every(play => play.offset === 0)).toBe(true)
    })

    it('brings the sounds closer together when the step plays faster', () => {
        expect(planSounds(cues, { rate: 2 }, lengths).map(play => play.delay)).toEqual([0.05, 0.3])
    })
})

describe('a step played from the middle', () => {
    const cues = [{ name: 'send' as const, at: 100 }, { name: 'land' as const, at: 600 }]
    const lengths = (name: SoundName) => ({ send: 0.16, land: 0.12 } as Record<SoundName, number>)[name]

    it('forward: leaves out what is over, and joins a sound in its middle', () => {
        expect(planSounds(cues, { from: 800 }, lengths)).toEqual([])
        const plays = planSounds(cues, { from: 160 }, lengths)
        expect(plays[0]).toMatchObject({ name: 'send', delay: 0 })
        expect(plays[0].offset).toBeCloseTo(0.06)
        expect(plays[1].delay).toBeCloseTo(0.44)
    })

    it('backward: leaves out what comes later in the film', () => {
        const plays = planSounds(cues, { isReversed: true, total: 1000, from: 400 }, lengths)
        expect(plays.map(play => play.name)).toEqual(['send'])
        expect(plays[0].delay).toBeCloseTo(0.4 - 0.1 - 0.16)
    })
})

describe('the sounds themselves', () => {
    const RATE = 48000

    it.each(Object.keys(SOUNDS) as SoundName[])('%s is heard, is short, and never clips', name => {
        const samples = renderSound(SOUNDS[name], RATE)
        const peak = Math.max(...samples.map(Math.abs))
        expect(getSoundLength(SOUNDS[name])).toBeLessThan(0.7)
        expect(peak).toBeGreaterThan(0.02)
        expect(peak).toBeLessThan(0.6)
        // it ends in silence, so a sound played backward starts without a click
        expect(Math.abs(samples[samples.length - 1])).toBeLessThan(0.002)
        expect(Math.abs(samples[0])).toBeLessThan(0.05)
    })

    it('comes out the same on every visit, and backward is the same samples turned around', () => {
        const once = renderSound(SOUNDS.send, RATE)
        expect(renderSound(SOUNDS.send, RATE)).toEqual(once)
        const back = reverseSound(once)
        expect(back[0]).toBe(once[once.length - 1])
        expect(back[once.length - 1]).toBe(once[0])
    })
})
