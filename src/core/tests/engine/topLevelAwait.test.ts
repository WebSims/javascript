import { describe, expect, it } from 'vitest'
import { parseCode, runProgram, buildStepViews } from '@/core'
import { expectSameAsModule, runEngine } from '@/core/tests/run'

// await at the top level of a program: the main program pauses like the call of an async
// function, and the event loop wakes it. Node runs the same code inside an async function.

const PROGRAMS: [string, string][] = [
        ["a value from a promise", "const v = await Promise.resolve(5)\nconsole.log(v)"],
        ["the main program waits for a timer, twice", "console.log('a')\nconst wait = ms => new Promise(done => setTimeout(done, ms))\nawait wait(100)\nconsole.log('b')\nawait wait(50)\nconsole.log('c')"],
        ["what waits in the queues runs while the main program waits", "setTimeout(() => console.log('timer'), 0)\nPromise.resolve().then(() => console.log('micro'))\nconsole.log('before')\nconst x = await 1\nconsole.log('after', x)"],
        ["async functions awaited one after another, and inside a sum", "async function get(n) { await null; return n * 2 }\nconst a = await get(1)\nconst b = await get(a)\nconsole.log(a, b, 1 + await get(10))"],
        ["a rejected promise is caught by try", "try { await Promise.reject(new Error('no')) } catch (e) { console.log('caught', e.message) }\nconsole.log('on')"],
        ["in a loop", "for (const n of [1, 2, 3]) { const d = await Promise.resolve(n * 2); console.log(d) }\nlet i = 0\nwhile (i < 2) { i += await 1 }\nconsole.log(i)"],
        ["Promise.all", "const all = await Promise.all([1, Promise.resolve(2), new Promise(r => setTimeout(() => r(3), 10))])\nconsole.log(all)"],
        ["a rejected promise that nothing catches stops the program", "console.log(1)\nawait Promise.reject(new TypeError('bad'))\nconsole.log(2)"],
        ["two wait for one promise", "const p = new Promise(r => setTimeout(() => r('late'), 5))\np.then(v => console.log('then', v))\nconsole.log(await p)"],
        ["a timer that repeats while the main program waits", "let n = 0\nconst tick = setInterval(() => { n++ }, 10)\nawait new Promise(r => setTimeout(r, 35))\nclearInterval(tick)\nconsole.log(n)"],
        ["functions and var around an await", "function f() { return 1 }\nvar g = 2\nconst o = { async m() { return await f() + g } }\nconsole.log(await o.m(), typeof f, g)"],
        ["an error after an await stops the program", "await null\nthrow new RangeError('after await')"],
        ["an object with then, and an async arrow function called at once", "const t = { then(ok) { ok(42) } }\nconsole.log(await t, await (async () => 'x')())"],
        ["in the test of an if, and a promise of a promise", "label: { if (await true) break label; console.log('no') }\nconsole.log(await (await Promise.resolve(Promise.resolve(7))))"],
    ]

describe('await at the top level', () => {
    it.each(PROGRAMS)('%s', (_, code) => expectSameAsModule(code))

    it('a main program that is never woken ends without its last lines', () => {
        expectSameAsModule('setTimeout(() => console.log("timer"), 10)\nawait new Promise(() => {})\nconsole.log("never")')
    })

    it('builds the view of every step', () => {
        for (const [, code] of PROGRAMS) {
            const steps = runEngine(code)
            expect(buildStepViews(steps, code)).toHaveLength(steps.length)
        }
    })
})

describe('reading code with an await at the top level', () => {
    const code = 'const v = await p // why\nlet x = { a: [1, await q] }\nfor (const u of us) { await u }'
    type Part = { type: string, range: [number, number], loc: { start: { line: number, column: number }, end: { line: number, column: number } } }
    const program = parseCode(code) as unknown as Part & { body: Part[], tokens: Part[], comments: Part[] }

    it('gives every part its place in the code as written', () => {
        expect(program.range).toEqual([0, code.length])
        expect(program.loc.end).toEqual({ line: 3, column: 31 })
        expect(program.body.map(part => code.slice(...part.range))).toEqual(code.replace(' // why', '').split('\n'))
        expect(program.body.map(part => [part.loc.start.line, part.loc.start.column, part.loc.end.column])).toEqual([[1, 0, 17], [2, 0, 27], [3, 0, 31]])
        expect(program.tokens.map(token => code.slice(...token.range)).join(' ')).toBe('const v = await p let x = { a : [ 1 , await q ] } for ( const u of us ) { await u }')
        expect(program.comments.map(comment => code.slice(...comment.range))).toEqual(['// why'])
    })

    it('tells a mistake for the code as written', () => {
        expect(() => parseCode('function f() { await p }')).toThrow(/\(1:21\)/)
        expect(() => parseCode('await 1 })(); (() => {')).toThrow(/\(1:8\)/)
    })

    it('tells the mistake that is not the await', () => {
        // the parser itself stops at the await of the top level, which is no mistake
        expect(() => parseCode('const v = await p\nlet = ]')).toThrow(/^invalid expression \(2:6\)/)
        expect(() => parseCode('await p\nlet a = (1 + 2\nlet b = 3')).toThrow(/^'\)' expected.*\(3:0\)[^]*note: .*\(2:8\)/)
    })

    it('tells an await in a function that is not async, also after one at the top level', () => {
        expect(() => parseCode('await p\nfunction f() {\n  await p\n}')).toThrow(/^';' expected \(3:8\)$/)
        expect(() => parseCode('const a = await p; function f() { await p }')).toThrow(/^';' expected \(1:40\)$/)
    })

    it('tells a return outside a function with its place', () => {
        expect(() => parseCode('await p\nreturn 2')).toThrow(/^'return' not in a function \(2:0\)/)
    })

    it('keeps a return outside a function a mistake', () => {
        expect(() => parseCode('await 1\nreturn 2')).toThrow(SyntaxError)
        const steps = runProgram(parseCode('const f = async () => { return await 1 }\nawait f()'))
        expect(steps[steps.length - 1].bubbleUp).toBeUndefined()
    })

    it('reads code without an await as before', () => {
        expect((parseCode('let awaited = 1') as unknown as Part).range).toEqual([0, 15])
    })
})
