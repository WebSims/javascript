import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// sort and toSorted call a function for two items and read the sign of its answer. The
// sentences say which two are compared and what the answer means for their order.

const sentencesOf = (code: string) => buildStepViews(runEngine(code), code).map(view => view.sentence)

describe('a sort that calls a function', () => {
    it('says which two items it asks about, and that the card waits only once', () => {
        const sentences = sentencesOf('const nums = [10, 9, 1]\nnums.sort((a, b) => a - b)\n')
        const asks = sentences.filter(sentence => sentence.startsWith('sort asks'))
        expect(asks[0]).toMatch(/^sort asks which comes first, \d+ or \d+: it calls function\(\d+, \d+\)\. The main program waits until sort is done\.$/)
        expect(asks.length).toBeGreaterThan(1)
        asks.slice(1).forEach(sentence => { expect(sentence).toMatch(/^sort asks which comes first, \d+ or \d+: it calls function\(\d+, \d+\)\.$/) })
    })

    it('says what an answer above 0 means', () => {
        const sentences = sentencesOf('const nums = [9, 1]\nnums.sort((a, b) => a - b)\n')
        expect(sentences).toContain('sort asks which comes first, 9 or 1: it calls function(9, 1). The main program waits until sort is done.')
        expect(sentences).toContain('The function(9, 1) card is finished. 8 is more than 0, so 1 comes before 9.')
    })

    it('says what an answer below 0 means', () => {
        const sentences = sentencesOf('const nums = [1, 9]\nnums.sort((a, b) => a - b)\n')
        expect(sentences).toContain('The function(1, 9) card is finished. -8 is less than 0, so 1 comes before 9.')
    })

    it('says that 0 keeps the order', () => {
        const sentences = sentencesOf('const nums = [5, 5]\nnums.sort((a, b) => a - b)\n')
        expect(sentences).toContain('The function(5, 5) card is finished. 0 means no difference: 5 and 5 keep their order.')
    })

    it('reads the other way around for b - a', () => {
        const sentences = sentencesOf('const nums = [1, 9]\nnums.sort((a, b) => b - a)\n')
        expect(sentences).toContain('The function(1, 9) card is finished. 8 is more than 0, so 9 comes before 1.')
    })

    it('names texts as they are', () => {
        const sentences = sentencesOf('const words = ["pear", "fig"]\nwords.sort((a, b) => a.length - b.length)\n')
        expect(sentences).toContain('sort asks which comes first, "pear" or "fig": it calls function("pear", "fig"). The main program waits until sort is done.')
        expect(sentences).toContain('The function("pear", "fig") card is finished. 1 is more than 0, so "fig" comes before "pear".')
    })

    it('names two objects by the names the function gives them', () => {
        const sentences = sentencesOf('const people = [{ age: 30 }, { age: 20 }]\npeople.sort((a, b) => a.age - b.age)\n')
        expect(sentences).toContain('sort asks which of two items comes first: it calls function(object, object). The main program waits until sort is done.')
        expect(sentences).toContain('The function(object, object) card is finished. 10 is more than 0, so b comes before a.')
    })

    it('works for a function with a name', () => {
        const sentences = sentencesOf('function byAge(left, right) {\n  return left.age - right.age\n}\nconst people = [{ age: 20 }, { age: 30 }]\npeople.sort(byAge)\n')
        expect(sentences).toContain('sort asks which of two items comes first: it calls byAge(object, object). The main program waits until sort is done.')
        expect(sentences).toContain('The byAge(object, object) card is finished. -10 is less than 0, so left comes before right.')
    })

    it('says so for toSorted', () => {
        const sentences = sentencesOf('const nums = [9, 1]\nconst sorted = nums.toSorted((a, b) => a - b)\n')
        expect(sentences).toContain('toSorted asks which comes first, 9 or 1: it calls function(9, 1). The main program waits until toSorted is done.')
        expect(sentences).toContain('The function(9, 1) card is finished. 8 is more than 0, so 1 comes before 9.')
    })

    it('warns when the function answers true or false', () => {
        const sentences = sentencesOf('const nums = [3, 1]\nnums.sort((a, b) => a > b)\n')
        expect(sentences).toContain('The function(3, 1) card is finished. Careful: its answer is true, but sort needs a number: less than 0 when 3 comes first, more than 0 when 1 comes first.')
    })

    it('keeps the words for a function with no return', () => {
        const sentences = sentencesOf('const nums = [2, 1]\nnums.sort((a, b) => { a - b })\n')
        expect(sentences).toContain('The function(2, 1) card is finished. It has no return, so sort gets undefined.')
    })

    it('leaves a function that map calls alone', () => {
        const sentences = sentencesOf('const nums = [2, 1]\nconst more = nums.map((n, i) => n + i)\n')
        expect(sentences.filter(sentence => /comes (first|before)/.test(sentence))).toEqual([])
    })
})

describe('the two items a sort compares', () => {
    const viewsOf = (code: string) => buildStepViews(runEngine(code), code)
    const marksOf = (code: string) => viewsOf(code).map(view => ({
        sentence: view.sentence,
        current: view.objects.flatMap(object => object.entries.filter(entry => entry.isCurrent).map(entry => entry.key)),
        from: view.flights.map(flight => flight.from.place === 'object' && flight.from.key),
    }))

    it('are marked in the array from the call until its card closes', () => {
        const steps = marksOf('const nums = [10, 9, 1]\nnums.sort((a, b) => a - b)\n')
        const call = steps.findIndex(step => step.sentence.startsWith('sort asks which comes first, 9 or 1'))
        const end = steps.findIndex(step => step.sentence.startsWith('The function(9, 1) card is finished.'))
        expect(end).toBeGreaterThan(call)
        steps.slice(call, end + 1).forEach(step => { expect(step.current).toEqual(['1', '2']) })
        expect(steps[call - 1].current).toEqual([])
    })

    it('fly from their rows into the card', () => {
        const steps = marksOf('const nums = [10, 9, 1]\nnums.sort((a, b) => a - b)\n')
        const filled = steps.find(step => step.sentence === 'function(9, 1) gets its own memory: a = 9 and b = 1.')
        expect(filled?.from).toEqual(['1', '2'])
    })

    it('are marked when they are objects', () => {
        const steps = marksOf('const people = [{ age: 30 }, { age: 20 }]\npeople.sort((a, b) => a.age - b.age)\n')
        const call = steps.find(step => step.sentence.startsWith('sort asks which of two items comes first'))
        expect([...(call?.current ?? [])].sort()).toEqual(['0', '1'])
    })

    it('are both marked when the same value is there twice', () => {
        const steps = marksOf('const nums = [5, 5]\nnums.sort((a, b) => a - b)\n')
        const call = steps.find(step => step.sentence.startsWith('sort asks which comes first, 5 or 5'))
        expect(call?.current).toEqual(['0', '1'])
    })

    it('are not marked when nobody can say which of the same values is meant', () => {
        const steps = marksOf('const nums = [9, 1, 9]\nnums.sort((a, b) => a - b)\n')
        // 9 is there twice: a call that compares a 9 with the 1 cannot say which 9 it has
        const calls = steps.filter(step => step.sentence.startsWith('sort asks') && step.sentence.includes(' 1'))
        expect(calls.length).toBeGreaterThan(0)
        calls.forEach(step => { expect(step.current).toEqual([]) })
        const filled = steps.filter(step => /gets its own memory: a = (1 and b = 9|9 and b = 1)\./.test(step.sentence))
        expect(filled.length).toBeGreaterThan(0)
        filled.forEach(step => { expect(step.from).toEqual([false, false]) })
    })

    it('are marked in the array before the dot of a chain', () => {
        const steps = marksOf('const nums = [3, 1]\nconst sorted = nums.slice().sort((a, b) => a - b)\n')
        const call = steps.find(step => step.sentence.startsWith('sort asks which comes first, 3 or 1'))
        expect(call?.current).toEqual(['0', '1'])
    })
})

