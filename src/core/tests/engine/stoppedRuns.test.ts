import { describe, expect, it } from 'vitest'
import { MAX_SAME_ROUNDS, MAX_STEPS, MAX_STUCK_ROUNDS } from '@/core/simulator'
import type { Limits } from '@/core/simulator'
import { expectSameAsModule, expectSameAsNode, runEngine } from '@/core/tests/run'

// The last step of a run, and what it says about the stop.
const endOf = (code: string, limits?: Partial<Limits>) => {
    const steps = runEngine(code, limits)
    const last = steps[steps.length - 1]
    return { steps, last, stopped: last.stopped, line: last.stopped?.loop?.node.loc?.start.line, rounds: last.stopped?.loop?.rounds }
}
const printed = (code: string, limits?: Partial<Limits>) => endOf(code, limits).steps.flatMap(step => step.consoleAdded ?? []).map(entry => entry.values.map(value => value.type === 'primitive' ? value.value : '?').join(' '))

describe('a loop whose rounds change nothing', () => {
    it('is stopped after 100 rounds, with every step until then', () => {
        expect(MAX_SAME_ROUNDS).toBe(100)
        const { steps, last, stopped, line, rounds } = endOf('let i = 0\nwhile (i < 3) {\n  console.log(i)\n}\nconsole.log("after")\n')
        expect(stopped?.reason).toBe('same')
        expect(line).toBe(2)
        // the round that would come next was not run
        expect(rounds).toBe(101)
        expect(steps.length).toBeLessThan(1000)
        expect(last.type).toBe('script_executed')
        expect(last.index).toBe(steps.length - 1)
        expect(steps.filter(step => step.consoleAdded).length).toBe(100)
    })

    it('leaves memory in its last step as the step before left it', () => {
        const { steps, last } = endOf('let i = 0\nwhile (i < 3) {}\n', { maxSameRounds: 3 })
        const before = steps[steps.length - 2]
        expect(last.memorySnapshot).toBe(before.memorySnapshot)
        expect(last.scopeIndex).toBe(before.scopeIndex)
        expect(last.memoryChange.type).toBe('none')
        expect(last.bubbleUp).toBeUndefined()
    })

    it('is found in every kind of loop with a test', () => {
        expect(endOf('while (true) {}').stopped).toMatchObject({ reason: 'same', loop: { rounds: 101 } })
        expect(endOf('for (;;) {\n  console.log("hi")\n}').stopped?.reason).toBe('same')
        expect(endOf('let i = 0\ndo {\n  console.log(i)\n} while (i < 5)').stopped?.reason).toBe('same')
        expect(endOf('for (let i = 0; i < 3;) {\n  console.log(i)\n}').stopped?.reason).toBe('same')
    })

    it('is found when a round writes the values that were there', () => {
        expect(endOf('let i = 0\nwhile (i < 3) {\n  i = 0\n}').stopped?.reason).toBe('same')
        expect(endOf('let n = 0\nwhile (n < 10) {\n  n++\n  n--\n}').stopped?.reason).toBe('same')
        expect(endOf('let i = 0\nwhile (i < 3) {\n  if (i === 5) i++\n}').stopped?.reason).toBe('same')
    })

    it('is found where a timer should end the loop: no timer runs while the loop does', () => {
        const { stopped, line } = endOf('let done = false\nsetTimeout(() => { done = true }, 100)\nwhile (!done) {}\nconsole.log("never")\n')
        expect(stopped?.reason).toBe('same')
        expect(line).toBe(3)
    })

    it('is found inside a function, a callback, an async function and a promise job', () => {
        expect(endOf('function wait(list) {\n  let i = 0\n  while (i < list.length) {\n    console.log(list[i])\n  }\n}\nwait([1, 2])').line).toBe(3)
        expect(endOf('[1, 2].forEach(x => {\n  while (x) {}\n})').line).toBe(2)
        expect(endOf('async function run() {\n  let i = 0\n  while (i < 3) {}\n}\nrun()\nconsole.log("after")').line).toBe(3)
        expect(endOf('Promise.resolve().then(() => {\n  while (true) {}\n})').line).toBe(2)
    })

    it('names the inner loop, and the outer one when the inner one ends each time', () => {
        expect(endOf('for (let i = 0; i < 3; i++) {\n  let j = 0\n  while (j < 2) {\n    console.log(i, j)\n  }\n}').line).toBe(3)
        expect(endOf('while (true) {\n  for (let j = 0; j < 3; j++) {}\n}').line).toBe(1)
    })

    it('runs nothing more: no finally, no line after the loop', () => {
        expect(printed('try {\n  while (true) {}\n} finally {\n  console.log("finally")\n}\nconsole.log("after")')).toEqual([])
    })

    it('takes the number of rounds from the limits', () => {
        const { stopped, steps } = endOf('let i = 0\nwhile (i < 3) {\n  console.log(i)\n}', { maxSameRounds: 5 })
        expect(stopped).toMatchObject({ reason: 'same', loop: { rounds: 6 } })
        expect(steps.filter(step => step.consoleAdded).length).toBe(5)
    })
})

// few rounds, so that a loop which does end can go past them in a short test
const FEW = { maxStuckRounds: 20 }

describe('a loop whose code shows that it can never end', () => {
    it('is stopped after 1,000 rounds, though each round changes something', () => {
        expect(MAX_STUCK_ROUNDS).toBe(1000)
        const { steps, stopped, line, rounds } = endOf('let n = 3\nlet sum = 0\nwhile (n > 0) {\n  sum += n\n}\nconsole.log(sum)\n')
        expect(stopped?.reason).toBe('same')
        expect(line).toBe(3)
        expect(rounds).toBe(1001)
        expect(steps.length).toBeLessThan(10000)
    })

    it('is found for a counter that moves the wrong way, and for a line that stands after a loop without { }', () => {
        expect(endOf('for (let i = 0; i < 3; i--) {\n  console.log(i)\n}').stopped).toMatchObject({ reason: 'same', loop: { rounds: 1001 } })
        expect(endOf('let i = 0\nlet seen = 0\nwhile (i < 3)\n  seen++\n  i++\n').stopped).toMatchObject({ reason: 'same', loop: { rounds: 1001 } })
    })

    it('is found for a loop that adds an item to its array in every round', () => {
        expect(endOf('const items = [1, 2]\nfor (let i = 0; i < items.length; i++) {\n  items.push(i)\n}', FEW).stopped).toMatchObject({ reason: 'same', loop: { rounds: 21 } })
        // an item now and then, or two steps of the counter for one item: the counter can catch up
        const some = 'const items = [1, 2]\nfor (let i = 0; i < items.length; i++) {\n  if (i < 40) items.push(i)\n}\nconsole.log(items.length)'
        expect(printed(some, FEW)).toEqual(['42'])
        const two = 'const items = [1]\nlet rounds = 0\nfor (let i = 0; i < items.length; i += 2) {\n  rounds++\n  if (rounds < 30) items.push(i, i)\n}\nconsole.log(rounds)'
        expect(endOf(two, FEW).stopped).toBeUndefined()
    })

    it('takes the number of rounds from the limits', () => {
        expect(endOf('let n = 3\nlet sum = 0\nwhile (n > 0) {\n  sum += n\n}', FEW).rounds).toBe(21)
    })

    it('is not stopped when a break, a return or a call of the program can end it', () => {
        const code = (way: string) => `let on = true\nlet count = 0\nfunction run() {\n  while (on) {\n    count++\n    ${way}\n  }\n}\nconst stop = () => { on = false }\nrun()\nconsole.log(count)`
        expect(printed(code('if (count === 50) break'), FEW)).toEqual(['50'])
        expect(printed(code('if (count === 50) return'), FEW)).toEqual(['50'])
        expect(printed(code('if (count === 50) stop()'), FEW)).toEqual(['50'])
        const thrown = 'let n = 5\nlet count = 0\ntry {\n  while (n > 0) {\n    count++\n    if (count === 50) throw new Error("out")\n  }\n} catch (error) {\n  console.log(error.message, count)\n}'
        expect(printed(thrown, FEW)).toEqual(['out 50'])
    })

    it('is not stopped when a function made in the loop changes the name, or the test reads more than names', () => {
        expect(printed('let n = 50\nlet sum = 0\nwhile (n > 0) {\n  [1].forEach(() => { n-- })\n  sum++\n}\nconsole.log(sum)', FEW)).toEqual(['50'])
        expect(printed('const box = { left: 50 }\nlet sum = 0\nwhile (box.left > 0) {\n  box.left--\n  sum++\n}\nconsole.log(sum)', FEW)).toEqual(['50'])
        expect(printed('let i = 50\nlet sum = 0\nwhile (i > 0) {\n  i--\n  sum++\n}\nconsole.log(sum)', FEW)).toEqual(['50'])
    })
})

describe('a loop that only looks the same each round', () => {
    // More than 100 rounds each, and nothing a snapshot of memory shows changes in some of them.
    const ENDING = [
        'let n = 0\nfunction next() { return n++ }\nwhile (next() < 150) {}\nconsole.log(n)',
        'const queue = Array(150).fill(1)\nwhile (queue.length) queue.pop()\nconsole.log(queue.length)',
        'let s = ""\nwhile (s.length < 150) s += "a"\nconsole.log(s.length)',
        'let i = 0\ndo {} while (++i < 150)\nconsole.log(i)',
        'let n = 0\nfor (;;) { if (++n > 150) break }\nconsole.log(n)',
        'const set = new Set()\nwhile (set.size < 150) set.add(set.size)\nconsole.log(set.size)',
        'const o = { n: 0, get more() { return this.n++ < 150 } }\nwhile (o.more) {}\nconsole.log(o.n)',
        'const re = /a/g\nconst text = "a".repeat(150)\nwhile (re.test(text)) {}\nconsole.log(re.lastIndex)',
        'const d = new Date(2024, 0, 1)\nwhile (d.getFullYear() < 2025) d.setDate(d.getDate() + 1)\nconsole.log(d.getMonth())',
        'let n = 0\nconst obj = { valueOf() { return n++ } }\nwhile (obj < 150) {}\nconsole.log(n)',
        'let x = 150\nwhile (x-- > 0);\nconsole.log(x)',
        'let i = 0\nwhile (i < 150) { i++; continue }\nconsole.log(i)',
    ]
    // What moves is kept beside memory: the place of an iterator, the pause of a generator.
    const UNSEEN = [
        'const it = Array.from({ length: 150 }, (_, i) => i).values()\nwhile (true) { const [x] = it; if (x === undefined) break }\nconsole.log("done")',
        'function* gen() { for (let i = 0; i < 150; i++) yield 1 }\nconst g = gen()\nwhile (!g.next().done) {}\nconsole.log("done")',
        'function* ones() { while (true) yield 1 }\nconst list = []\nfor (const one of ones()) { list.push(one); if (list.length > 150) break }\nconsole.log(list.length)',
        'const chars = "x".repeat(150)[Symbol.iterator]()\nwhile (!chars.next().done) {}\nconsole.log("done")',
        'function* ones() { while (true) yield 1 }\nconst [a, b, c] = ones()\nconsole.log(a, b, c)',
    ]

    it.each([...ENDING, ...UNSEEN])('ends as in Node: %s', code => {
        expectSameAsNode(code)
    })

    it('ends when each round waits for a promise', () => {
        expectSameAsModule('let n = 0\nconst tick = async () => { n++ }\nwhile (n < 150) await tick()\nconsole.log(n)')
        expectSameAsModule('async function* ones() { while (true) yield 1 }\nlet n = 0\nfor await (const one of ones()) { if (++n > 150) break }\nconsole.log(n)')
    })

    it('is not stopped while a random number, the clock or the person can end it', () => {
        const limits = { maxSameRounds: 3 }
        expect(endOf('while (Math.random() > 0.05) {}\nconsole.log("out")', limits).stopped).toBeUndefined()
        expect(endOf('const end = Date.now() + 3\nwhile (Date.now() < end) {}\nconsole.log("out")', limits).stopped).toBeUndefined()
        const answers = ['no', 'no', 'no', 'no', 'no', 'no', 'yes']
        const steps = runEngine('while (prompt("Again?") !== "yes") {}', limits, { prompt: () => answers.shift() ?? null })
        expect(steps[steps.length - 1].stopped).toBeUndefined()
    })

    it('is stopped once the person is asked no more: the answer is the same from then on', () => {
        const steps = runEngine('while (prompt("Again?") !== "yes") {}', undefined, { prompt: () => 'no' })
        expect(steps[steps.length - 1].stopped?.reason).toBe('same')
    })
})

describe('a run that gets too long', () => {
    it('is stopped at the step limit, with every step until then', () => {
        expect(MAX_STEPS).toBe(1000000)
        const { steps, last, stopped, line, rounds } = endOf('for (let i = 0; i < 10; i--) {\n  console.log(i)\n}', { maxSteps: 500 })
        expect(steps.length).toBe(501)
        expect(last.type).toBe('script_executed')
        expect(stopped?.reason).toBe('steps')
        expect(line).toBe(1)
        expect(rounds).toBeGreaterThan(50)
        expect(last.memorySnapshot).toBe(steps[499].memorySnapshot)
    })

    it('does not stop a loop that ends before the limit', () => {
        const { steps, stopped } = endOf('let i = 0\nwhile (i < 3) { i++ }', { maxSteps: 200 })
        expect(stopped).toBeUndefined()
        expect(steps.length).toBeLessThan(200)
    })

    it('names no loop when calls made it long', () => {
        const { stopped, steps } = endOf('function fib(n) {\n  return n < 2 ? n : fib(n - 1) + fib(n - 2)\n}\nfib(30)', { maxSteps: 2000 })
        expect(stopped).toEqual({ reason: 'steps' })
        expect(steps.length).toBe(2001)
    })

    it('names the loop that took most of the run, not a short one inside or around it', () => {
        // the inner loop never ends, in the second round of the outer one
        expect(endOf('for (let i = 0; i < 3; i++) {\n  let j = 0\n  while (j < 2 || i > 0) {\n    j++\n  }\n}', { maxSteps: 2000 }).line).toBe(3)
        // the outer loop never ends, the inner one ends each time
        expect(endOf('let n = 0\nwhile (true) {\n  for (let j = 0; j < 3; j++) n++\n}', { maxSteps: 2000 }).line).toBe(2)
        // a function with a loop that never ends, called from a loop
        expect(endOf('function spin() {\n  let n = 0\n  while (true) n++\n}\nfor (const x of [1, 2]) {\n  spin()\n}', { maxSteps: 2000 }).line).toBe(3)
    })

    it('names the loop that asks a generator for items without end, not the loop that yields them', () => {
        const code = 'function* naturals() {\n  let n = 0\n  while (true) yield n++\n}\nfor (const n of naturals()) {\n  console.log(n)\n}'
        expect(endOf(code, { maxSteps: 2000 }).line).toBe(5)
        // a loop of a generator that never gets to its yield is the one
        expect(endOf('function* stuck() {\n  let n = 0\n  while (true) n++\n  yield n\n}\nfor (const n of stuck()) {}', { maxSteps: 2000 }).line).toBe(3)
    })

    it('names a loop that waits for a promise in each round', () => {
        const { stopped, line } = endOf('async function poll() {\n  let tries = 0\n  while (true) {\n    await null\n    tries++\n  }\n}\npoll()', { maxSteps: 2000 })
        expect(stopped?.reason).toBe('steps')
        expect(line).toBe(3)
    })

    it('runs nothing more: no catch, no finally', () => {
        const code = 'let rounds = 0\ntry {\n  while (true) { rounds++ }\n} catch (e) {\n  console.log("catch")\n} finally {\n  console.log("finally")\n}'
        expect(printed(code, { maxSteps: 500 })).toEqual([])
        expect(endOf(code, { maxSteps: 500 }).steps.length).toBe(501)
    })
})

describe('a run whose steps keep too much', () => {
    // Every push keeps the whole list again.
    const FILL = 'const list = []\nfor (let i = 0; i < 300; i++) {\n  list.push(i)\n}\nconsole.log("done")'

    it('is stopped when the memory of its steps is full, with every step until then', () => {
        const { steps, last, stopped, line, rounds } = endOf(FILL, { memoryBudget: 20000 })
        expect(last.type).toBe('script_executed')
        expect(stopped?.reason).toBe('memory')
        expect(line).toBe(2)
        expect(rounds).toBeGreaterThan(100)
        expect(last.memorySnapshot).toBe(steps[steps.length - 2].memorySnapshot)
        expect(printed(FILL, { memoryBudget: 20000 })).toEqual([])
    })

    it('makes no step of a catch or a finally on the way out', () => {
        const { steps, stopped } = endOf(`try {\n${FILL}\n} catch (error) {\n  console.log("caught")\n} finally {\n  console.log("finally")\n}`, { memoryBudget: 20000 })
        expect(stopped?.reason).toBe('memory')
        expect(steps.flatMap(step => step.consoleAdded ?? [])).toEqual([])
    })

    it('runs to its end when there is room', () => {
        expect(endOf(FILL).stopped).toBeUndefined()
        expectSameAsNode(FILL)
    })

    it('weighs a text by its length: every change keeps a new text', () => {
        const code = 'let text = ""\nfor (let i = 0; i < 2000; i++) {\n  text += "0123456789abcdef"\n}'
        // 2,000 texts of 16,000 letters on average weigh 2,000,000 values. The steps alone weigh far less.
        const { stopped, line } = endOf(code, { memoryBudget: 500000 })
        expect(stopped?.reason).toBe('memory')
        expect(line).toBe(2)
        expect(endOf('let n = 0\nfor (let i = 0; i < 2000; i++) {\n  n += 16\n}', { memoryBudget: 500000 }).stopped).toBeUndefined()
    })
})
