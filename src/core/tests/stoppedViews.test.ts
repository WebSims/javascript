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
        expect(last?.sentence).toBe("Nothing inside the loop changes i, so the loop's test stays true forever. The simulator stops here.")
        expect(endOf('let done = false\nwhile (!done) {}\n').last?.sentence).toBe("Nothing inside the loop changes done, so the loop's test stays true forever. The simulator stops here.")
        // a test that reads more than names can change in ways the code of the loop does not show
        expect(endOf('const list = [1]\nwhile (list.length < 3) {}\n').last?.sentence).toBe("Nothing changes, so the loop's test stays true forever. The simulator stops here.")
    })

    it('says which name the loop never changes, also when other things change', () => {
        const { last, marked } = endOf('let n = 3\nlet sum = 0\nwhile (n > 0) {\n  sum += n\n}\n', { maxSteps: 500 })
        expect(last?.sentence).toBe("Nothing inside the loop changes n, so the loop's test stays true forever. The simulator stops here.")
        expect(marked).toBe('n > 0')
        expect(endOf('let a = 0\nlet b = 5\nlet c = 0\nwhile (a < b) {\n  c++\n}\n', { maxSteps: 500 }).last?.sentence)
            .toBe("Nothing inside the loop changes a or b, so the loop's test stays true forever. The simulator stops here.")
    })

    it('says that the counter goes the wrong way', () => {
        expect(endOf('for (let i = 0; i < 10; i--) {\n  console.log(i)\n}\n', { maxSteps: 500 }).last?.sentence)
            .toBe("i gets smaller in every round, so the loop's test stays true forever. The simulator stops here.")
        expect(endOf('let n = 5\nwhile (0 < n) {\n  n += 2\n}\n', { maxSteps: 500 }).last?.sentence)
            .toBe("n gets bigger in every round, so the loop's test stays true forever. The simulator stops here.")
    })

    it('says that the array grows as fast as the counter', () => {
        expect(endOf('const items = [1, 2]\nfor (let i = 0; i < items.length; i++) {\n  items.push(i)\n}\n', { maxSteps: 500 }).last?.sentence)
            .toBe('The loop adds items to items, so i never reaches items.length. The simulator stops here.')
    })

    it('says that the line under a loop without { } is not in the loop', () => {
        expect(endOf('let count = 0\nwhile (count < 3)\n  console.log(count)\n  count++\n').last?.sentence)
            .toBe('The line that changes count is not inside the loop: without { }, a loop repeats only the line right after it. The simulator stops here.')
    })

    it('keeps to the number of steps where the code does not show why', () => {
        // a call can change any name, a second write can turn the counter back
        expect(endOf('let n = 3\nconst step = () => { n++ }\nwhile (n > 0) {\n  step()\n}\n', { maxSteps: 500 }).last?.sentence).toBe('Stopped after 500 steps. Does the loop on line 3 ever end?')
        expect(endOf('for (let i = 0; i < 3; i++) {\n  i = 0\n}\n', { maxSteps: 500 }).last?.sentence).toBe('Stopped after 500 steps. Does the loop on line 1 ever end?')
        expect(endOf('for (let i = 0; i < 3; i++) {\n  let i = 5\n  i--\n}\nlet k = 0\nwhile (k < 3) {\n  k--\n  k += 2\n  k--\n}\n', { maxSteps: 500 }).last?.sentence).toBe('Stopped after 500 steps. Does the loop on line 6 ever end?')
    })

    it('does not call a test true that is no question', () => {
        expect(endOf('const user = { name: "Ana" }\nwhile (user.name) {}\n').last?.sentence)
            .toBe("Nothing changes, so the loop's test keeps the loop going. The simulator stops here.")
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
        const { last, top, marked } = endOf('for (let i = 0; i < 10; i = i - 1) {\n  console.log(i)\n}\n', { maxSteps: 2000 })
        expect(last?.sentence).toBe('Stopped after 2,000 steps. Does the loop on line 1 ever end?')
        expect(top?.loops).toEqual([{ at: 0, round: 200 }])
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

    it('prints the first 100 items of an array, and how many more there are', () => {
        const code = 'const list = Array.from({ length: 250 }, (_, i) => i)\nconsole.log(list)\n'
        const steps = runEngine(code)
        const view = createStepViews(steps, code).at(steps.length - 1)
        expect(view?.output[0]).toBe(`[${Array.from({ length: 100 }, (_, i) => i).join(', ')}, … 150 more]`)
        const whole = 'const list = Array.from({ length: 100 }, (_, i) => i)\nconsole.log(list)\n'
        expect(createStepViews(runEngine(whole), whole).at(runEngine(whole).length - 1)?.output[0]).not.toContain('more]')
    })

    it('says the first 10 items of a long array in a sentence, and a shorter one whole', () => {
        const sentences = sentencesOf('const list = Array.from({ length: 50 }, (_, i) => i * 2)\nconst months = Array.from({ length: 12 }, (_, i) => i + 1)\nconst count = list.length\n')
        expect(sentences).toContain('list now holds a link to [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, … 40 more].')
        expect(sentences).toContain('list is a link to [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, … 40 more].')
        expect(sentences).toContain('months now holds a link to [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].')
    })

    it('says the first 10 properties of a big object', () => {
        const sentences = sentencesOf('const big = Object.fromEntries(Array.from({ length: 20 }, (_, i) => ["k" + i, i]))\n')
        expect(sentences).toContain('big now holds a link to { k0: 0, k1: 1, k2: 2, k3: 3, k4: 4, k5: 5, k6: 6, k7: 7, k8: 8, k9: 9, … 10 more }.')
    })

    it('says the first 100 letters of a long text in a sentence, and a shorter one whole', () => {
        const sentences = sentencesOf('const long = "ab".repeat(1500)\nconst line = "ab".repeat(60)\n')
        expect(sentences).toContain(`long now holds "${'ab'.repeat(50)}"… 2,900 more letters.`)
        expect(sentences).toContain(`line now holds "${'ab'.repeat(60)}".`)
    })

    it('says a text that grows long by its length, not three times over', () => {
        const sentences = sentencesOf('let out = ""\nfor (let row = 1; row <= 3; row++) {\n  out += "*".repeat(row * 14) + "!"\n}\n')
        expect(sentences).toContain('+= changes out using the right side. "" + "**************!" is "**************!", so out now holds "**************!".')
        expect(sentences).toContain('This line adds the right side to the end of out. out now has 87 letters.')
        const joined = sentencesOf('const line = "The quick brown fox jumps over the lazy dog and keeps running"\nconst both = line + " " + line\nconst short = "a" + "b"\n')
        expect(joined).toContain('line + " " joins the two: a text of 62 letters.')
        expect(joined).toContain('line + " " + line joins the two: a text of 123 letters.')
        expect(joined).toContain('"a" + "b" is "ab".')
    })

    it('does not read out a line of code, long or short', () => {
        const sentences = sentencesOf('console.log((0.1).toFixed(20).length, (1.005).toFixed(2), (25).toString().padStart(5, "0"), Number("1,000"), Number(""), Number(" "))\nconsole.log("a line of code that is long but not too long to say", 1 + 1)\n')
        expect(sentences.filter(sentence => sentence === 'Next: print a line on the screen. What it shows is worked out first.')).toHaveLength(2)
        expect(sentences.some(sentence => sentence.includes('console.log('))).toBe(false)
    })

    it('prints a long text whole, and says how it starts', () => {
        const code = 'console.log("ab".repeat(1500))\n'
        const steps = runEngine(code)
        expect(createStepViews(steps, code).at(steps.length - 1)?.output[0]).toBe('ab'.repeat(1500))
        expect(sentencesOf(code)).toContain(`Print ${'ab'.repeat(30)}… on the screen, 3,000 letters in all.`)
        expect(sentencesOf('console.log("ab".repeat(60))\n')).toContain(`Print ${'ab'.repeat(60)} on the screen.`)
    })
})
