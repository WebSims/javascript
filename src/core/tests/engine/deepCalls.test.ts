import { describe, expect, it } from 'vitest'
import { LimitError, parseCode, runProgram } from '@/core'
import { MAX_CALL_DEPTH } from '@/core/simulator'
import { StepView, createStepViews } from '@/core/stepViews'
import { expectSameAsNode, runEngine } from '@/core/tests/run'

// Calls inside calls. A call written in the code does not use the simulator's own stack (see
// Simulator.drive), so the program's calls can go as deep as MAX_CALL_DEPTH. One more is
// JavaScript's own RangeError, which Node throws too, only later. The tests check every
// snapshot of every step against memory, which is slow for deep calls, so most of them stay
// well below the limit, or lower it.

const SHALLOW = { maxCallDepth: 120 }

describe('calls that go deep and come back', () => {
    it.each([
        ['a sum that calls itself 200 times', 'function sum(n) { return n === 0 ? 0 : n + sum(n - 1) }\nconsole.log(sum(200))'],
        ['two functions that call each other', 'const isEven = n => n === 0 ? true : isOdd(n - 1)\nconst isOdd = n => n === 0 ? false : isEven(n - 1)\nconsole.log(isEven(150), isOdd(151), isEven(7))'],
        ['a method that calls itself', 'const list = { size(node) { return node ? 1 + this.size(node.next) : 0 } }\nlet head = null\nfor (let i = 0; i < 150; i++) head = { next: head }\nconsole.log(list.size(head))'],
        ['loops, blocks and try inside each call', 'function down(n) { let found = 0; for (const step of [1]) { try { if (n > 0) { found = down(n - step) + 1 } } finally { found += 0 } } return found }\nconsole.log(down(80))'],
        ['an error thrown at the bottom and caught at the top', 'function dig(n) { if (n === 0) throw new Error("bottom"); return dig(n - 1) }\ntry { dig(300) } catch (e) { console.log(e.message) }'],
        ['an error caught and thrown again on every level', 'function dig(n) { if (n === 0) throw new Error("0"); try { return dig(n - 1) } catch (e) { throw new Error(String(n)) } }\ntry { dig(100) } catch (e) { console.log(e.message) }'],
        ['every finally runs on the way out', 'let count = 0\nfunction dig(n) { try { if (n === 0) throw new Error("bottom"); dig(n - 1) } finally { count++ } }\ntry { dig(150) } catch (e) { console.log(e.message, count) }'],
        ['callbacks that call the function again', 'function walk(node) { let total = node.value; node.kids.forEach(kid => { total += walk(kid) }); return total }\nlet tree = { value: 1, kids: [] }\nfor (let i = 0; i < 30; i++) tree = { value: 1, kids: [tree, { value: 2, kids: [] }] }\nconsole.log(walk(tree))'],
        ['calls written in a generator and in an async function', 'const add = (a, b) => a + b\nfunction* pairs() { yield add(1, 2); try { yield add(3, missing) } catch (e) { yield e.name } }\nconsole.log([...pairs()])\nasync function later() { const first = add(1, 2); await null; return first + add(3, 4) }\nlater().then(value => console.log(value))'],
        ['a generator that hands over to itself', 'function* down(n) { if (n > 0) yield* down(n - 1); yield n }\nconsole.log([...down(30)].length)'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('calls that never come back', () => {
    it.each([
        ['a function without a way out, caught', 'function again() { again() }\ntry { again() } catch (e) { console.log(e.name, e.message, e instanceof RangeError) }'],
        ['a function without a way out, not caught', 'console.log("start")\nfunction count(n) { return 1 + count(n + 1) }\ncount(1)\nconsole.log("never")'],
        ['two functions that call each other', 'const ping = () => pong()\nconst pong = () => ping()\ntry { ping() } catch (e) { console.log(e.name) }'],
        ['a callback that calls the function again', 'function all(list) { return list.map(item => all(list)) }\ntry { all([1]) } catch (e) { console.log(e.name, e.message) }'],
        ['a getter that reads itself', 'const user = { get name() { return this.name } }\ntry { user.name } catch (e) { console.log(e.name, e.message) }'],
        ['a constructor that makes another one', 'class Box { constructor() { this.inner = new Box() } }\ntry { new Box() } catch (e) { console.log(e.name, e.message) }'],
        ['a toString() that asks for the text again', 'const o = { toString() { return `${this}` } }\ntry { String(o) } catch (e) { console.log(e.name, e.message) }'],
        ['the program goes on after the error', 'let deepest = 0\nfunction dig(n) { deepest = n; dig(n + 1) }\ntry { dig(1) } catch (e) { console.log(e.name) }\nfunction sum(n) { return n === 0 ? 0 : n + sum(n - 1) }\nconsole.log(sum(100), deepest > 50)\ntry { dig(1) } catch (e) { console.log("again", e.name) }'],
        ['every finally runs on the way out', 'let opened = 0, closed = 0\nfunction dig() { opened++; try { dig() } finally { closed++ } }\ntry { dig() } catch (e) { console.log(e.name, opened === closed) }'],
    ])('%s', (_, code) => expectSameAsNode(code, [], SHALLOW))

    it('stops at MAX_CALL_DEPTH calls, and runs calls that deep', () => {
        const run = (code: string) => {
            const steps = runProgram(parseCode(code))
            const last = steps[steps.length - 1]
            return { failed: last.bubbleUp === 'throw', variables: last.memorySnapshot.scopes[0].variables }
        }
        const endless = run('let deepest = 0\nfunction dig(n) { deepest = n; dig(n + 1) }\ntry { dig(1) } catch (e) {}\n')
        expect(endless.variables.deepest.value).toEqual({ type: 'primitive', value: MAX_CALL_DEPTH })
        const deep = run(`function sum(n) { return n === 0 ? 0 : n + sum(n - 1) }\nconst total = sum(${MAX_CALL_DEPTH - 1})\n`)
        expect(deep.failed).toBe(false)
        expect(deep.variables.total.value).toEqual({ type: 'primitive', value: MAX_CALL_DEPTH * (MAX_CALL_DEPTH - 1) / 2 })
    })

    it('rejects the promise of an async function that calls itself without end', () => {
        const steps = runEngine('async function again() { return again() }\nagain().catch(e => console.log(e.name, e.message))\n', SHALLOW)
        const printed = steps.flatMap(step => step.consoleAdded ?? []).map(entry => entry.values.map(value => value.type === 'primitive' ? value.value : null))
        expect(printed).toEqual([['RangeError', 'Maximum call stack size exceeded']])
    })

    const thrownIn = (code: string) => {
        const steps = runEngine(code, SHALLOW)
        return (createStepViews(steps, code).at(steps.findIndex(step => step.bubbleUp === 'throw')) as StepView).sentence
    }
    const FULL = 'RangeError: Maximum call stack size exceeded. Too many calls wait inside each other, and there is no room for one more.'

    it('says that the input never changes when a call makes the same call again', () => {
        expect(thrownIn('function sum(n) {\n  if (n === 0) return 0\n  return n + sum(n)\n}\nsum(3)\n')).toBe(`${FULL} sum(3) calls sum(3) again: the input never changes, so the calls never end.`)
    })

    it('names the newest call when the inputs change but never reach the end', () => {
        expect(thrownIn('function fact(n) {\n  if (n === 0) return 1\n  return n * fact(n - 1)\n}\nfact(-1)\n')).toMatch(/one more\. The newest call is fact\(-\d+\)\. Does its input ever reach the case that ends the calls\?$/)
    })

    it('says that a function calls itself every time, for an arrow function too', () => {
        expect(thrownIn('const loop = () => loop()\nloop()\n')).toBe(`${FULL} loop calls itself every time it runs, and nothing stops it. It needs a case that ends without a new call: an if with a return, before the call.`)
        expect(thrownIn('function down(n) {\n  console.log(n)\n  down(n - 1)\n}\ndown(2)\n')).toContain('down calls itself every time it runs')
    })

    it('keeps the question for two functions that call each other, and for a call behind an if', () => {
        expect(thrownIn('function a() { b() }\nfunction b() { a() }\na()\n')).toBe(`${FULL} Does a function here call itself without ever stopping?`)
        expect(thrownIn('function go(n) {\n  if (n !== -1) go(n + 1)\n}\ngo(0)\n')).not.toContain('every time')
    })

    it('says in plain words what the error means', () => {
        const code = 'function count(n) {\n  return 1 + count(n + 1)\n}\ncount(1)\n'
        const steps = runEngine(code, SHALLOW)
        const run = createStepViews(steps, code)
        const thrown = steps.findIndex(step => step.bubbleUp === 'throw')
        expect((run.at(thrown) as StepView).sentence).toBe('RangeError: Maximum call stack size exceeded. Too many calls wait inside each other, and there is no room for one more. count calls itself every time it runs, and nothing stops it. It needs a case that ends without a new call: an if with a return, before the call.')
        expect((run.at(steps.length - 1) as StepView).sentence).toBe('The program stopped: nothing caught the error RangeError: Maximum call stack size exceeded.')
    })

    it('stops the run, and counts the calls, when deep calls fill the memory of the steps', () => {
        const code = 'function count(n) { return 1 + count(n + 1) }\ncount(1)\n'
        const steps = runProgram(parseCode(code), { memoryBudget: 200000 })
        const { stopped } = steps[steps.length - 1]
        expect(stopped?.reason).toBe('memory')
        expect(stopped?.calls).toBeGreaterThan(100)
        expect(stopped?.loop).toBeUndefined()
        expect(createStepViews(steps, code).at(steps.length - 1)?.sentence)
            .toBe(`Stopped: ${stopped?.calls} calls wait inside each other, and every step keeps them all. Does a function call itself without end?`)
    })

    it('never ends as a crash of the simulator, however the calls are nested', () => {
        // Callbacks inside many blocks use the most of the simulator's own stack per call.
        const code = `function dig(n) { ${'{ '.repeat(60)}return [1].map(() => dig(n + 1))${' }'.repeat(60)} }\ndig(1)\n`
        let error: unknown
        try {
            const steps = runProgram(parseCode(code))
            expect(steps[steps.length - 1].bubbleUp).toBe('throw')
        } catch (caught) {
            error = caught
            expect(error).toBeInstanceOf(LimitError)
            expect((error as LimitError).limit).toBe('depth')
            expect((error as LimitError).line).toBe(1)
        }
    })
})
