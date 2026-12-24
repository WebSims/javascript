import { describe, expect, it } from 'vitest'
import { StepView, createStepViews } from '@/core/stepViews'
import { getCallAt, getNextStatement, getStepOut, getStepOver } from '@/core/runTree'
import { runEngine } from '@/core/tests/run'

const FIBONACCI = `function fib(n) {
  if (n <= 1) {
    return n
  }
  return fib(n - 1) + fib(n - 2)
}

let result = fib(4)
`

const steps = runEngine(FIBONACCI)
const run = createStepViews(steps, FIBONACCI)
const views = steps.map((_, index) => run.at(index) as StepView)
const { tree } = run
const titlesOf = (ids: number[]) => ids.map(id => tree.calls.get(id)?.title)
const callOf = (title: string) => [...tree.calls.values()].find(call => call.title === title)
// every call made up to a step, oldest first
const callsAt = (view: StepView) => [...tree.calls.keys()].flatMap(id => getCallAt(run, view, id) ?? [])

describe('the tree of calls of a run', () => {
    it('holds the main program and every call that was made', () => {
        expect(tree.calls.size).toBe(10)
        expect(tree.rootId).not.toBeNull()
        expect(tree.calls.get(tree.rootId as number)?.title).toBe('Main program')
    })

    it('puts every call under the call that made it, in the order they were made', () => {
        expect(titlesOf(tree.calls.get(tree.rootId as number)?.children ?? [])).toEqual(['fib(4)'])
        expect(titlesOf(callOf('fib(4)')?.children ?? [])).toEqual(['fib(3)', 'fib(2)'])
        expect(titlesOf(callOf('fib(3)')?.children ?? [])).toEqual(['fib(2)', 'fib(1)'])
        expect(callOf('fib(1)')?.children).toEqual([])
    })

    it('knows where each call is written in the code of its caller', () => {
        const site = callOf('fib(3)')?.site
        expect(site && FIBONACCI.slice(site[0], site[1])).toBe('fib(n - 1)')
        // fib(2) is called twice: first by fib(3), then by fib(4).
        const sites = [...tree.calls.values()].filter(call => call.title === 'fib(2)').map(call => call.site && FIBONACCI.slice(call.site[0], call.site[1]))
        expect(sites).toEqual(['fib(n - 1)', 'fib(n - 2)'])
    })

    it('knows when each call runs and how it ended', () => {
        const fib1 = callOf('fib(1)')
        expect(fib1 && views[fib1.firstStep].sentence).toBe('A new card opens for fib(1). fib(2) waits for its answer.')
        expect(fib1 && views[fib1.lastStep + 1].sentence).toBe('The fib(1) card is finished. Its answer, 1, goes back to fib(2).')
        expect(fib1 && run.lastOf(fib1.id)?.result).toMatchObject({ text: '1', type: 'number' })
        expect(fib1?.cellCount).toBe(1)
        expect(fib1?.result).toMatchObject({ text: '1', type: 'number' })
    })
})

describe('the calls on the canvas at one step', () => {
    it('shows only the calls made so far', () => {
        const view = views.find(item => item.sentence === 'fib(2) gets its own memory: n = 2. fib(3) keeps its own n.')
        expect(view && callsAt(view).map(layer => layer.title)).toEqual(['Main program', 'fib(4)', 'fib(3)', 'fib(2)'])
    })

    it('keeps a finished call, as it ended and with nothing in focus', () => {
        const view = views.find(item => item.sentence === 'Back in fib(2): fib(1) is replaced by its answer, 1.')
        const fib1 = view && callsAt(view).find(layer => layer.title === 'fib(1)')
        expect(fib1).toMatchObject({ status: 'done', focus: null, result: { text: '1' } })
        expect(fib1?.memory.every(cell => !cell.changed && !cell.read)).toBe(true)
    })

    it('shows a call that is just closing as it gives its answer back', () => {
        const view = views.find(item => item.sentence === 'The fib(1) card is finished. Its answer, 1, goes back to fib(2).')
        const fib1 = view && callsAt(view).find(layer => layer.title === 'fib(1)')
        expect(fib1?.status).toBe('returning')
    })

    it('shows the whole run at the last step', () => {
        const calls = callsAt(views[views.length - 1])
        expect(calls).toHaveLength(10)
        expect(calls.filter(layer => layer.status === 'done')).toHaveLength(10)
    })
})

describe('skipping calls in the player', () => {
    const last = steps.length - 1
    const depthAt = (index: number) => views[index].layers.length

    it('plays a call that the next step makes as one step', () => {
        const fib3 = callOf('fib(3)')
        const over = getStepOver(run, (fib3?.firstStep ?? 0) - 1)
        expect(views[over - 1].sentence).toBe('fib(3) is done. It gives back 2.')
        expect(views[over].sentence).toBe('The fib(3) card is finished. Its answer, 2, goes back to fib(4).')
    })

    it('is the next step when the next step makes no call', () => {
        steps.forEach((_, index) => {
            if (index < last && depthAt(index + 1) <= depthAt(index)) expect(getStepOver(run, index)).toBe(index + 1)
        })
    })

    it('always moves on and never ends inside a deeper call', () => {
        steps.slice(0, last).forEach((_, index) => {
            const over = getStepOver(run, index)
            expect(over).toBeGreaterThan(index)
            expect(depthAt(over)).toBeLessThanOrEqual(depthAt(index))
        })
    })

    it('finishes the call that runs, from any of its steps', () => {
        for (const call of tree.calls.values()) {
            if (call.id === tree.rootId) continue
            const answer = call.lastStep + 1
            expect(views[answer].leaving?.id).toBe(call.id)
            for (let index = call.firstStep; index <= call.lastStep; index++) {
                if (depthAt(index) === call.depth + 1) expect(getStepOut(run, index)).toBe(answer)
            }
        }
    })

    it('runs the main program to its last step', () => {
        expect(getStepOut(run, 0)).toBe(last)
        expect(getStepOut(run, last - 1)).toBe(last)
        expect(getStepOut(run, last)).toBe(last)
        expect(getStepOver(run, last)).toBe(last)
    })

    it('finishes a call that an error ends', () => {
        const code = 'function a() {\n  throw new Error("x")\n}\nfunction b() {\n  a()\n}\nb()\n'
        const failed = createStepViews(runEngine(code), code)
        const a = [...failed.tree.calls.values()].find(call => call.title === 'a()')
        const b = [...failed.tree.calls.values()].find(call => call.title === 'b()')
        expect(failed.at(getStepOut(failed, a?.firstStep ?? 0))?.sentence).toBe('The error ends a() and goes back to b().')
        expect(getStepOver(failed, (b?.firstStep ?? 0) - 1)).toBe((b?.lastStep ?? 0) + 1)
    })
})

describe('going a statement at a time in the player', () => {
    const last = steps.length - 1
    const depthAt = (index: number) => views[index].layers.length
    const startsStatement = (index: number) => steps[index].type === 'executing'

    it('steps in to the next statement that starts, inside a call too', () => {
        steps.forEach((_, index) => {
            const next = getNextStatement(run, steps, index)
            expect(next).toBeGreaterThanOrEqual(Math.min(index + 1, last))
            if (next < last) expect(startsStatement(next)).toBe(true)
            for (let between = index + 1; between < next; between++) expect(startsStatement(between)).toBe(false)
        })
    })

    it('goes into the call that the code makes', () => {
        const fib4 = callOf('fib(4)')
        const call = steps.findIndex((_, index) => index > 0 && startsStatement(index) && depthAt(index) === 2)
        const before = steps.map((_, index) => index).filter(index => index < call && startsStatement(index)).pop() ?? 0
        expect(fib4).toBeDefined()
        expect(getNextStatement(run, steps, before)).toBe(call)
    })

    it('steps over a call: the next statement is one of this call or of its caller', () => {
        steps.forEach((_, index) => {
            const next = getNextStatement(run, steps, index, true)
            expect(next).toBeGreaterThan(Math.min(index, last - 1))
            if (next < last) {
                expect(startsStatement(next)).toBe(true)
                expect(depthAt(next)).toBeLessThanOrEqual(depthAt(index))
            }
        })
    })

    it('stays on the last step at the end', () => {
        expect(getNextStatement(run, steps, last)).toBe(last)
        expect(getNextStatement(run, steps, last, true)).toBe(last)
    })
})
