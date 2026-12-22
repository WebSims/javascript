import { describe, expect, it } from 'vitest'
import { buildStepViews, createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// pop, shift, splice and a shorter length take items out of an array, and delete takes a
// property out of an object. Their rows stay on the stage for that one step, marked as leaving. The item flies from its row into the code that uses it, and what a
// splice took out flies into the new array it gives back.

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)

// The first array on the stage at each step: its rows, and which one is leaving.
const rowsAt = (code: string) => viewsOf(code).map(view => {
    const array = view.objects.find(object => object.type === 'array')
    return {
        sentence: view.sentence,
        rows: array?.entries.map(entry => `${entry.key}: ${entry.text}`),
        leaving: array?.entries.filter(entry => entry.isLeaving).map(entry => entry.key),
        changed: array?.entries.filter(entry => entry.changed).map(entry => entry.key),
        flights: view.flights,
    }
})

describe('the item a pop takes out', () => {
    const steps = rowsAt('const nums = [1, 9, 10]\nconst last = nums.pop()\nconsole.log(last)\n')
    const pop = steps.findIndex(step => step.sentence.startsWith('nums.pop() takes the last item out'))

    it('keeps its row for the step that takes it out, marked as leaving', () => {
        expect(steps[pop].rows).toEqual(['0: 1', '1: 9', '2: 10'])
        expect(steps[pop].leaving).toEqual(['2'])
        expect(steps[pop].changed).toEqual([])
    })

    it('is gone one step later', () => {
        expect(steps[pop + 1].rows).toEqual(['0: 1', '1: 9'])
        expect(steps[pop + 1].leaving).toEqual([])
    })

    it('flies from its row into the code', () => {
        expect(steps[pop].flights).toHaveLength(1)
        expect(steps[pop].flights[0]).toMatchObject({ kind: 'read', text: '10', from: { place: 'object', key: '2' }, to: { place: 'code' } })
    })
})

describe('the item a shift takes out', () => {
    const steps = rowsAt('const nums = [1, 9, 10]\nconst first = nums.shift()\n')
    const shift = steps.findIndex(step => step.sentence.startsWith('nums.shift() takes the first item out'))

    it('is the first row, and the others keep their places for that step', () => {
        expect(steps[shift].rows).toEqual(['0: 1', '1: 9', '2: 10'])
        expect(steps[shift].leaving).toEqual(['0'])
        expect(steps[shift].flights[0]).toMatchObject({ kind: 'read', text: '1', from: { place: 'object', key: '0' } })
    })

    it('makes room one step later: the others move up', () => {
        expect(steps[shift + 1].rows).toEqual(['0: 9', '1: 10'])
    })
})

describe('an item that is taken out', () => {
    it('leaves without a flight when nothing uses it', () => {
        const steps = rowsAt('const nums = [1, 9]\nnums.pop()\n')
        const pop = steps.find(step => step.sentence.startsWith('nums.pop() takes the last item, 9, out of nums.'))
        expect(pop?.leaving).toEqual(['1'])
        expect(pop?.flights).toEqual([])
    })

    it('shows the last item of an array before the array is empty', () => {
        const steps = rowsAt('const nums = [7]\nconst only = nums.pop()\n')
        const pop = steps.findIndex(step => step.sentence.startsWith('nums.pop() takes the last item out'))
        expect(steps[pop].rows).toEqual(['0: 7'])
        expect(steps[pop].leaving).toEqual(['0'])
        expect(steps[pop + 1].rows).toEqual([])
    })

    it('marks nothing when the array is empty', () => {
        const steps = rowsAt('const nums = []\nconst none = nums.pop()\n')
        expect(steps.some(step => (step.leaving ?? []).length > 0)).toBe(false)
    })

    it('marks nothing for a push or a read', () => {
        const steps = rowsAt('const nums = [1]\nnums.push(2)\nconst one = nums[0]\n')
        expect(steps.some(step => (step.leaving ?? []).length > 0)).toBe(false)
    })

    it('is the same whatever order the views are asked for in', () => {
        const code = 'const nums = [1, 9, 10]\nconst last = nums.pop()\nconst first = nums.shift()\n'
        const inOrder = viewsOf(code).map(view => view.objects)
        const jumping = createStepViews(runEngine(code), code)
        for (let index = inOrder.length - 1; index >= 0; index -= 2) expect(jumping.at(index)?.objects).toEqual(inOrder[index])
    })
})

// Every array on the stage at the step of the first splice.
const spliceOf = (code: string) => {
    const views = viewsOf(code)
    const at = views.findIndex(view => view.sentence.includes('.splice(') && !view.sentence.startsWith('Next:'))
    const arrays = (index: number) => views[index].objects.filter(object => object.type === 'array').map(array => ({
        ref: array.ref,
        from: array.from,
        rows: array.entries.map(entry => `${entry.key}: ${entry.text}`),
        leaving: array.entries.filter(entry => entry.isLeaving).map(entry => entry.key),
    }))
    return { sentence: views[at].sentence, arrays: arrays(at), next: arrays(at + 1), flights: views[at].flights }
}

describe('the items a splice takes out', () => {
    const kept = spliceOf('const list = [10, 20, 30, 40, 50]\nconst two = list.splice(1, 2)\nconsole.log(two)\n')

    it('keep their rows for the step that takes them out, marked as leaving', () => {
        expect(kept.arrays[0].rows).toEqual(['0: 10', '1: 20', '2: 30', '3: 40', '4: 50'])
        expect(kept.arrays[0].leaving).toEqual(['1', '2'])
    })

    it('are gone one step later', () => {
        expect(kept.next[0].rows).toEqual(['0: 10', '1: 40', '2: 50'])
        expect(kept.next[0].leaving).toEqual([])
    })

    it('fly from their rows into the new array', () => {
        const [list, two] = kept.arrays
        expect(two.rows).toEqual(['0: 20', '1: 30'])
        expect(kept.flights).toHaveLength(2)
        expect(kept.flights[0]).toMatchObject({ kind: 'write', text: '20', from: { place: 'object', ref: list.ref, key: '1' }, to: { place: 'object', ref: two.ref, key: '0' } })
        expect(kept.flights[1]).toMatchObject({ kind: 'write', text: '30', from: { place: 'object', ref: list.ref, key: '2' }, to: { place: 'object', ref: two.ref, key: '1' } })
    })

    it('names the new array, for that step only', () => {
        expect(kept.arrays[1].from).toBe('splice took this out')
        expect(kept.next[1].from).toBeUndefined()
    })

    it('do not fly when the line does not keep the new array', () => {
        const alone = spliceOf('const list = [10, 20, 30]\nlist.splice(0, 1)\nconsole.log(list)\n')
        expect(alone.sentence).toBe('list.splice(0, 1) takes the item at place 0 out of list.')
        expect(alone.arrays[0].leaving).toEqual(['0'])
        expect(alone.flights).toEqual([])
    })

    it('counts from the end in the words too', () => {
        expect(spliceOf('const list = [10, 20, 30]\nconst last = list.splice(-1)\n').sentence)
            .toBe('list.splice(-1) takes the last item out of list. It gives back what it took out, as a new array: [30].')
        const two = spliceOf('const list = [10, 20, 30]\nconst end = list.splice(-2)\n')
        expect(two.sentence).toBe('list.splice(-2) takes the last 2 items out of list. It gives back what it took out, as a new array: [20, 30].')
        expect(two.arrays[0].leaving).toEqual(['1', '2'])
    })

    it('leaves a splice that also puts items in as it was', () => {
        const swap = spliceOf('const list = [10, 20, 30]\nconst old = list.splice(0, 1, 99)\n')
        expect(swap.arrays[0].rows).toEqual(['0: 99', '1: 20', '2: 30'])
        expect(swap.arrays[0].leaving).toEqual([])
        expect(swap.arrays[1].from).toBeUndefined()
    })

    it('leaves a cut of more than 4 items as it was', () => {
        const many = spliceOf('const list = [1, 2, 3, 4, 5, 6, 7]\nconst most = list.splice(1, 5)\n')
        expect(many.arrays[0].leaving).toEqual([])
        expect(many.flights).toEqual([])
    })

    it('gives the same view when the steps are read in another order', () => {
        const code = 'const list = [10, 20, 30, 40]\nconst two = list.splice(1, 2)\nconsole.log(two)\n'
        const inOrder = viewsOf(code)
        const views = createStepViews(runEngine(code), code)
        for (const index of [inOrder.length - 1, 3, 0, inOrder.length - 2, 5, 4, 2, 1]) {
            if (index < inOrder.length) expect(views.at(index)).toEqual(inOrder[index])
        }
    })
})

// The object or array with this many rows before the step whose sentence holds `words`.
const leavingAt = (code: string, words: string) => {
    const views = viewsOf(code)
    const at = views.findIndex(view => view.sentence.includes(words))
    const rows = (index: number) => views[index].objects.map(object => ({
        rows: object.entries.map(entry => `${entry.key}: ${entry.text}`),
        leaving: object.entries.filter(entry => entry.isLeaving).map(entry => entry.key),
        changed: object.entries.filter(entry => entry.changed).map(entry => entry.key),
    }))
    return { now: rows(at), next: rows(at + 1) }
}

describe('the property a delete takes out', () => {
    const code = 'const user = { name: "Ana", age: 30, city: "Rome" }\ndelete user.age\nconsole.log(user)\n'
    const { now, next } = leavingAt(code, 'user.age is taken out of the object.')

    it('keeps its row, at its old place, for the step that takes it out', () => {
        expect(now[0].rows).toEqual(['name: "Ana"', 'age: 30', 'city: "Rome"'])
        expect(now[0].leaving).toEqual(['age'])
        expect(now[0].changed).toEqual([])
    })

    it('is gone one step later', () => {
        expect(next[0].rows).toEqual(['name: "Ana"', 'city: "Rome"'])
        expect(next[0].leaving).toEqual([])
    })

    it('works through a path and with [ ]', () => {
        const deep = leavingAt('const todos = [{ id: 4, done: false }]\ndelete todos[0]["done"]\n', 'is taken out of the object.')
        const object = deep.now.find(item => item.rows.includes('id: 4'))
        expect(object?.leaving).toEqual(['done'])
    })

    it('leaves an array place as it was: the place stays, empty', () => {
        const hole = leavingAt('const list = [1, 2, 3]\ndelete list[1]\n', 'list[1] is taken out.')
        expect(hole.now[0].leaving).toEqual([])
        expect(hole.now[0].changed).toEqual(['1'])
    })

    it('marks nothing when there was no such property', () => {
        const views = viewsOf('const user = { name: "Ana" }\ndelete user.age\n')
        expect(views.every(view => view.objects.every(object => object.entries.every(entry => !entry.isLeaving)))).toBe(true)
    })
})

describe('the items a shorter length cuts off', () => {
    it('keep their rows for the step that cuts them', () => {
        const { now, next } = leavingAt('const list = [10, 20, 30, 40]\nlist.length = 2\nconsole.log(list)\n', 'The array is cut')
        expect(now[0].rows).toEqual(['0: 10', '1: 20', '2: 30', '3: 40'])
        expect(now[0].leaving).toEqual(['2', '3'])
        expect(next[0].rows).toEqual(['0: 10', '1: 20'])
    })

    it('all leave when the length is 0', () => {
        const { now, next } = leavingAt('const list = [10, 20]\nlist.length = 0\nconsole.log(list)\n', 'The array loses all its items.')
        expect(now[0].leaving).toEqual(['0', '1'])
        expect(next[0].rows).toEqual([])
    })

    it('shows a cut of more than 6 items as before', () => {
        const { now } = leavingAt('const list = [1, 2, 3, 4, 5, 6, 7, 8]\nlist.length = 1\nconsole.log(list)\n', 'The array is cut')
        expect(now[0].rows).toEqual(['0: 1'])
        expect(now[0].leaving).toEqual([])
    })
})
