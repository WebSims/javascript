import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// The sentences of a line that starts, and of a part that is worked out, in each level's words.
const sentencesOf = (code: string, level: 'beginner' | 'advanced' = 'advanced') => buildStepViews(runEngine(code), code, level).map(view => view.sentence)

const CODE = `function makeCounter() {
  let count = 0
  return function () {
    count++
    return count
  }
}
const counter = makeCounter()
counter()
let total = 0
for (let i = 0; i < 2; i++) {
  total += i
}
if (total > 0) {
  total = total * 2
}
const user = { name: "Ana", pet: null }
const pet = user.pet?.name
for (const n of [1, 2]) {
  console.log(n + 1)
}
function reset(n) {
  n = 0
}
reset(total)
`

describe('the sentences of a line in advanced words', () => {
    const sentences = sentencesOf(CODE)

    it('names declarations, bindings and the call stack', () => {
        expect(sentences).toContain('Next: a const declaration: evaluate makeCounter(), then bind the result to counter.')
        expect(sentences).toContain('Next: a let declaration: count is initialized to 0.')
        expect(sentences).toContain('Next: return a new function to the caller.')
        expect(sentences).toContain('Next: a const declaration: user is bound to the object { name: "Ana", pet: null }.')
    })

    it('names loops, conditions and iterations', () => {
        expect(sentences).toContain('Next: a for statement. The body repeats while the loop condition is truthy.')
        expect(sentences).toContain('Before each iteration, the loop condition is evaluated.')
        expect(sentences).toContain('Iteration 1 is over. The update expression runs.')
        expect(sentences).toContain('Next: an if statement. Is its condition truthy or falsy?')
        expect(sentences).toContain('Next: a for...of statement. Iterate over each item of [1, 2].')
    })

    it('names assignments and operators', () => {
        expect(sentences).toContain('Next: increment count.')
        expect(sentences.some(sentence => sentence.startsWith('The ++ operator increments count: 0 + 1 is 1. count is assigned 1'))).toBe(true)
        expect(sentences).toContain('Next: a += compound assignment. Evaluate the right-hand side, then update total.')
        expect(sentences).toContain('A compound += assignment. 0 + 1 evaluates to 1, so total is assigned 1.')
        expect(sentences).toContain('Next: an assignment. Evaluate the right-hand side, then assign it to total.')
    })

    it('names the heap, the optional chain and parameters', () => {
        expect(sentences).toContain('An object literal creates a new object on the heap: { name: "Ana", pet: null }.')
        expect(sentences).toContain('user.pet is null, so ?. short-circuits and does not access name: user.pet?.name evaluates to undefined, not a TypeError.')
        expect(sentences.some(sentence => sentence.endsWith('Careful: this reassigns only the parameter n, a local binding. The total passed as the argument is unchanged.'))).toBe(true)
    })

    it('says the same steps as the beginner words, one sentence each', () => {
        const beginner = sentencesOf(CODE, 'beginner')
        expect(beginner).toHaveLength(sentences.length)
        expect(beginner).toContain('Next: put the value of makeCounter() in counter.')
        expect(beginner).toContain('Next: add the right side to total. The right side is worked out first.')
        expect(beginner).toContain('Next: check the if. Is its test true or false?')
    })
})

describe('the code of a line', () => {
    it('is not read out, in either level', () => {
        const code = 'let a = 2\nlet b = a * 3 + 1\nb = b - a\nif (a < b && b > 0) {\n  console.log(a + b)\n}\nconst double = (n) => n * 2\nconst list = [a, b].map((n) => n + 1)\nwhile (a < 4) a = a + 1\n'
        for (const level of ['beginner', 'advanced'] as const) {
            const said = sentencesOf(code, level).filter(sentence => sentence.startsWith('Next:'))
            expect(said.length, level).toBeGreaterThan(5)
            for (const quoted of ['a * 3', 'b - a', 'a < b', 'a + b', '=>', 'n * 2', '.map(', 'a + 1']) {
                expect(said.filter(sentence => sentence.includes(quoted)), `${level}: ${quoted}`).toEqual([])
            }
        }
    })

    it('says what kind of part is worked out', () => {
        const code = 'const list = [1, 2]\nconst i = 0\nconst sum = list[i] + list[i + 1]\n'
        expect(sentencesOf(code, 'beginner')).toContain('Work out the +. First find the value on each side.')
        expect(sentencesOf(code)).toContain('Evaluate the + expression: both operands first, left to right.')
        expect(sentencesOf(code, 'beginner')).toContain('Look up an item of list. First work out which place.')
        expect(sentencesOf(code)).toContain('Evaluate the computed member access: the key first, then look it up in list.')
    })

    it('keeps the warnings, in advanced words too', () => {
        const sentences = sentencesOf('function total(a, b) {\n  return\n    a + b\n}\nconst t = total(1, 2)\nlet n = 3\nwhile (n = 1) {\n  break\n}\n')
        expect(sentences).toContain('Careful: the line break ends the return statement (automatic semicolon insertion), so it returns undefined. The line under it is unreachable.')
        expect(sentences).toContain('The loop evaluates its condition. Careful: a single = is an assignment: it assigns 1 to n. To compare, use ===.')
    })
})

describe('a line that is only a call', () => {
    // the line is marked in the code: saying it again tells the viewer nothing
    const CALL = 'function add(a, b) {\n  return a + b\n}\nadd(2, 3)\n'

    it('is named by its function, and not repeated', () => {
        expect(sentencesOf(CALL, 'beginner')).toContain('Next: call add.')
        expect(sentencesOf(CALL, 'advanced')).toContain('Next: evaluate the call to add.')
    })
})
