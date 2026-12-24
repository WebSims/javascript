import { describe, expect, it } from 'vitest'
import { buildStepViews, createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)
// what the card on top passes over at each step, as code, with the sentence of the step
const skipsOf = (code: string) => viewsOf(code).map(view => ({
    sentence: view.sentence,
    skipped: (view.layers[view.layers.length - 1]?.skipped ?? []).map(range => code.slice(...range)),
}))
const at = (code: string, start: string) => skipsOf(code).filter(step => step.sentence.startsWith(start))

describe('the side of an if that does not run', () => {
    it('is the else when the test is true', () => {
        const code = 'let n = 5\nif (n > 3) {\n  n = 1\n} else {\n  n = 2\n}\nn\n'
        const steps = skipsOf(code)
        const test = steps.findIndex(step => step.sentence.endsWith('Run the code inside the if.'))
        const end = steps.findIndex(step => step.sentence.startsWith('The if is finished'))
        expect(test).toBeGreaterThan(0)
        expect(steps[test - 1].skipped).toEqual([])
        // from the test to the step that ends the if
        for (const step of steps.slice(test, end + 1)) expect(step.skipped).toEqual(['{\n  n = 2\n}'])
        expect(steps[end + 1].skipped).toEqual([])
    })

    it('is known when the test is a call that returned', () => {
        const code = 'function isBig(n) {\n  return n > 5\n}\nif (isBig(3)) {\n  console.log("big")\n} else {\n  console.log("small")\n}\n'
        const [test] = at(code, 'Back in the main program')
        expect(test.sentence).toBe('Back in the main program: isBig(3) is replaced by its answer, false. Skip to the else.')
        expect(test.skipped).toEqual(['{\n  console.log("big")\n}'])
        const sentences = viewsOf('function isBig(n) {\n  return n > 5\n}\nlet n = 7\nwhile (isBig(n)) n--\nconst kind = isBig(9) ? "b" : "s"\nconst both = isBig(9) && isBig(1)\n').map(view => view.sentence)
        expect(sentences).toContain('Back in the main program: isBig(7) is replaced by its answer, true. Round 1 starts.')
        expect(sentences).toContain('Back in the main program: isBig(5) is replaced by its answer, false. The loop ends after 2 rounds.')
        expect(sentences).toContain('Back in the main program: isBig(9) is replaced by its answer, true. The ? picks "b".')
        expect(sentences).toContain('Back in the main program: isBig(9) is replaced by its answer, true. So the && goes on to the right side.')
    })

    it('is the code inside the if when the test is false', () => {
        const code = 'let n = 1\nif (n > 3) {\n  n = 9\n}\nn\n'
        const [test] = at(code, 'Is 1 greater than 3?')
        expect(test.sentence).toBe('Is 1 greater than 3? No, so it is false. Skip the code inside the if.')
        expect(test.skipped).toEqual(['{\n  n = 9\n}'])
    })

    it('is nothing when an if without else runs', () => {
        const code = 'let n = 5\nif (n > 3) n = 1\n'
        expect(skipsOf(code).every(step => step.skipped.length === 0)).toBe(true)
    })

    it('says where the code goes on after a test that is false', () => {
        const code = 'let w = "rain"\nlet t = 0\nif (w === "sun") {\n  t = 1\n} else if (w === "snow") {\n  t = 2\n} else {\n  t = 3\n}\n'
        const tests = skipsOf(code).filter(step => step.sentence.startsWith('Is "rain" equal'))
        expect(tests.map(step => step.sentence)).toEqual([
            'Is "rain" equal to "sun"? No, so it is false. Skip to the else if.',
            'Is "rain" equal to "snow"? No, so it is false. Skip to the else.',
        ])
        // the second if is inside the else of the first: both of their skipped sides show
        expect(tests[1].skipped).toEqual(['{\n  t = 1\n}', '{\n  t = 2\n}'])
    })

    it('covers the whole rest of an else if chain when the first test is true', () => {
        const code = 'let w = "sun"\nlet t = 0\nif (w === "sun") {\n  t = 1\n} else if (w === "snow") {\n  t = 2\n} else {\n  t = 3\n}\n'
        const [test] = at(code, 'Is "sun" equal')
        expect(test.skipped).toEqual(['if (w === "snow") {\n  t = 2\n} else {\n  t = 3\n}'])
    })

    it('is picked again in every round of a loop', () => {
        const code = 'for (let i = 0; i < 2; i++) {\n  if (i === 0) {\n    "a"\n  } else {\n    "b"\n  }\n}\n'
        const tests = skipsOf(code).filter(step => /^Is \d equal/.test(step.sentence))
        expect(tests.map(step => step.skipped)).toEqual([['{\n    "b"\n  }'], ['{\n    "a"\n  }']])
    })

    it('is forgotten when a break leaves the if', () => {
        const code = 'let n = 0\nwhile (true) {\n  if (n === 0) {\n    break\n  } else {\n    n = 1\n  }\n}\nn = 5\n'
        const [after] = at(code, 'Next: put 5 in n')
        expect(after.skipped).toEqual([])
    })

    it('says what a value that is not true or false counts as', () => {
        const code = 'let name = ""\nif (name) {\n  name = "x"\n}\nlet count = 3\nif (count) count = 0\n'
        expect(at(code, 'name is')[0].sentence).toBe('name is "". That counts as false. Skip the code inside the if.')
        expect(at(code, 'count is')[0].sentence).toBe('count is 3. That counts as true. Run the code inside the if.')
    })

    it('stays on the card of a call that is over', () => {
        const code = 'function sign(n) {\n  if (n < 0) {\n    return "minus"\n  } else {\n    return "plus"\n  }\n}\nsign(4)\n'
        const views = createStepViews(runEngine(code), code)
        const call = [...views.tree.calls.values()].find(item => item.depth === 1)
        const skipped = call ? views.lastOf(call.id)?.skipped ?? [] : []
        expect(skipped.map(range => code.slice(...range))).toEqual(['{\n    return "minus"\n  }'])
    })
})

describe('the side of a ? : that is not picked', () => {
    it('is passed over until the ? : has its value', () => {
        const code = 'let cold = true\nlet mood = cold ? "cozy" : "sunny"\n'
        const steps = skipsOf(code)
        const test = steps.findIndex(step => step.sentence === 'cold is true. The ? picks "cozy".')
        const answer = steps.findIndex(step => step.sentence.startsWith('true ? "cozy"'))
        expect(test).toBeGreaterThan(0)
        for (const step of steps.slice(test, answer)) expect(step.skipped).toEqual(['"sunny"'])
        expect(steps[answer].skipped).toEqual([])
    })

    it('is the first part when the test is false', () => {
        const code = 'let n = 0\nlet word = n ? "some" : "none"\n'
        const [test] = at(code, 'n is 0')
        expect(test.sentence).toBe('n is 0. That counts as false. The ? picks "none".')
        expect(test.skipped).toEqual(['"some"'])
    })
})

describe('what the test of an if came to', () => {
    // the marks on the card on top at each step: the code each test ends with, and its answer
    const answersOf = (code: string) => viewsOf(code).map(view => ({
        sentence: view.sentence,
        answers: (view.layers[view.layers.length - 1]?.answers ?? []).map(answer => `${code.slice(answer.at - 3, answer.at)}: ${answer.isYes}${answer.isPast ? ', past' : ''}`),
    }))

    it('stays on the test while the code the if picked runs', () => {
        const code = 'let n = 5\nif (n > 3) {\n  n = 1\n}\nn\n'
        const steps = answersOf(code)
        const test = steps.findIndex(step => step.sentence.endsWith('Run the code inside the if.'))
        const end = steps.findIndex(step => step.sentence.startsWith('The if is finished'))
        // the step of the test shows its value in the code, so no mark yet
        expect(steps[test].answers).toEqual([])
        for (const step of steps.slice(test + 1, end + 1)) expect(step.answers).toEqual(['> 3: true'])
        // the if is over: its mark stays, in the quiet look
        expect(steps[end + 1].answers).toEqual(['> 3: true, past'])
    })

    it('marks each test of an else if chain', () => {
        const code = 'let n = 2\nlet size = ""\nif (n > 3) {\n  size = "big"\n} else if (n > 1) {\n  size = "medium"\n} else {\n  size = "small"\n}\n'
        const step = answersOf(code).find(item => item.sentence === 'size now holds "medium".')
        expect(step?.answers).toEqual(['> 3: false', '> 1: true'])
        // the sentence names the part of the chain that runs
        expect(answersOf(code).map(item => item.sentence)).toContain('Is 2 greater than 1? Yes, so it is true. Run the code inside the else if.')
    })

    it('leaves a ? : alone: it is one line', () => {
        const code = 'let n = 0\nconst word = n ? "some" : "none"\n'
        expect(answersOf(code).every(step => step.answers.length === 0)).toBe(true)
    })
})
