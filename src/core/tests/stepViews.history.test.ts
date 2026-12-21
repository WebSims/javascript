import { describe, expect, it } from 'vitest'
import { createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const viewsOf = (code: string) => createStepViews(runEngine(code), code)
const textsOf = (changes: { value: { text: string } }[]) => changes.map(change => change.value.text)

describe('every value a variable has held', () => {
    const code = 'let count = 0\nfor (let i = 1; i <= 3; i++) {\n  count = count + i\n}\ncount = count * 2\n'

    it('lists them oldest first, with the line that set each one', () => {
        const views = viewsOf(code)
        const { changes, earlier } = views.historyOf(0, 'count', views.length - 1)
        expect(textsOf(changes)).toEqual(['0', '1', '3', '6', '12'])
        expect(changes.map(change => change.line)).toEqual([1, 3, 3, 3, 5])
        expect(earlier).toBe(0)
    })

    it('stops at the step it is asked for', () => {
        const views = viewsOf(code)
        const second = views.historyOf(0, 'count', views.length - 1).changes[1].index
        expect(textsOf(views.historyOf(0, 'count', second).changes)).toEqual(['0', '1'])
        expect(textsOf(views.historyOf(0, 'count', second - 1).changes)).toEqual(['0'])
        expect(views.historyOf(0, 'count', 1).changes).toEqual([])
    })

    it('points at the step that put the value there', () => {
        const views = viewsOf(code)
        for (const change of views.historyOf(0, 'count', views.length - 1).changes) {
            const cell = views.at(change.index)?.layers[0].memory.find(item => item.name === 'count')
            expect(cell).toMatchObject({ changed: true, value: change.value.text })
        }
    })

    it('follows the variable of a loop through its rounds', () => {
        const views = viewsOf(code)
        const last = views.length - 1
        // the loop is over at the end, so ask where the loop still runs
        const inLoop = views.historyOf(0, 'count', last).changes[3].index
        expect(textsOf(views.historyOf(0, 'i', inLoop).changes)).toEqual(['1', '2', '3'])
    })

    it('gives only the newest ones when there are many, and counts the rest', () => {
        const views = viewsOf('let n = 0\nfor (let i = 0; i < 12; i++) {\n  n = n + 1\n}\n')
        const { changes, earlier } = views.historyOf(0, 'n', views.length - 1)
        expect(textsOf(changes)).toEqual(['5', '6', '7', '8', '9', '10', '11', '12'])
        expect(earlier).toBe(5)
    })

    it('keeps the calls of one function apart', () => {
        const views = viewsOf('function half(n) {\n  n = n / 2\n  return n\n}\nhalf(8)\nhalf(6)\n')
        const [first, second] = [...views.tree.calls.values()].filter(call => call.depth === 1)
        expect(textsOf(views.historyOf(first.id, 'n', views.length - 1).changes)).toEqual(['8', '4'])
        expect(textsOf(views.historyOf(second.id, 'n', views.length - 1).changes)).toEqual(['6', '3'])
    })

    it('goes on for memory that a function keeps alive after its call', () => {
        const views = viewsOf('function makeCounter() {\n  let count = 0\n  return () => {\n    count = count + 1\n    return count\n  }\n}\nconst next = makeCounter()\nnext()\nnext()\n')
        const maker = [...views.tree.calls.values()].find(call => call.title.startsWith('makeCounter'))
        expect(maker && textsOf(views.historyOf(maker.id, 'count', views.length - 1).changes)).toEqual(['0', '1', '2'])
    })

    it('is empty for a name the call does not have', () => {
        const views = viewsOf(code)
        expect(views.historyOf(0, 'nothing', views.length - 1)).toEqual({ changes: [], earlier: 0 })
        expect(views.historyOf(99, 'count', views.length - 1)).toEqual({ changes: [], earlier: 0 })
    })
})
