import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// A built-in that looks into a text or an array, or takes a part of it, says what its answer
// means: where the place is counted from, where a cut stops, what -1 stands for.

const sentencesOf = (code: string) => buildStepViews(runEngine(code), code).map(view => view.sentence)
// the sentence that gives the answer of the call written as `call`
const answerOf = (code: string, call: string) => {
    const found = sentencesOf(code).find(sentence => sentence.startsWith(`${call} is `))
    if (found === undefined) throw new Error(`no step says "${call} is"`)
    return found.slice(call.length + 4)
}

describe('looking for a part of a text', () => {
    const TEXT = 'const text = "banana"\n'

    it('says whether the part is there', () => {
        expect(answerOf(`${TEXT}const a = text.includes("nan")\n`, '"banana".includes("nan")')).toBe('true: "nan" is in the text.')
        expect(answerOf(`${TEXT}const a = text.includes("x")\n`, '"banana".includes("x")')).toBe('false: "x" is not in the text.')
        expect(answerOf(`${TEXT}const a = text.startsWith("ba")\n`, '"banana".startsWith("ba")')).toBe('true: the text starts with "ba".')
        expect(answerOf(`${TEXT}const a = text.endsWith("ba")\n`, '"banana".endsWith("ba")')).toBe('false: the text does not end with "ba".')
    })

    it('says that capital and small letters differ when that is why it is false', () => {
        expect(answerOf(`${TEXT}const a = text.includes("Nan")\n`, '"banana".includes("Nan")')).toBe('false: "Nan" is not in the text. A capital letter and a small one are different.')
        expect(answerOf(`${TEXT}const a = text.startsWith("B")\n`, '"banana".startsWith("B")')).toBe('false: the text does not start with "B". A capital letter and a small one are different.')
    })

    it('says where the part is, and what -1 means', () => {
        expect(answerOf(`${TEXT}const a = text.indexOf("nan")\n`, '"banana".indexOf("nan")')).toBe('2: the first "nan" starts at place 2 of the text.')
        expect(answerOf(`${TEXT}const a = text.lastIndexOf("a")\n`, '"banana".lastIndexOf("a")')).toBe('5: the last "a" is at place 5 of the text.')
        expect(answerOf(`${TEXT}const a = text.indexOf("x")\n`, '"banana".indexOf("x")')).toBe('-1: -1 means that "x" is not in the text.')
    })
})

describe('taking a part of a text', () => {
    const TEXT = 'const text = "banana"\n'

    it('says which places a cut takes, and where it stops', () => {
        expect(answerOf(`${TEXT}const a = text.slice(0, 3)\n`, '"banana".slice(0, 3)')).toBe('"ban": the characters from place 0 to place 2. It stops before place 3.')
        expect(answerOf(`${TEXT}const a = text.substring(1, 2)\n`, '"banana".substring(1, 2)')).toBe('"a": the character at place 1. It stops before place 2.')
        expect(answerOf(`${TEXT}const a = text.slice(2)\n`, '"banana".slice(2)')).toBe('"nana": the characters from place 2 to the end.')
        expect(answerOf(`${TEXT}const a = text.slice(-3)\n`, '"banana".slice(-3)')).toBe('"ana": the last 3 characters.')
    })

    it('reads a place from a variable too', () => {
        expect(answerOf(`${TEXT}const end = 3\nconst a = text.slice(1, end)\n`, '"banana".slice(1, 3)')).toBe('"an": the characters from place 1 to place 2. It stops before place 3.')
    })

    it('adds nothing when the cut runs past the end', () => {
        expect(answerOf(`${TEXT}const a = text.slice(4, 20)\n`, '"banana".slice(4, 20)')).toBe('"na".')
    })

    it('says which character at and charAt give', () => {
        expect(answerOf(`${TEXT}const a = text.at(-1)\n`, '"banana".at(-1)')).toBe('"a": the last character.')
        expect(answerOf(`${TEXT}const a = text.at(-2)\n`, '"banana".at(-2)')).toBe('"n": the character 2 places from the end.')
        expect(answerOf(`${TEXT}const a = text.charAt(0)\n`, '"banana".charAt(0)')).toBe('"b": the character at place 0.')
    })
})

describe('making a new text from a text', () => {
    const TEXT = 'const text = "banana"\n'

    it('says that replace swaps only the first one', () => {
        expect(answerOf(`${TEXT}const a = text.replace("a", "o")\n`, '"banana".replace("a", "o")')).toBe('"bonana": a new text. Only the first "a" turns into "o".')
        expect(answerOf(`${TEXT}const a = text.replace("b", "B")\n`, '"banana".replace("b", "B")')).toBe('"Banana": a new text with "B" in place of "b".')
        expect(answerOf(`${TEXT}const a = text.replaceAll("a", "o")\n`, '"banana".replaceAll("a", "o")')).toBe('"bonono": a new text with "o" in place of every "a".')
        expect(answerOf(`${TEXT}const a = text.replace("x", "o")\n`, '"banana".replace("x", "o")')).toBe('"banana": "x" is not in the text, so nothing changes.')
    })

    it('says what repeat and padStart add', () => {
        expect(answerOf('const a = "ha".repeat(3)\n', '"ha".repeat(3)')).toBe('"hahaha": "ha" 3 times in a row.')
        expect(answerOf('const a = "5".padStart(2, "0")\n', '"5".padStart(2, "0")')).toBe('"05": filled up with "0" at the start, to 2 characters.')
        expect(answerOf('const a = "5".padEnd(3)\n', '"5".padEnd(3)')).toBe('"5  ": filled up with spaces at the end, to 3 characters.')
        expect(answerOf('const a = "500".padStart(2, "0")\n', '"500".padStart(2, "0")')).toBe('"500".')
    })
})

describe('looking into an array and taking a part of it', () => {
    const NUMS = 'const nums = [5, 3, 8, 3]\n'

    it('says whether and where an item is', () => {
        expect(answerOf(`${NUMS}const a = nums.includes(8)\n`, 'nums.includes(8)')).toBe('true: 8 is in the array.')
        expect(answerOf(`${NUMS}const a = nums.indexOf(3)\n`, 'nums.indexOf(3)')).toBe('1: the first 3 is at place 1 of the array.')
        expect(answerOf(`${NUMS}const a = nums.lastIndexOf(3)\n`, 'nums.lastIndexOf(3)')).toBe('3: the last 3 is at place 3 of the array.')
        expect(answerOf(`${NUMS}const a = nums.indexOf(7)\n`, 'nums.indexOf(7)')).toBe('-1: -1 means that 7 is not in the array.')
    })

    it('keeps the hint at a text where the array holds a number', () => {
        expect(answerOf(`${NUMS}const a = nums.includes("8")\n`, 'nums.includes("8")')).toBe('false: "8" is a text, and the array holds the number 8.')
    })

    it('says which items a cut takes, and that it is a new array', () => {
        expect(answerOf(`${NUMS}const a = nums.slice(1, 3)\n`, 'nums.slice(1, 3)')).toBe('[3, 8]: a new array with the items from place 1 to place 2. It stops before place 3.')
        expect(answerOf(`${NUMS}const a = nums.slice()\n`, 'nums.slice()')).toBe('[5, 3, 8, 3]: a new array with the same items, a copy.')
        expect(answerOf(`${NUMS}const a = nums.slice(-1)\n`, 'nums.slice(-1)')).toBe('[3]: a new array with the last item.')
        expect(answerOf(`${NUMS}const a = nums.concat([1])\n`, 'nums.concat([1])')).toBe('[5, 3, 8, 3, 1]: a new array with the items of both.')
        expect(answerOf(`${NUMS}const a = nums.at(-1)\n`, 'nums.at(-1)')).toBe('3: the last item.')
    })
})
