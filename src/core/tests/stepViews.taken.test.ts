import { describe, expect, it } from 'vitest'
import { buildStepViews, createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// pop and shift take an item out of an array. Its row stays on the stage for that one step,
// marked as leaving, and the item flies from the row into the code that uses it.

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
