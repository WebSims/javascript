import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// The sentences of array methods, callbacks and built-in hints in the words of each level: the
// words of JavaScript for an advanced reader, and never the code of the line read out.

const sentencesOf = (code: string, level: 'beginner' | 'advanced' = 'advanced') => buildStepViews(runEngine(code), code, level).map(view => view.sentence)

describe('array methods, advanced', () => {
    it('say that the method mutates the array in place, and what it returns', () => {
        const sentences = sentencesOf('const list = [3, 1]\nlist.push(9)\nconst size = list.unshift(0)\nconst last = list.pop()\nlist.shift()\n')
        expect(sentences).toContain('push appends 9 to list, mutating it in place. Its length is now 3.')
        expect(sentences).toContain('unshift prepends 0 to list, mutating it in place. It returns the new length, 4, not the array.')
        expect(sentences).toContain('pop removes the last element of list and returns it: 9.')
        expect(sentences).toContain('shift removes the first element, 0, from list. Its length is now 2.')
    })

    it('name places by index for a splice', () => {
        const sentences = sentencesOf('const list = [1, 2, 3, 4]\nconst out = list.splice(1, 2)\nlist.splice(1, 0, 9)\n')
        expect(sentences).toContain('splice removes the elements at indexes 1 and 2 from list, in place. It returns the removed elements in a new array: [2, 3].')
        expect(sentences).toContain('splice inserts 9 into list at index 1, in place.')
    })

    it('say that sort without a comparator compares strings', () => {
        const sentences = sentencesOf('const nums = [10, 9]\nnums.sort()\n')
        expect(sentences).toContain('sort reorders nums in place: without a comparator, it compares the elements as strings, so 10 comes before 9. Pass one: sort((a, b) => a - b).')
    })

    it('never read the call out, at either level', () => {
        const code = 'const list = [3, 1, 2]\nlist.sort((a, b) => a - b)\n'
        for (const level of ['beginner', 'advanced'] as const) {
            const said = sentencesOf(code, level).filter(sentence => !sentence.startsWith('Next:') && !sentence.startsWith('A new function'))
            expect(said.some(sentence => sentence.includes('=> a - b'))).toBe(false)
        }
    })
})

describe('callbacks, advanced', () => {
    it('say which element the callback gets and what map and filter do with its return value', () => {
        const sentences = sentencesOf('const nums = [1, 2]\nconst doubled = nums.map((n) => n * 2)\nconst big = nums.filter((n) => n > 1)\n')
        expect(sentences.some(sentence => sentence.startsWith('map calls its callback function(1) with 1, the element at index 0.'))).toBe(true)
        expect(sentences).toContain('function(1) returns 2. map stores it in the new array.')
        expect(sentences).toContain('map returns a new array of the callback\'s return values: [2, 4].')
        expect(sentences).toContain('function(1) returns false, so filter skips 1.')
        expect(sentences).toContain('filter returns a new array of the elements that passed the test: [2].')
    })

    it('call the value of reduce the accumulator', () => {
        const sentences = sentencesOf('const sum = [1, 2].reduce((total, n) => total + n, 0)\n')
        expect(sentences.some(sentence => sentence.startsWith('reduce calls its callback function(0, 1): 0 is the initial value, 1 the element at index 0.'))).toBe(true)
        expect(sentences).toContain('function(0, 1) returns 1. reduce keeps it as the accumulator.')
        expect(sentences).toContain('reduce returns the final value of the accumulator, 3.')
    })

    it('call the function of a sort the comparator', () => {
        const sentences = sentencesOf('const list = [2, 1].sort((a, b) => a - b)\n')
        expect(sentences.some(sentence => sentence.startsWith('sort calls the comparator function('))).toBe(true)
        expect(sentences.some(sentence => /^function\(\d, \d\) returns -?\d+\. A (positive|negative) number puts \d before \d\.$/.test(sentence))).toBe(true)
    })

    it('say truthy and falsy for an answer that is not a boolean', () => {
        const sentences = sentencesOf('const found = ["", "a"].find((text) => text)\n')
        expect(sentences).toContain('function("") returns "", which is falsy, so find moves on to the next element.')
        expect(sentences).toContain('find returns "a", the first element that passed the test.')
    })
})

describe('hints and operators, advanced', () => {
    it('use the words of coercion and equality', () => {
        const sentences = sentencesOf('const a = 1 + "2"\nconst b = "5" == 5\nconst c = 1 === "1"\nconst d = [1] === [1]\n')
        expect(sentences).toContain('1 + "2" evaluates to "12": "2" is a string, so + concatenates instead of adding.')
        expect(sentences).toContain('"5" == 5 evaluates to true: loose equality coerces the string to a number first.')
        expect(sentences).toContain('1 === "1" evaluates to false: strict equality does not coerce, so a number is never === a string.')
        expect(sentences).toContain('[1] === [1] evaluates to false: these are references to two different arrays, and === compares references, not contents.')
    })

    it('say truthy for a test that only looks false', () => {
        const sentences = sentencesOf('if ("false") {\n  console.log(1)\n}\n')
        expect(sentences.some(sentence => sentence.includes('Careful: "false" is a non-empty string, and every string but "" is truthy.'))).toBe(true)
    })

    it('say index and string where a beginner reads place and text', () => {
        const sentences = sentencesOf('const s = "banana"\nconst at = s.indexOf("an")\nconst part = s.slice(1, 3)\nconst big = Math.floor(3.7)\n')
        expect(sentences).toContain('"banana".indexOf("an") evaluates to 1: the first "an" starts at index 1 of the string.')
        expect(sentences).toContain('"banana".slice(1, 3) evaluates to "an": the characters from index 1 to index 2. The end index 3 is not included.')
        expect(sentences).toContain('Math.floor(3.7) evaluates to 3: rounded down to an integer.')
        const beginner = sentencesOf('const s = "banana"\nconst at = s.indexOf("an")\n', 'beginner')
        expect(beginner).toContain('"banana".indexOf("an") is 1: the first "an" starts at place 1 of the text.')
    })

    it('say what a built-in creates', () => {
        const sentences = sentencesOf('const ages = new Map()\nages.set("Ana", 9)\nconst keys = Object.keys({ a: 1 })\n')
        expect(sentences).toContain('new Map() creates a Map, Map(0) {}: a collection of key-value entries.')
        expect(sentences).toContain('Object.keys({ a: 1 }) returns a new array of the object\'s own property names: ["a"].')
    })
})
