import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// The sentences of the steps inside a card, in the words of JavaScript: evaluates to, returns,
// scope, short-circuit, iteration, exception. Neither level reads the code of a function out.

const sentencesOf = (code: string, level: 'beginner' | 'advanced' = 'advanced') => buildStepViews(runEngine(code), code, level).map(view => view.sentence)

const COUNTER = 'function makeCounter() {\n  let count = 0\n  return function () {\n    count = count + 1\n    return count\n  }\n}\nconst counter = makeCounter()\ncounter()\n'

describe('the steps inside a card, for an advanced learner', () => {
    it('says that a function object is made without reading its code', () => {
        const sentences = sentencesOf(COUNTER)
        expect(sentences).toContain('A function object is created on the heap, closing over this scope. Its body runs only when called.')
        expect(sentences.some(sentence => sentence.includes('count = count + 1') && sentence.startsWith('A function'))).toBe(false)
        expect(sentencesOf(COUNTER, 'beginner')).toContain('A new function is made. Its code runs only when something calls it.')
    })

    it('says returns and return values', () => {
        const sentences = sentencesOf(COUNTER)
        expect(sentences).toContain('makeCounter() returns a function.')
        expect(sentences).toContain('counter() returns 1.')
        expect(sentences).toContain('Back in the global scope: counter() evaluates to its return value, 1.')
        expect(sentences).toContain('makeCounter refers to a function.')
    })

    it('says evaluates to for names and properties', () => {
        const sentences = sentencesOf('const list = [3, 1]\nlet x = list[5]\nlet n = list.length\n')
        expect(sentences).toContain('list evaluates to a link to [3, 1].')
        expect(sentences).toContain('list[5] evaluates to undefined: the array has no element at index 5. Its 2 elements are at indexes 0 to 1.')
        expect(sentences).toContain('list.length evaluates to 2: the array has 2 elements.')
    })

    it('says where a variable of another card is found: in its scope', () => {
        const sentences = sentencesOf('const rate = 2\nfunction pay(hours) {\n  return hours * rate\n}\npay(3)\n')
        expect(sentences).toContain('rate evaluates to 2, found in the global scope.')
    })

    it('counts iterations of a loop, and says it exits', () => {
        const sentences = sentencesOf('let i = 0\nwhile (i < 2) {\n  i++\n}\n')
        expect(sentences).toContain('Is 0 less than 2? Yes, so it is true. Iteration 1 starts.')
        expect(sentences).toContain('Is 2 less than 2? No, so it is false. The loop exits after 2 iterations.')
        expect(sentences).toContain('Execution continues after the loop.')
    })

    it('says truthy, falsy and short-circuit, and does not read out the code that is passed over', () => {
        const sentences = sentencesOf('const u = null\nconst n = u && u.name\nconst word = 2 ? "some" : "none"\nconst more = u ?? 5\n')
        expect(sentences).toContain('u evaluates to null. That is falsy, so && short-circuits.')
        expect(sentences).toContain('The && expression short-circuits to null.')
        expect(sentences).toContain('u evaluates to null. That is nullish, so ?? evaluates the right operand.')
        expect(sentencesOf('const u = null\nconst n = u && u.name\n', 'beginner')).toContain('The && gives null, from its left side.')
    })

    it('names the branch a ? : takes, not its code', () => {
        const code = 'const ok = false\nconst made = ok ? new Date(0) : [1]\n'
        const sentences = sentencesOf(code)
        expect(sentences).toContain('ok evaluates to false. So the conditional evaluates the expression after the :.')
        expect(sentences).toContain('The conditional expression evaluates to [1].')
        const beginner = sentencesOf(code, 'beginner')
        expect(beginner).toContain('ok is false. The ? picks the second choice, after the :.')
        expect(beginner).toContain('The ? : gives [1].')
    })

    it('says === for the cases of a switch', () => {
        const sentences = sentencesOf('const i = 2\nswitch (i) {\n  case 1:\n    break\n  case 2:\n    break\n}\n')
        expect(sentences).toContain('2 !== 1. Test the next case.')
        expect(sentences).toContain('2 === 2: this case matches, so execution starts here.')
        expect(sentences).toContain('The switch statement completes.')
    })

    it('says exceptions, throw and the stack unwinding', () => {
        const sentences = sentencesOf('function check(n) {\n  if (n < 0) {\n    throw new Error("negative")\n  }\n}\ntry {\n  check(-1)\n} catch (error) {\n  console.log(error.message)\n}\n')
        expect(sentences).toContain('An error object is created on the heap: Error: negative.')
        expect(sentences).toContain('The exception is thrown. The stack unwinds to the nearest catch.')
        expect(sentences).toContain('The exception propagates here, inside a try. Its catch runs next.')
        expect(sentences).toContain('console.log writes negative to the console.')
        expect(sentences).toContain('The try statement completes.')
    })

    it('says that an arrow function with an expression body returns its value', () => {
        expect(sentencesOf('const double = n => n * 2\ndouble(4)\n')).toContain('4 * 2 is 8. An expression body, so the arrow function returns it.')
    })

    it('says assigned, and that an assignment to a frozen object is ignored', () => {
        const sentences = sentencesOf('const cat = { age: 3 }\ncat.age = 4\ncat.name = "Milo"\nconst point = Object.freeze({ x: 1 })\npoint.x = 2\n')
        expect(sentences).toContain('cat.age is assigned 4.')
        expect(sentences).toContain('cat gets a new property, name: it is assigned "Milo".')
        expect(sentences).toContain('The assignment to point.x is ignored: the object is frozen.')
    })

    it('reads a destructuring assignment of places without its code', () => {
        const code = 'const list = [2, 1]\n;[list[0], list[1]] = [list[1], list[0]]\n'
        expect(sentencesOf(code)).toContain('Destructuring assignment: [1, 2] is unpacked into the targets on the left.')
        expect(sentencesOf(code, 'beginner')).toContain('Each place on the left gets its part of [1, 2].')
    })

    it('says bound for the variable of a for...of loop, and elements', () => {
        expect(sentencesOf('const list = [7, 8]\nfor (const item of list) {\n  item\n}\n')).toContain('item is bound to 7, the first element of list.')
    })
})
