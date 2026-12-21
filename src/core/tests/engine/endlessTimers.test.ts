import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { engineOutcome, expectSameAsNode, runEngine } from '@/core/tests/run'

// A setInterval that nothing clears, or a function that sets a timer for itself each time, never
// ends in a browser. The simulator stops such a run after `maxTimerRounds` timers in a row, so
// that there is a run to watch. A program whose timers do end runs as in Node.

const lastOf = <Item>(items: Item[]) => items[items.length - 1]

describe('timers that never stop', () => {
    it('stops a setInterval that nothing clears, after its last allowed round', () => {
        const code = 'let ticks = 0\nsetInterval(() => { ticks++; console.log("tick", ticks) }, 1000)'
        const steps = runEngine(code, { maxTimerRounds: 5 })
        const last = lastOf(steps)
        expect(last.type).toBe('script_executed')
        expect(last.timersStopped).toBe(5)
        expect(last.bubbleUp).toBeUndefined()
        expect(engineOutcome(code, ['ticks'], { maxTimerRounds: 5 })).toEqual({ values: [5], logs: [1, 2, 3, 4, 5].map(tick => ['log', 'tick', tick]) })
        // The round that did not run still waits in the queue, one second after the last one.
        expect(last.memorySnapshot.queues.timers.map(timer => [timer.kind, timer.time])).toEqual([['interval', 6000]])
        expect(last.memorySnapshot.queues.clock).toBe(5000)
    })

    it('allows 200 rounds when no other limit is given', () => {
        const steps = runEngine('let ticks = 0\nsetInterval(() => { ticks++ }, 10)')
        expect(lastOf(steps).timersStopped).toBe(200)
        expect(steps.length).toBeLessThan(3000)
    })

    it.each([
        ['a function that sets a timer for itself', 'let n = 0\nfunction tick() { n++; setTimeout(tick, 100) }\ntick()', 5],
        ['an async loop that sleeps', 'const sleep = ms => new Promise(done => setTimeout(done, ms))\nlet n = 0\nasync function clock() { while (true) { await sleep(1000); n++ } }\nclock()', 4],
        ['two intervals side by side', 'let n = 0\nsetInterval(() => { n++ }, 10)\nsetInterval(() => { n++ }, 10)', 8],
    ])('stops %s', (_, code, count) => {
        const steps = runEngine(code, { maxTimerRounds: 4 })
        expect(lastOf(steps).timersStopped).toBe(4)
        expect(engineOutcome(code, ['n'], { maxTimerRounds: 4 }).values).toEqual([count])
    })

    it('says so in the last sentence', () => {
        const sentenceOf = (code: string) => lastOf(buildStepViews(runEngine(code, { maxTimerRounds: 3 }), code)).sentence
        expect(sentenceOf('setInterval(() => {}, 10)')).toBe('The simulator stops here: setInterval ran its function 3 times, and it never stops on its own.')
        expect(sentenceOf('function tick() { setTimeout(tick, 100) }\ntick()')).toBe('The simulator stops here: 3 timers in a row each set the next one. That is its limit.')
    })
})

describe('timers that do stop', () => {
    it.each([
        ['an interval cleared from inside', 'let n = 0\nconst id = setInterval(() => { n++; if (n === 150) { clearInterval(id); console.log("done", n) } }, 1)'],
        ['an interval cleared by a timeout', 'let n = 0\nconst id = setInterval(() => { n++ }, 10)\nsetTimeout(() => { clearInterval(id); console.log(n) }, 105)'],
        ['a countdown that sets its own next timer', 'let left = 200\nfunction down() { left--; if (left > 0) setTimeout(down, 1); else console.log("zero") }\nsetTimeout(down, 1)'],
        ['many timers set by the main program', 'let n = 0\nfor (let i = 0; i < 300; i++) setTimeout(() => { n++; if (n === 300) console.log("all", n) }, i % 3)'],
    ])('%s runs to its end', (_, code) => {
        expectSameAsNode(code)
        expect(lastOf(runEngine(code)).timersStopped).toBeUndefined()
    })
})
