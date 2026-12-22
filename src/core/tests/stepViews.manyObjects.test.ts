import { describe, expect, it } from 'vitest'
import { StepView, buildStepViews, createStepViews } from '@/core/stepViews'
import { MAX_SHELF_ROWS, OBJECT_HEAD, pickObjects } from '@/core/stepViews/memory'
import { runEngine } from '@/core/tests/run'

// A run with many objects does not draw a card for each: the column would shrink the code to
// a dot. It draws the objects the step needs, the newest and the oldest, and counts the rest.

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)

const findView = (views: StepView[], start: string) => {
    const view = views.find(item => item.sentence.startsWith(start))
    if (!view) throw new Error(`No step starts with: ${start}`)
    return view
}

// The cards of a step, as short texts: "array", the id of a user, or "+14" for a card that counts 14.
const cardsOf = (view: StepView) => view.objects.map(object => object.more !== undefined
    ? `+${object.more}`
    : object.type === 'array' ? 'array' : object.entries.find(entry => entry.key === 'id')?.text ?? '?')

// How tall the column of a step is, in rows.
const countRows = (view: StepView) => view.objects.filter(object => object.more === undefined).reduce((sum, object) => sum + Math.max(1, object.entries.length) + OBJECT_HEAD, 0)

const USERS = (count: number) => `const users = []\nfor (let i = 0; i < ${count}; i++) {\n  users.push({ id: i, name: "user" + i })\n}\nconst last = users[${count - 1}]\nlast.name = "Zed"\n`

describe('the objects of a column that are drawn', () => {
    // ten objects with two rows each
    const small = Array.from({ length: 10 }, () => 2 + OBJECT_HEAD)

    it('are all of them while the column is not too tall', () => {
        expect(pickObjects([])).toEqual([])
        expect(pickObjects([10, 10, 10])).toEqual([0, 1, 2])
        expect(pickObjects([10, 10, 10], [1])).toEqual([0, 1, 2])
    })

    it('are the newest and the oldest, with a card that counts the others', () => {
        expect(pickObjects(small)).toEqual([0, 1, 2, { from: 3, more: 4 }, 7, 8, 9])
    })

    it('are the newest first when there is little room', () => {
        expect(pickObjects([20, ...small])).toEqual([{ from: 0, more: 8 }, 8, 9, 10])
        expect(pickObjects([20, ...small], [0])).toEqual([0, { from: 1, more: 8 }, 9, 10])
    })

    it('are the ones the step needs, the most important first', () => {
        expect(pickObjects(small, [5])).toEqual([0, 1, 2, { from: 3, more: 2 }, 5, 6, 7, 8, 9])
        const picks = pickObjects(small, [5, 4, 3])
        expect(picks).toContain(5)
        expect(picks).toContain(4)
        expect(picks).toContain(3)
    })

    it('are the two most important ones also when they are too tall together', () => {
        const picks = pickObjects([23, 23, 23, 23], [1, 2])
        expect(picks).toEqual([{ from: 0, more: 1 }, 1, 2, { from: 3, more: 1 }])
    })

    it('are no more needed ones than there is room for', () => {
        const picks = pickObjects([23, 4, 4, 4, 4, 4, 4], [0, 1, 2, 3, 4, 5])
        expect(picks.filter(pick => typeof pick === 'number')).toEqual([0, 1])
    })

    it('have one small object in place of a card that counts one', () => {
        expect(pickObjects([4, 4, 4, 4, 4, 4, 4, 4], [4])).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
        expect(pickObjects([4, 4, 4, 23, 4, 4, 4, 4, 4], [4])).toEqual([0, 1, 2, { from: 3, more: 1 }, 4, 5, 6, 7, 8])
    })

    it('never take more room than the limit, but for the ones that are always drawn', () => {
        for (let count = 8; count < 60; count += 7) {
            const costs = Array.from({ length: count }, (_, place) => 3 + place % 5)
            const picks = pickObjects(costs, [count - 4, 3, Math.floor(count / 2)])
            const spent = picks.reduce<number>((sum, pick) => typeof pick === 'number' ? sum + costs[pick] : sum, 0)
            expect(spent).toBeLessThanOrEqual(MAX_SHELF_ROWS + 2 * OBJECT_HEAD)
            const counted = picks.reduce<number>((sum, pick) => typeof pick === 'number' ? sum + 1 : sum + pick.more, 0)
            expect(counted).toBe(count)
        }
    })
})

describe('a loop that makes 40 objects', () => {
    const views = viewsOf(USERS(40))

    it('draws every object while they are few', () => {
        expect(cardsOf(findView(views, 'Round 3 is over'))).toEqual(['array', '0', '1', '2'])
    })

    it('draws the array, the newest objects and a card that counts the others', () => {
        expect(cardsOf(findView(views, 'Round 14 is over'))).toEqual(['array', '+11', '11', '12', '13'])
        expect(cardsOf(findView(views, 'Round 30 is over'))).toEqual(['array', '+27', '27', '28', '29'])
    })

    it('draws the object that is made and the array it goes into', () => {
        const view = views.find(item => item.sentence.startsWith('users.push(object) adds') && item.sentence.includes('user25'))
        expect(view && cardsOf(view)).toEqual(['array', '+24', '24', '25'])
    })

    it('draws the object a variable links to', () => {
        expect(cardsOf(findView(views, 'Done!'))).toEqual(['array', '+37', '37', '38', '39'])
    })

    it('draws the object a step changes', () => {
        const view = findView(views, 'last.name now holds "Zed"')
        expect(view.objects.find(object => object.entries.some(entry => entry.changed))?.entries.map(entry => entry.text)).toEqual(['39', '"Zed"'])
    })

    it('keeps the column short at every step', () => {
        for (const view of views) expect(countRows(view)).toBeLessThanOrEqual(MAX_SHELF_ROWS + 2 * OBJECT_HEAD)
    })

    it('gives the counting card a ref no object has', () => {
        const refs = findView(views, 'Done!').objects.map(object => object.ref)
        expect(new Set(refs).size).toBe(refs.length)
        expect(refs.filter(ref => ref < 0)).toHaveLength(1)
    })
})

describe('a read of an object that is not drawn', () => {
    const views = viewsOf(`${USERS(40)}const middle = users[20]\nconsole.log(middle.id)\n`)

    it('brings its card into the column', () => {
        expect(cardsOf(findView(views, 'Done!'))).toEqual(['array', '+20', '20', '+17', '38', '39'])
    })
})

describe('a loop that makes 3,000 objects', () => {
    const code = 'const users = []\nfor (let i = 0; i < 3000; i++) {\n  users.push({ id: i })\n}\n'
    const run = createStepViews(runEngine(code), code)

    it('draws a few cards at its last step', () => {
        const view = run.at(run.length - 1) as StepView
        expect(cardsOf(view)).toEqual(['array', '0', '+2996', '2997', '2998', '2999'])
    })

    it('keeps room for a short column only', () => {
        const cut = run.shelfLoads.filter(load => load.isCut)
        expect(cut).toHaveLength(1)
        expect(cut[0].rows).toBe(MAX_SHELF_ROWS + 2 * OBJECT_HEAD)
    })
})
