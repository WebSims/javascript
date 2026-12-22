import { describe, expect, it } from 'vitest'
import { buildStepViews, createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// The new array of a map or a filter is on the stage from the first call on, and gets an item
// each time a call gives its answer. JavaScript itself makes the array when the built-in is done.

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)

// The array that is being built at each step: its number, its items, the row that is new.
const builtAt = (code: string) => viewsOf(code).map(view => {
    const array = view.objects.find(object => object.from?.endsWith('builds it'))
    return {
        sentence: view.sentence,
        ref: array?.ref,
        label: array?.from,
        items: array?.entries.map(entry => entry.text),
        fresh: array?.entries.filter(entry => entry.changed).map(entry => entry.key),
        flights: view.flights.filter(flight => flight.to.place === 'object'),
        refs: view.objects.map(object => object.ref),
    }
})

const MAP = 'const prices = [5, 12]\nconst doubled = prices.map(price => price * 2)\nconsole.log(doubled)\n'
const FILTER = 'const prices = [5, 12, 8]\nconst big = prices.filter(price => price > 6)\n'

describe('the new array of a map', () => {
    const steps = builtAt(MAP)
    const first = steps.findIndex(step => step.sentence.startsWith('map takes the first item'))
    const done = steps.findIndex(step => step.sentence.startsWith('map is done.'))

    it('is on the stage from the first call, empty', () => {
        expect(steps[first - 1].items).toBeUndefined()
        expect(steps[first]).toMatchObject({ label: 'map builds it', items: [] })
    })

    it('gets each answer when the card of the call closes', () => {
        const ends = steps.filter(step => step.sentence.includes('map puts its answer'))
        expect(ends.map(step => step.items)).toEqual([['10'], ['10', '24']])
        expect(ends.map(step => step.fresh)).toEqual([['0'], ['1']])
    })

    it('keeps its items while the next call runs', () => {
        const next = steps.findIndex(step => step.sentence.startsWith('map takes the next item'))
        steps.slice(next, done).forEach(step => { expect(step.items?.[0]).toBe('10') })
    })

    it('is the very same card when map is done', () => {
        const ref = steps[first].ref as number
        expect(ref).toBeGreaterThan(0)
        steps.slice(first, done).forEach(step => { expect(step.ref).toBe(ref) })
        // from here on it is the array in memory: no label, the same number
        expect(steps[done].label).toBeUndefined()
        expect(steps[done].refs).toContain(ref)
        expect(viewsOf(MAP)[done].objects.find(object => object.ref === ref)?.entries.map(entry => entry.text)).toEqual(['10', '24'])
    })

    it('gets the answer as a value that flies to its row', () => {
        const end = steps.find(step => step.sentence.includes('map puts its answer, 24,'))
        expect(end?.flights).toHaveLength(1)
        expect(end?.flights[0]).toMatchObject({ kind: 'write', text: '24', to: { place: 'object', ref: end?.ref, key: '1' } })
    })

    it('shows for a function with a return, and for one with a name', () => {
        const withReturn = builtAt('const prices = [5, 12]\nconst doubled = prices.map(price => {\n  return price * 2\n})\n')
        expect(withReturn.filter(step => step.sentence.includes('map puts its answer')).map(step => step.items)).toEqual([['10'], ['10', '24']])
        const named = builtAt('function double(n) {\n  return n * 2\n}\nconst doubled = [5, 12].map(double)\n')
        expect(named.filter(step => step.sentence.includes('map puts its answer')).map(step => step.items)).toEqual([['10'], ['10', '24']])
    })

    it('shows objects the function makes', () => {
        const made = builtAt('const names = ["Ana", "Bo"]\nconst users = names.map(name => ({ name }))\n')
        const ends = made.filter(step => step.sentence.includes('map puts its answer'))
        expect(ends.map(step => step.items?.length)).toEqual([1, 2])
    })
})

describe('the new array of a filter', () => {
    const steps = builtAt(FILTER)

    it('gets an item only when the answer keeps it', () => {
        const ends = steps.filter(step => /so filter (keeps|leaves)/.test(step.sentence))
        expect(ends.map(step => step.items)).toEqual([[], ['12'], ['12', '8']])
        expect(ends.map(step => step.fresh)).toEqual([[], ['0'], ['1']])
        expect(ends[0].label).toBe('filter builds it')
    })

    it('gets the item from its row in the old array', () => {
        const kept = steps.find(step => step.sentence.includes('so filter keeps 8.'))
        expect(kept?.flights).toHaveLength(1)
        expect(kept?.flights[0]).toMatchObject({ kind: 'write', text: '8', from: { place: 'object', key: '2' }, to: { place: 'object', ref: kept?.ref, key: '1' } })
    })

    it('is the array in memory when filter is done', () => {
        const done = steps.findIndex(step => step.sentence.startsWith('filter is done.'))
        expect(steps[done].label).toBeUndefined()
        expect(steps[done].refs).toContain(steps[done - 1].ref)
    })
})

describe('an array that is being built', () => {
    it('shows for a map inside the function of another map, each with its own array', () => {
        const steps = viewsOf('const grid = [[1], [2]]\nconst twice = grid.map(row => row.map(n => n * 2))\n')
        const both = steps.map(view => view.objects.filter(object => object.from === 'map builds it').length)
        expect(Math.max(...both)).toBe(2)
        expect(steps[steps.length - 1].objects.some(object => object.from !== undefined)).toBe(false)
    })

    it('shows again in each round of a loop', () => {
        const steps = builtAt('for (const add of [1, 2]) {\n  const more = [1].map(n => n + add)\n}\n')
        expect(steps.filter(step => step.sentence.includes('map puts its answer')).map(step => step.items)).toEqual([['2'], ['3']])
    })

    it('leaves the stage when an error ends the call', () => {
        const steps = builtAt('try {\n  const names = [1, null].map(n => n.toFixed(1))\n} catch (error) {\n  console.log("no")\n}\n')
        const started = steps.findIndex(step => step.label === 'map builds it')
        expect(started).toBeGreaterThan(0)
        // an array that never gets into memory has a number no object has
        expect(steps[started].ref).toBeLessThan(0)
        const last = steps[steps.length - 1]
        expect(last.label).toBeUndefined()
        expect(last.refs.every(ref => ref >= 0)).toBe(true)
    })

    it('does not show for an array with empty places, or for an async function', () => {
        expect(builtAt('const more = [1, , 3].map(n => n * 2)\n').some(step => step.label !== undefined)).toBe(false)
        expect(builtAt('const later = [1, 2].map(async n => n * 2)\n').some(step => step.label !== undefined)).toBe(false)
    })

    it('does not show for forEach, find or reduce', () => {
        const code = 'const list = [1, 2]\nlist.forEach(n => n)\nconst one = list.find(n => n > 1)\nconst sum = list.reduce((a, b) => a + b, 0)\n'
        expect(builtAt(code).some(step => step.label !== undefined)).toBe(false)
    })

    it('is the same whatever order the views are asked for in', () => {
        const inOrder = viewsOf(MAP).map(view => view.objects)
        const jumping = createStepViews(runEngine(MAP), MAP)
        const count = inOrder.length
        const order = Array.from({ length: count }, (_, index) => (index * 7 + 3) % count).filter((value, index, all) => all.indexOf(value) === index)
        expect(order.length).toBeGreaterThan(count / 2)
        for (const index of order) expect(jumping.at(index)?.objects).toEqual(inOrder[index])
    })
})
