import { describe, expect, it } from 'vitest'
import { StepView, buildStepViews, createStepViews } from '@/core/stepViews'
import { MAX_ROWS, pickRows } from '@/core/stepViews/memory'
import { runEngine } from '@/core/tests/run'

// A long array or object does not draw a row for each item: the card would push everything
// else off the stage. It draws both ends, the rows the step works with, and counts the rest.

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)

const findView = (views: StepView[], start: string) => {
    const view = views.find(item => item.sentence.startsWith(start))
    if (!view) throw new Error(`No step starts with: ${start}`)
    return view
}

// The rows of the first object, as short texts: its key, or "+14" for a row that counts 14.
const rowsOf = (view: StepView) => view.objects[0].entries.map(entry => entry.more !== undefined ? `+${entry.more}` : entry.key)

describe('the rows of a long object that are drawn', () => {
    it('are all of them up to the limit', () => {
        expect(pickRows(0)).toEqual([])
        expect(pickRows(MAX_ROWS)).toHaveLength(MAX_ROWS)
        expect(pickRows(MAX_ROWS, [9])).toEqual(pickRows(MAX_ROWS))
    })

    it('are both ends past the limit, with a count between', () => {
        expect(pickRows(40)).toEqual([0, 1, 2, 3, 4, 5, { from: 6, more: 28 }, 34, 35, 36, 37, 38, 39])
    })

    it('include the rows the step works with', () => {
        expect(pickRows(40, [20])).toEqual([0, 1, 2, 3, 4, 5, { from: 6, more: 14 }, 20, { from: 21, more: 13 }, 34, 35, 36, 37, 38, 39])
        expect(pickRows(40, [2, 39, 20, 20])).toEqual(pickRows(40, [20]))
    })

    it('draw a single row that would be left out, in place of a count of one', () => {
        expect(pickRows(40, [7, 32])).toEqual([0, 1, 2, 3, 4, 5, 6, 7, { from: 8, more: 24 }, 32, 33, 34, 35, 36, 37, 38, 39])
    })

    it('never grow past a fixed number of rows', () => {
        const rows = pickRows(1000, Array.from({ length: 50 }, (_, place) => 10 + place * 7))
        expect(rows.length).toBeLessThanOrEqual(21)
    })
})

describe('a long array on the stage', () => {
    const code = 'const list = []\nfor (let i = 0; i < 30; i++) {\n  list.push(i)\n}\nlist[12] = 99\nfor (const n of list) {\n  if (n === 15) break\n}\nconst big = list.filter(n => n === 20)\n'
    const views = viewsOf(code)

    it('shows all its rows while it is short', () => {
        expect(rowsOf(findView(views, 'list.push(19)'))).toHaveLength(20)
    })

    it('counts the rows in the middle once it is long, and still shows the new one', () => {
        const view = findView(views, 'list.push(25)')
        expect(rowsOf(view)).toEqual(['0', '1', '2', '3', '4', '5', '+14', '20', '21', '22', '23', '24', '25'])
        expect(view.objects[0].entries[12].changed).toBe(true)
    })

    it('shows the row a step changes', () => {
        const view = findView(views, 'list[12] now holds 99')
        expect(rowsOf(view)).toEqual(['0', '1', '2', '3', '4', '5', '+6', '12', '+11', '24', '25', '26', '27', '28', '29'])
        expect(view.flights[0].to).toMatchObject({ place: 'object', key: '12' })
    })

    it('shows the item a loop or a built-in is at', () => {
        expect(rowsOf(findView(views, 'n now holds 15'))).toContain('15')
        const call = findView(views, 'function(20) gets its own memory')
        expect(call.objects[0].entries.find(entry => entry.isCurrent)?.key).toBe('20')
        expect(call.flights[0].from).toMatchObject({ place: 'object', key: '20' })
    })

    it('keeps room for no more rows than it can draw', () => {
        const loads = createStepViews(runEngine(code), code).shelfLoads
        expect(Math.max(...loads.map(load => load.rows))).toBeLessThanOrEqual(21 + 1)
    })
})

describe('a long object and a long map', () => {
    it('count their rows the same way', () => {
        const object = viewsOf('const ages = {}\nfor (let i = 0; i < 25; i++) {\n  ages["k" + i] = i\n}\n')
        expect(rowsOf(findView(object, 'Done'))).toEqual(['k0', 'k1', 'k2', 'k3', 'k4', 'k5', '+13', 'k19', 'k20', 'k21', 'k22', 'k23', 'k24'])
        const map = viewsOf('const ages = new Map()\nfor (let i = 0; i < 25; i++) {\n  ages.set(i, i)\n}\n')
        expect(rowsOf(findView(map, 'Done'))).toHaveLength(13)
    })
})
