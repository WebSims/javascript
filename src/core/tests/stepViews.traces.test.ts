import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// what the card on top keeps of the ifs and loops that are over, at each step
const tracesOf = (code: string) => buildStepViews(runEngine(code), code).map(view => {
    const layer = view.layers[view.layers.length - 1]
    return {
        sentence: view.sentence,
        passed: (layer?.passed ?? []).map(range => code.slice(...range)),
        marks: (layer?.answers ?? []).filter(answer => answer.isPast).map(answer => `${code.slice(answer.at - 3, answer.at)}: ${answer.isYes}`),
        rounds: (layer?.endedLoops ?? []).map(loop => `${code.slice(loop.at).split(' ')[0]}: ${loop.rounds}`),
    }
})
const last = <T>(items: T[]) => items[items.length - 1]

describe('what an if that is over leaves behind', () => {
    it('keeps the code it did not run faded, and its mark', () => {
        const code = 'let n = 1\nif (n > 3) {\n  n = 0\n}\nn = 2\n'
        const steps = tracesOf(code)
        const end = steps.findIndex(step => step.sentence.startsWith('The if is finished'))
        // while the if is not over, the code is passed over for now: no trace yet
        expect(steps[end].passed).toEqual([])
        for (const step of steps.slice(end + 1)) {
            expect(step.passed).toEqual(['{\n  n = 0\n}'])
            expect(step.marks).toEqual(['> 3: false'])
        }
    })

    it('keeps the else that did not run', () => {
        const code = 'let n = 5\nif (n > 3) {\n  n = 1\n} else {\n  n = 2\n}\nn = 3\n'
        expect(last(tracesOf(code)).passed).toEqual(['{\n  n = 2\n}'])
        expect(last(tracesOf(code)).marks).toEqual(['> 3: true'])
    })

    it('keeps the catch that no error reached', () => {
        const code = 'let n = 1\ntry {\n  n = 2\n} catch (error) {\n  n = 0\n}\nn = 3\n'
        expect(last(tracesOf(code)).passed).toEqual(['catch (error) {\n  n = 0\n}'])
    })
})

describe('what a loop that is over leaves behind', () => {
    it('says how many rounds it ran', () => {
        const code = 'let t = 0\nfor (let i = 0; i < 3; i++) {\n  t += i\n}\nt = 9\n'
        const steps = tracesOf(code)
        const end = steps.findIndex(step => step.sentence.startsWith('Go on with the line after the loop'))
        expect(steps[end - 1].rounds).toEqual([])
        for (const step of steps.slice(end)) expect(step.rounds).toEqual(['for: 3'])
        expect(last(steps).passed).toEqual([])
    })

    it('keeps the body of a loop that never ran faded', () => {
        const code = 'let t = 0\nwhile (t > 5) {\n  t--\n}\nt = 9\n'
        expect(last(tracesOf(code)).rounds).toEqual(['while: 0'])
        expect(last(tracesOf(code)).passed).toEqual(['{\n  t--\n}'])
    })

    it('counts the rounds of a for...of loop', () => {
        const code = 'let t = 0\nfor (const n of [1, 2]) {\n  t += n\n}\nt = 9\n'
        expect(last(tracesOf(code)).rounds).toEqual(['for: 2'])
    })

    it('drops what an if inside it left when the next round starts, and when the loop ends', () => {
        const code = 'let big = 0\nfor (const n of [1, 9, 2]) {\n  if (n > 5) {\n    big++\n  }\n  n\n}\nbig\n'
        const steps = tracesOf(code)
        // the if of a round shows until that round is over
        const reads = steps.filter(step => step.marks.length > 0).map(step => step.marks.join())
        expect(new Set(reads)).toEqual(new Set(['> 5: false', '> 5: true']))
        // a new round starts clean
        for (const step of steps.filter(item => /Round \d+ starts/.test(item.sentence))) expect(step.marks).toEqual([])
        // after the loop only the loop's own trace is left: the rounds went different ways
        expect(last(steps).marks).toEqual([])
        expect(last(steps).passed).toEqual([])
        expect(last(steps).rounds).toEqual(['for: 3'])
    })

    it('drops the trace of an inner loop when the outer loop starts its next round', () => {
        const code = 'let t = 0\nfor (let a = 0; a < 2; a++) {\n  for (let b = 0; b < 2; b++) {\n    t++\n  }\n  t\n}\nt\n'
        const steps = tracesOf(code)
        // the inner loop shows its rounds for the rest of the outer round
        expect(steps.some(step => step.sentence === 't is 2.' && step.rounds.length === 1)).toBe(true)
        // the next outer round starts clean, and the end keeps only the outer loop
        for (const step of steps.filter(item => item.sentence.endsWith('Round 2 starts.') && item.sentence.includes('1 less than 2'))) expect(step.rounds).toEqual([])
        expect(last(steps).rounds).toEqual(['for: 2'])
        expect(steps.every(step => step.rounds.length <= 1)).toBe(true)
    })
})

describe('a call card', () => {
    it('starts without the traces of the call before it', () => {
        const code = 'function sign(n) {\n  if (n < 0) {\n    return "minus"\n  }\n  return "plus"\n}\nsign(1)\nsign(-1)\n'
        const views = buildStepViews(runEngine(code), code)
        const opens = views.filter(view => view.sentence.startsWith('A new card opens'))
        expect(opens).toHaveLength(2)
        for (const view of opens) expect(view.layers[view.layers.length - 1]?.passed).toBeUndefined()
    })
})

describe('a switch that is over', () => {
    it('leaves no faded cases: the ones after its break did not run either', () => {
        const code = 'let day = "sat"\nlet p = ""\nswitch (day) {\n  case "mon":\n    p = "work"\n    break\n  case "sat":\n    p = "rest"\n    break\n  case "sun":\n    p = "sleep"\n}\np\n'
        expect(last(tracesOf(code)).passed).toEqual([])
    })
})
