import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// The sentences of the steps that open and close cards, in the words of each level. A beginner
// reads cards, memory and answers; an advanced learner reads the call stack, scopes, hoisting,
// closures and garbage collection.

const sentencesOf = (code: string, level: 'beginner' | 'advanced') => buildStepViews(runEngine(code), code, level).map(view => view.sentence)

const COUNTER = 'function makeCounter() {\n  let count = 0\n  return function () {\n    count = count + 1\n    return count\n  }\n}\nconst counter = makeCounter()\ncounter()\n'

describe('the words of cards for an advanced learner', () => {
    it('says how the script starts and how it hoists the names of the program', () => {
        const sentences = sentencesOf(COUNTER, 'advanced')
        expect(sentences[0]).toBe('Ready to execute the script, one step at a time.')
        expect(sentences[1]).toBe('The global execution context is pushed onto the call stack, with the global scope.')
        expect(sentences[2]).toBe('Hoisting: the function declaration makeCounter is created whole. counter is hoisted but stays uninitialized (TDZ) until its line runs.')
        expect(sentencesOf('var a = 1\nlet b = 2\nconst c = 3\n', 'advanced')[2])
            .toBe('Hoisting: b and c are hoisted but stay uninitialized (TDZ) until their lines run. a is hoisted and initialized to undefined.')
    })

    it('says that a call is pushed onto the call stack and popped off it', () => {
        const sentences = sentencesOf(COUNTER, 'advanced')
        expect(sentences).toContain('Call makeCounter(). The global code pauses here until the call returns.')
        expect(sentences).toContain('makeCounter() is pushed onto the call stack with a new function scope. The global code waits for its return value.')
        expect(sentences).toContain('Hoisting: count is hoisted but stays uninitialized (TDZ) until its line runs.')
        expect(sentences).toContain('counter() is popped off the call stack. Its return value, 1, goes back to the global code.')
        expect(sentences[sentences.length - 1]).toBe('The script has finished. The call stack is empty.')
    })

    it('says closure where the memory of a call stays alive', () => {
        expect(sentencesOf(COUNTER, 'advanced'))
            .toContain('makeCounter() is popped off the call stack. Its scope stays alive in a closure: a function made here still references count.')
        expect(sentencesOf(COUNTER, 'beginner'))
            .toContain('The makeCounter() card is finished, but its memory stays alive: a function made here can still use count.')
    })

    it('says how parameters are bound, with default values and arguments too many or too few', () => {
        expect(sentencesOf('function add(a, b = 10) {\n  return a + b\n}\nadd(1)\n', 'advanced'))
            .toContain('The parameters of add(1) are bound in its scope: a = 1 and b = 10, its default value.')
        expect(sentencesOf('function add(a, b) {\n  return a + b\n}\nadd(1)\n', 'advanced'))
            .toContain('The parameters of add(1) are bound in its scope: a = 1 and b = undefined. No argument is passed for b.')
        expect(sentencesOf('function add(a, b) {\n  return a + b\n}\nadd(1, 2, 3)\n', 'advanced'))
            .toContain('The parameters of add(1, 2, 3) are bound in its scope: a = 1 and b = 2. It declares 2 parameters, so the extra argument 3 is ignored.')
        expect(sentencesOf('function fact(n) {\n  if (n === 0) return 1\n  return n * fact(n - 1)\n}\nfact(1)\n', 'advanced'))
            .toContain('The parameters of fact(0) are bound in its scope: n = 0. fact(1) keeps its own n: each call has its own execution context.')
    })

    it('says block scope for a loop and a block', () => {
        const sentences = sentencesOf('for (let i = 0; i < 1; i++) {}\n{\n  const inner = 1\n}\n', 'advanced')
        expect(sentences).toContain('Enter the loop. i is declared in the block scope of the for loop.')
        expect(sentences).toContain('The loop ends. Its block scope is discarded, and i goes out of scope.')
        expect(sentences).toContain('inner is declared in the block scope of this block.')
        expect(sentences).toContain('Leave the block. Its block scope is discarded, and inner goes out of scope.')
    })

    it('says exception and catch parameter', () => {
        const sentences = sentencesOf('try {\n  throw new Error("no")\n  const x = 1\n} catch (error) {\n  console.log(error.message)\n}\n', 'advanced')
        expect(sentences).toContain('Control jumps to the catch block. The rest of the try block is skipped.')
        expect(sentences).toContain('The exception is bound to the catch parameter error: Error: no.')
        expect(sentencesOf('function f() {\n  throw new Error("no")\n}\nf()\n', 'advanced'))
            .toContain('The exception unwinds f() off the call stack and propagates to the global code.')
    })

    it('says reference and garbage collection for objects', () => {
        const sentences = sentencesOf('let cat = { name: "Tom" }\nlet other = cat\nother = null\ncat = null\n', 'advanced')
        expect(sentences).toContain('cat is assigned a reference to { name: "Tom" }.')
        expect(sentences).toContain('other is assigned a reference to the same object as cat. No copy is made.')
        expect(sentences).toContain('cat is assigned null. Nothing references { name: "Tom" } any more, so it can be garbage-collected.')
    })

    it('says why a loop never ends without quoting its test', () => {
        const [last] = sentencesOf('let i = 0\nwhile (i < 3) {}\n', 'advanced').slice(-1)
        expect(last).toBe('The loop body never changes i, so the loop condition never becomes false. The simulator stops here.')
    })

    it('says an uncaught exception and an uncalled function', () => {
        expect(sentencesOf('throw new Error("no")\n', 'advanced').slice(-1)[0]).toBe('The script stopped with an uncaught exception: Error: no.')
        expect(sentencesOf('function greet() {}\n', 'advanced').slice(-1)[0])
            .toBe('The script has finished, but no function body ran: nothing calls greet. To run it, add a call like greet().')
    })
})

describe('the words of cards for a beginner', () => {
    // The words of JavaScript that only the advanced sentences of cards use.
    const ADVANCED = /call stack|hoist|execution context|garbage|closure|popped|pushed onto|TDZ|uninitialized|exception/i

    it('keep to plain words in every example', () => {
        for (const name of readdirSync('src/examples')) {
            let code: string
            try {
                code = readFileSync(`src/examples/${name}/main.js`, 'utf8')
            } catch {
                continue
            }
            for (const sentence of sentencesOf(code, 'beginner')) expect(sentence, name).not.toMatch(ADVANCED)
        }
    })
})
