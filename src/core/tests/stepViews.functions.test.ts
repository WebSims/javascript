import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// What a beginner asks about functions: why an input holds a value the call did not give, why
// the call inside runs first, whose `n` this is, and why a function that is made does not run.

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)
const sentencesOf = (code: string) => viewsOf(code).map(view => view.sentence)

describe('an input with a value after an =', () => {
    const GREET = 'function greet(name = "you", mark = "!") {\n  return "Hi " + name + mark\n}\n'

    it('says where its value comes from when the call gives none', () => {
        expect(sentencesOf(`${GREET}greet("Ana")\n`)).toContain('greet("Ana") gets its own memory: name = "Ana" and mark = "!", the value after its =.')
    })

    it('says so for several at once', () => {
        expect(sentencesOf(`${GREET}greet()\n`)).toContain('greet() gets its own memory: name = "you" and mark = "!", the values after their =.')
    })

    it('says so too when the call gives undefined', () => {
        expect(sentencesOf(`${GREET}greet(undefined, "?")\n`)).toContain('greet(undefined, "?") gets its own memory: name = "you", the value after its = and mark = "?".')
    })

    it('says nothing more when the call gives every value', () => {
        expect(sentencesOf(`${GREET}greet("Ana", "?")\n`)).toContain('greet("Ana", "?") gets its own memory: name = "Ana" and mark = "?".')
    })

    it('does not fly from the call: the value is not there', () => {
        const view = viewsOf(`${GREET}greet("Ana")\n`).find(item => item.sentence.startsWith('greet("Ana") gets its own memory'))
        expect(view?.flights.map(flight => 'name' in flight.to ? flight.to.name : '')).toEqual(['name'])
    })

    it('still says that a plain input got no value', () => {
        expect(sentencesOf('function add(a, b) {\n  return a + b\n}\nadd(1)\n')).toContain('add(1) gets its own memory: a = 1 and b = undefined. The call gives no value for b.')
    })
})

describe('a function that calls itself', () => {
    const sentences = sentencesOf('function factorial(n) {\n  if (n <= 1) return 1\n  return n * factorial(n - 1)\n}\nfactorial(3)\n')

    it('says that the call that waits keeps its own values', () => {
        expect(sentences).toContain('factorial(3) gets its own memory: n = 3.')
        expect(sentences).toContain('factorial(2) gets its own memory: n = 2. factorial(3) keeps its own n.')
        expect(sentences).toContain('factorial(1) gets its own memory: n = 1. factorial(2) keeps its own n.')
    })

    it('does not say so for a call of another function', () => {
        const other = sentencesOf('function double(n) {\n  return n * 2\n}\nfunction twice(n) {\n  return double(n)\n}\ntwice(2)\n')
        expect(other).toContain('double(2) gets its own memory: n = 2.')
    })

    it('does not say so for the calls a built-in makes', () => {
        const mapped = sentencesOf('const list = [1, 2].map(n => n * 2)\n')
        expect(mapped.filter(sentence => sentence.includes('keeps its own'))).toEqual([])
    })
})

describe('a call written as an input of another call', () => {
    const DOUBLE = 'function double(n) {\n  return n * 2\n}\nfunction add(a, b) {\n  return a + b\n}\n'

    it('says why it runs first', () => {
        expect(sentencesOf(`${DOUBLE}add(double(2), 3)\n`)).toContain('add needs its inputs first. Get ready to call double.')
    })

    it('says so once for a call', () => {
        const sentences = sentencesOf(`${DOUBLE}add(double(2), double(3))\n`)
        expect(sentences.filter(sentence => sentence.endsWith('Get ready to call double.'))).toEqual(['add needs its inputs first. Get ready to call double.', 'Get ready to call double.'])
    })

    it('speaks of one input when the call has one', () => {
        expect(sentencesOf(`${DOUBLE}console.log(double(2))\n`)).toContain('console.log needs its input first. Get ready to call double.')
    })

    it('says nothing more for a call that is no input', () => {
        expect(sentencesOf(`${DOUBLE}const x = double(2) + 1\n`)).toContain('Get ready to call double.')
    })
})

describe('a function that is made where it is used', () => {
    it('says that its code runs only when called, without quoting it', () => {
        const sentences = sentencesOf('const triple = (n) => n * 3\n')
        expect(sentences).toContain('Next: put the function (n) => n * 3 in triple.')
        expect(sentences).toContain('A new function is made. Its code runs only when something calls it.')
        expect(sentences).toContain('triple now holds a function.')
    })

    it('does not say "the function function"', () => {
        const sentences = sentencesOf('const hi = function () { return 1 }\n')
        expect(sentences).toContain('Next: put function () { return 1 } in hi.')
        expect(sentences).toContain('A new function is made. Its code runs only when something calls it.')
    })

    it('does not quote a long function', () => {
        const sentences = sentencesOf('const greet = function (who) {\n  console.log("Hello there, " + who + ", how are you today?")\n}\n')
        expect(sentences).toContain('Next: put this function in greet.')
        expect(sentences).toContain('A new function is made. Its code runs only when something calls it.')
    })

    it('is made in one step when it is an input', () => {
        const sentences = sentencesOf('const list = [1, 2].map(n => n + 1)\n')
        expect(sentences).not.toContain('Look at the function n => n + 1.')
        expect(sentences).toContain('A new function is made. Its code runs only when something calls it.')
    })

    it('leaves a function read by its name as it was', () => {
        expect(sentencesOf('function double(n) {\n  return n * 2\n}\ndouble(1)\n')).toContain('double is a function in memory.')
    })
})
