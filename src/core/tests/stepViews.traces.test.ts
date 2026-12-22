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

describe('the line an error stopped', () => {
    // the lines with an error mark on the card on top at each step
    const errorsOf = (code: string) => buildStepViews(runEngine(code), code).map(view => ({
        sentence: view.sentence,
        errors: (view.layers[view.layers.length - 1]?.errors ?? []).map(error => `${code.slice(0, error.at).split('\n').length}${error.isPast ? ', past' : ''}`),
    }))
    const code = 'function half(n) {\n  if (n % 2) {\n    throw new Error("odd")\n  }\n  return n / 2\n}\nlet a = 0\ntry {\n  a = half(3)\n  a = 9\n} catch (error) {\n  a = -1\n}\na\n'

    it('keeps its mark while the catch runs, and a quiet one after the try', () => {
        const steps = errorsOf(code)
        const arrives = steps.findIndex(step => step.sentence.startsWith('The error arrives here'))
        expect(steps[arrives].errors).toEqual(['9'])
        expect(steps.find(step => step.sentence === 'a now holds -1.')?.errors).toEqual(['9'])
        expect(last(steps).errors).toEqual(['9, past'])
    })

    it('is marked in the call the error ended', () => {
        const views = buildStepViews(runEngine(code), code)
        const thrown = views.find(view => view.sentence.startsWith('The error is thrown'))
        const errors = thrown?.layers[thrown.layers.length - 1]?.errors ?? []
        expect(errors.map(error => code.slice(0, error.at).split('\n').length)).toEqual([3])
    })

    it('is marked in a program that no catch saves', () => {
        const lone = 'let a = 1\nnull.x\na = 2\n'
        expect(last(errorsOf(lone)).errors).toEqual(['2'])
    })

    it('goes when the loop around the try starts its next round', () => {
        const loop = 'let n = 0\nfor (const item of [null, { x: 1 }]) {\n  try {\n    n += item.x\n  } catch (error) {\n    n = -1\n  }\n  n\n}\nn\n'
        const steps = errorsOf(loop)
        expect(steps.some(step => step.errors.includes('4, past'))).toBe(true)
        // the second round starts clean
        const tries = steps.filter(item => item.sentence === 'Next: try the code inside try.')
        expect(tries.map(step => step.errors)).toEqual([[], []])
        expect(last(steps).errors).toEqual([])
    })
})

describe('the code after an error that ends a card', () => {
    it('stays faded: it never runs', () => {
        const code = 'let user = null\nlet n = 1\nn = n + user.age\nn = 5\n'
        expect(last(tracesOf(code)).passed.map(text => text.trim())).toEqual(['n = 5'])
    })

    it('is faded in the call the error ended, not in the caller that catches it', () => {
        const code = 'function half(n) {\n  if (n % 2) {\n    throw new Error("odd")\n  }\n  return n / 2\n}\nlet a = 0\ntry {\n  a = half(3)\n} catch (error) {\n  a = -1\n}\na = 7\n'
        const views = buildStepViews(runEngine(code), code)
        const thrown = views.find(view => view.sentence.startsWith('The error is thrown'))
        const passed = thrown?.layers[thrown.layers.length - 1]?.passed ?? []
        expect(passed.map(range => code.slice(...range).replace(/\s+/g, ' ').trim())).toEqual(['} return n / 2'])
        expect(last(tracesOf(code)).passed).toEqual([])
    })

    it('is left alone inside a loop: a round before may have run it', () => {
        const code = 'let n = 0\nfor (const item of [{ x: 1 }, null]) {\n  n += item.x\n  n++\n}\nn = 5\n'
        expect(last(tracesOf(code)).passed).toEqual([])
    })

    it('is left alone while a finally of the card still runs', () => {
        const code = 'let n = 0\ntry {\n  null.x\n} finally {\n  n = 1\n}\nn = 2\n'
        const steps = tracesOf(code)
        expect(steps.find(step => step.sentence === 'n now holds 1.')?.passed).toEqual([])
        expect(last(steps).passed.map(text => text.trim())).toEqual(['n = 2'])
    })
})

describe('the head of an if or a loop that is over', () => {
    // the values that stand in the code of the card on top at each step
    const tilesOf = (code: string) => buildStepViews(runEngine(code), code).map(view => ({
        sentence: view.sentence,
        tiles: (view.layers[view.layers.length - 1]?.subs ?? []).map(sub => sub.text),
    }))

    it('turns back into code when the loop ends', () => {
        const steps = tilesOf('let t = 0\nfor (let i = 0; i < 2; i++) {\n  t += i\n}\n')
        expect(steps.find(step => step.sentence.includes('The loop ends after 2 rounds'))?.tiles).toEqual(['false'])
        expect(last(steps).tiles).toEqual([])
    })

    it('turns back into code when the if ends, so its mark shows', () => {
        const code = 'let n = 1\nif (n > 3) {\n  n = 0\n}\n'
        const views = buildStepViews(runEngine(code), code)
        const end = views.find(view => view.sentence.startsWith('The if is finished'))
        expect(end?.layers[0]?.subs).toEqual([])
        expect(end?.layers[0]?.answers).toEqual([{ at: code.indexOf(')'), isYes: false }])
    })
})
