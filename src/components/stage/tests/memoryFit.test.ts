import { describe, expect, it } from 'vitest'
import { MemoryCell, Shown } from '@/core/stepViews'
import { MEMORY } from '@/components/stage/geometry'
import { fitWas, getCaption, getWasRoom, pickNarrowCells } from '@/components/stage/memoryFit'

const cell = (name: string, value: string, more: Partial<MemoryCell> = {}): MemoryCell =>
    ({ name, value, type: value === '' ? 'empty' : 'number', changed: false, read: false, scope: 0, ...more })

const number = (text: string): Shown => ({ text, type: 'number' })

describe('the old value beside a new one', () => {
    it('fits whole when it is short', () => {
        expect(fitWas(number('5'), 80)).toBe('5')
        expect(fitWas({ text: 'true', type: 'boolean' }, 80)).toBe('true')
    })

    it('is cut when it is a long number or text, and left out when even that does not fit', () => {
        expect(fitWas(number('123456789'), 80)).toBe('12345…')
        expect(fitWas({ text: '"abcdefgh"', type: 'string' }, 70)).toBe('"ab…')
        expect(fitWas(number('123456789'), 40)).toBeNull()
    })

    it('is never cut when it is a word like undefined', () => {
        expect(fitWas({ text: 'undefined', type: 'undefined' }, 70)).toBeNull()
        expect(fitWas({ text: 'undefined', type: 'undefined' }, 110)).toBe('undefined')
    })

    it('has less room beside a long name or a long value', () => {
        expect(getWasRoom(cell('i', '7'))).toBeGreaterThan(getWasRoom(cell('counter', '7')))
        expect(getWasRoom(cell('i', '7'))).toBeGreaterThan(getWasRoom(cell('i', '1234567')))
        expect(getWasRoom(cell('i', '7'))).toBeLessThan(MEMORY.width)
    })
})

describe('the variables that fit in one row on a narrow screen', () => {
    const cells = ['score', 'old', 'now', 'box', 'text'].map(name => cell(name, ''))

    it('shows all of them when they fit', () => {
        expect(pickNarrowCells(cells.slice(0, 2), 320)).toEqual([0, 2])
        expect(pickNarrowCells([], 320)).toEqual([0, 0])
    })

    it('shows the newest ones when they do not all fit', () => {
        const [first, end] = pickNarrowCells(cells, 320)
        expect(end).toBe(5)
        expect(first).toBeGreaterThan(0)
    })

    it('starts at the variable the step touches when that one would be left out', () => {
        const touched = cells.map((item, index) => index === 0 ? { ...item, value: '7', type: 'number' as const, changed: true } : item)
        const [first, end] = pickNarrowCells(touched, 320)
        expect(first).toBe(0)
        expect(end).toBeGreaterThan(1)
        expect(end).toBeLessThan(5)
    })

    it('always shows at least one', () => {
        expect(pickNarrowCells(cells, 40)).toEqual([4, 5])
    })

    it('counts the room of an old value', () => {
        const plain = [cell('a', '1'), cell('b', '2'), cell('c', '3'), cell('d', '4'), cell('e', '5')]
        const [first] = pickNarrowCells(plain, 312)
        const changed = plain.map((item, index) => index === 4 ? { ...item, changed: true, was: number('123456') } : item)
        expect(pickNarrowCells(changed, 312)[0]).toBeGreaterThan(first)
    })
})

describe('the small words over the name of a variable', () => {
    it('name the part of the code the variable lives in', () => {
        expect(getCaption(cell('i', '1', { block: 'for loop' }), false)).toBe('for loop')
        expect(getCaption(cell('x', '1', { block: 'block' }), false)).toBe('{ } block')
        expect(getCaption(cell('x', '1'), false)).toBeNull()
    })

    it('say that a variable is hidden, in one word on a narrow screen', () => {
        expect(getCaption(cell('i', '1', { hiddenBy: 'for loop' }), false)).toBe('hidden in the for loop')
        expect(getCaption(cell('i', '1', { hiddenBy: 'for loop' }), true)).toBe('hidden')
    })

    it('take room in the row of a narrow screen', () => {
        const plain = ['a', 'b', 'c', 'd', 'e', 'f'].map(name => cell(name, '1'))
        const [first] = pickNarrowCells(plain, 312)
        const inLoop = plain.map(item => ({ ...item, block: 'while loop' }))
        expect(pickNarrowCells(inLoop, 312)[0]).toBeGreaterThan(first)
    })
})
