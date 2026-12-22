import { describe, expect, it } from 'vitest'
import type { Limits } from '@/core/simulator'
import { createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// The view of the last step of a run, and of the step before it.
const endOf = (code: string, limits?: Partial<Limits>) => {
    const steps = runEngine(code, limits)
    const views = createStepViews(steps, code)
    const last = views.at(steps.length - 1)
    const top = last?.layers[last.layers.length - 1]
    return { last, before: views.at(steps.length - 2), top, marked: top?.focus ? code.slice(top.focus[0], top.focus[1]) : null }
}

describe('the last step of a run the simulator stops', () => {
    it('says that nothing changed, with the test that stays true', () => {
        const { last } = endOf('let i = 0\nwhile (i < 3) {\n  console.log(i)\n}\n')
        expect(last?.sentence).toBe('Nothing changes, so i < 3 stays true forever. The simulator stops here.')
        expect(endOf('let done = false\nwhile (!done) {}\n').last?.sentence).toBe('Nothing changes, so !done stays true forever. The simulator stops here.')
    })

    it('does not call a test true that is no question', () => {
        expect(endOf('const user = { name: "Ana" }\nwhile (user.name) {}\n').last?.sentence)
            .toBe('Nothing changes, so user.name keeps the loop going. The simulator stops here.')
    })

    it('says that no break was reached for a loop without a test', () => {
        const sentence = 'Nothing changes and no break ends the loop. The simulator stops here.'
        expect(endOf('while (true) {}').last?.sentence).toBe(sentence)
        expect(endOf('for (;;) {\n  console.log("hi")\n}').last?.sentence).toBe(sentence)
    })

    it('marks the test of the loop, and leaves the cards and memory as they were', () => {
        const { last, before, top, marked } = endOf('function wait(list) {\n  let i = 0\n  while (i < list.length) {\n    console.log(list[i])\n  }\n}\nwait([1, 2])\n')
        expect(marked).toBe('i < list.length')
        expect(last?.layers.map(layer => layer.status)).toEqual(before?.layers.map(layer => layer.status))
        expect(top?.status).toBe('running')
        expect(top?.memory).toEqual(before?.layers[before.layers.length - 1].memory)
        expect(top?.loops).toEqual([{ at: expect.any(Number), round: 100 }])
        expect(last?.output).toEqual(before?.output)
    })

    it('says after how many steps a long run was stopped, and which loop was running', () => {
        const { last, top, marked } = endOf('for (let i = 0; i < 10; i--) {\n  console.log(i)\n}\n', { maxSteps: 2000 })
        expect(last?.sentence).toBe('Stopped after 2,000 steps. Does the loop on line 1 ever end?')
        expect(top?.loops).toEqual([{ at: 0, round: 249 }])
        expect(marked).toBe('i < 10')
    })

    it('marks nothing new when the loop runs under the card on top', () => {
        const code = 'function* naturals() {\n  let n = 0\n  while (true) yield n++\n}\nfor (const n of naturals()) {\n  console.log(n)\n}\n'
        const { last, before, top } = endOf(code, { maxSteps: 2000 })
        expect(last?.sentence).toBe('Stopped after 2,000 steps. Does the loop on line 5 ever end?')
        expect(top?.focus).toEqual(before?.layers[before.layers.length - 1].focus)
    })

    it('names no loop when calls made the run long', () => {
        const { last } = endOf('function fib(n) {\n  return n < 2 ? n : fib(n - 1) + fib(n - 2)\n}\nfib(30)\n', { maxSteps: 2000 })
        expect(last?.sentence).toBe('Stopped after 2,000 steps. Try it with a smaller number.')
        expect(last?.layers.length).toBeGreaterThan(1)
    })

    it('has a view for every step of a stopped run', () => {
        const code = 'async function poll() {\n  while (true) {\n    await null\n  }\n}\npoll()\n'
        const steps = runEngine(code, { maxSteps: 600 })
        const views = createStepViews(steps, code)
        for (let index = 0; index < steps.length; index++) expect(views.at(index)?.sentence).toBeTruthy()
    })
})

describe('the last step of a run whose steps keep too much', () => {
    it('names the array that grew, and how many items it has', () => {
        const { last, before } = endOf('const list = []\nfor (let i = 0; i < 2000; i++) {\n  list.push(i)\n}\n', { memoryBudget: 400000 })
        expect(last?.sentence).toMatch(/^Stopped: list has [\d,]+ items, and every change keeps a copy of it\. Try it with fewer items\.$/)
        expect(last?.layers.map(layer => layer.status)).toEqual(before?.layers.map(layer => layer.status))
    })

    it('names the text that grew', () => {
        const { last } = endOf('let text = ""\nfor (let i = 0; i < 2000; i++) {\n  text += "0123456789abcdef"\n}\n', { memoryBudget: 500000 })
        expect(last?.sentence).toMatch(/^Stopped: text has [\d,]+ letters, and every change keeps a copy of it\. Try it with fewer rounds\.$/)
    })

    it('counts the objects when no array is long', () => {
        const code = 'const first = { next: null }\nlet last = first\nfor (let i = 0; i < 2000; i++) {\n  last.next = { next: null }\n  last = last.next\n}\n'
        expect(endOf(code, { memoryBudget: 300000 }).last?.sentence).toMatch(/^Stopped: the program has [\d,]+ objects, and every step keeps track of them all\. Try it with fewer\.$/)
    })

    it('says it in general when nothing stands out', () => {
        const code = 'const a = [1, 2, 3]\nfor (let i = 0; i < 5000; i++) {\n  a[0] = i\n}\n'
        expect(endOf(code, { memoryBudget: 20000 }).last?.sentence).toBe('Stopped: this code changes more data, step by step, than the simulator can keep. Try it with fewer items or fewer rounds.')
    })
})

describe('a value too long to write out', () => {
    const sentencesOf = (code: string) => {
        const steps = runEngine(code)
        const views = createStepViews(steps, code)
        return steps.map((_, index) => views.at(index)?.sentence ?? '')
    }

    it('shows the first 100 items of an array, and how many more there are', () => {
        const code = 'const list = Array.from({ length: 250 }, (_, i) => i)\nconsole.log(list)\n'
        const steps = runEngine(code)
        const view = createStepViews(steps, code).at(steps.length - 1)
        expect(view?.output[0]).toBe(`[${Array.from({ length: 100 }, (_, i) => i).join(', ')}, … 150 more]`)
        expect(sentencesOf('const list = Array.from({ length: 100 }, (_, i) => i)\nconsole.log(list)\n').join(' ')).not.toContain('more]')
    })

    it('shows the first 1,000 letters of a text in a sentence', () => {
        const sentences = sentencesOf('const long = "ab".repeat(1500)\n')
        expect(sentences).toContain(`long now holds "${'ab'.repeat(500)}"… 2,000 more letters.`)
    })

    it('prints a long text whole', () => {
        const code = 'console.log("ab".repeat(1500))\n'
        const steps = runEngine(code)
        expect(createStepViews(steps, code).at(steps.length - 1)?.output[0]).toBe('ab'.repeat(1500))
    })
})
