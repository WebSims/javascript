import { describe, expect, it } from 'vitest'
import { MemoryCell, Shown } from '@/core/stepViews'
import { MEMORY } from '@/components/stage/geometry'
import { NARROW_WAS_ROOM, fitCell, fitWas, getCaption, getMemoryWidth, getWasRoom, isReference, layNarrowCells, layWideCells, markNames } from '@/components/stage/memoryFit'

const cell = (name: string, value: string, more: Partial<MemoryCell> = {}): MemoryCell =>
    ({ name, value, type: value === '' ? 'empty' : 'number', changed: false, read: false, scope: 0, ...more })

const number = (text: string): Shown => ({ text, type: 'number' })

const lay = (cells: MemoryCell[], width: number, rows?: number) => layNarrowCells(cells, width, rows).bounds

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

    it('has less room beside a long value, but not under a long name', () => {
        expect(getWasRoom(cell('i', '7'), MEMORY.width)).toBe(getWasRoom(cell('counter', '7'), MEMORY.width))
        expect(getWasRoom(cell('i', '7'), MEMORY.width)).toBeGreaterThan(getWasRoom(cell('i', '1234567'), MEMORY.width))
        expect(getWasRoom(cell('i', '7'), MEMORY.width)).toBeLessThan(MEMORY.width)
        expect(getWasRoom(cell('i', '7'), MEMORY.maxWidth)).toBeGreaterThan(getWasRoom(cell('i', '7'), MEMORY.width))
    })
})

describe('a name on a box and the value in it, beside the code', () => {
    const text = (value: string) => cell('x', value, { type: 'string' })

    it('are both whole when they fit, however long the name is', () => {
        const temperature = cell('temperature', '12')
        expect(fitCell(temperature, temperature, MEMORY.width)).toEqual({ name: 'temperature', text: '12' })
        const clothes = { ...text('"t-shirt"'), name: 'clothes' }
        expect(fitCell(clothes, clothes, MEMORY.width)).toEqual({ name: 'clothes', text: '"t-shirt"' })
    })

    it('leave room for the lock of a const beside its name', () => {
        const plain = cell('temperatureNow', '12')
        const locked = cell('temperatureNow', '12', { locked: true })
        expect(fitCell(plain, plain, MEMORY.width).name).toBe('temperatureNow')
        const long = { ...plain, name: 'temperatureNowHere' }
        expect(fitCell({ ...long, locked: true }, long, MEMORY.width).name.length).toBeLessThan(fitCell(long, long, MEMORY.width).name.length)
        expect(getWasRoom(locked, MEMORY.width)).toBe(getWasRoom(plain, MEMORY.width))
        expect(lay([cell('a', '1', { locked: true }), cell('b', '2', { locked: true })], 400)).toEqual(lay([cell('a', '1'), cell('b', '2')], 400))
    })

    it('are cut on their own when they are too long: neither takes room from the other', () => {
        const long = { ...text('"a long piece of text"'), name: 'message' }
        const cut = fitCell(long, long, MEMORY.width)
        expect(cut.name).toBe('message')
        expect(cut.text.endsWith('…')).toBe(true)
        expect(cut.text.length).toBeGreaterThanOrEqual(5)
        const both = { ...text('"a long piece of text"'), name: 'aVeryLongNameForAText' }
        const fit = fitCell(both, both, MEMORY.width)
        expect(fit.name.endsWith('…')).toBe(true)
        expect(fit.text.endsWith('…')).toBe(true)
    })

    it('never cut a word like function', () => {
        const named = cell('calculateTheWholeTotal', 'function', { type: 'function', ref: 1 })
        const fit = fitCell(named, named, MEMORY.width)
        expect(fit.text).toBe('function')
        expect(fit.name.endsWith('…')).toBe(true)
        expect(fitCell(named, named, MEMORY.maxWidth).name.length).toBeGreaterThan(fit.name.length)
    })

    it('keep the short forms of a narrow screen when no width is given', () => {
        const temperature = cell('temperature', '12')
        expect(fitCell(temperature, temperature)).toEqual({ name: 'temperat…', text: '12' })
    })

    it('make memory wider for a long name or value, up to a limit', () => {
        expect(getMemoryWidth(2)).toBe(MEMORY.width)
        expect(getMemoryWidth(9)).toBeGreaterThan(MEMORY.width)
        expect(getMemoryWidth(9)).toBeLessThan(MEMORY.maxWidth)
        expect(getMemoryWidth(60)).toBe(MEMORY.maxWidth)
    })

    it('leave room for the old value beside the longest value', () => {
        const clothes = { ...text('"jacket"'), name: 'clothes', was: { text: '"t-shirt"', type: 'string' as const } }
        const width = getMemoryWidth('"t-shirt"'.length)
        expect(fitWas(clothes.was, getWasRoom(clothes, width))).not.toBeNull()
    })
})

describe('the variables that fit in the rows of a narrow screen', () => {
    const cells = ['score', 'old', 'now', 'box', 'text'].map(name => cell(name, ''))

    it('shows all of them when they fit', () => {
        expect(lay(cells.slice(0, 2), 320)).toEqual([0, 2])
        expect(lay([], 320)).toEqual([0, 0])
        expect(lay([], 320, 2)).toEqual([0, 0])
    })

    it('shows the newest ones when they do not all fit', () => {
        const [first, end] = lay(cells, 320)
        expect(end).toBe(5)
        expect(first).toBeGreaterThan(0)
    })

    it('starts at the variable the step touches when that one would be left out', () => {
        const touched = cells.map((item, index) => index === 0 ? { ...item, value: '7', type: 'number' as const, changed: true } : item)
        const [first, end] = lay(touched, 320)
        expect(first).toBe(0)
        expect(end).toBeGreaterThan(1)
        expect(end).toBeLessThan(5)
    })

    it('always shows at least one', () => {
        expect(lay(cells, 40)).toEqual([4, 5])
    })

    it('uses a second row where the card has one, so more of them show', () => {
        const bounds = lay(cells, 320, 2)
        expect(bounds).toHaveLength(3)
        expect(bounds[0]).toBeLessThan(lay(cells, 320)[0])
        expect(bounds[2]).toBe(5)
    })

    it('shares the variables evenly between two rows, so neither stays empty', () => {
        const short = ['a', 'b', 'c'].map(name => cell(name, '1'))
        expect(lay(short, 320)).toEqual([0, 3])
        expect(lay(short, 320, 2)).toEqual([0, 2, 3])
        expect(lay([...short, cell('d', '1')], 320, 2)).toEqual([0, 2, 4])
        expect(lay(short.slice(0, 2), 320, 2)).toEqual([0, 2])
    })

    it('fills each row as far as it goes when an even share does not fit', () => {
        const mixed = [cell('a', '1'), cell('b', '2'), cell('c', '3'), cell('longername', '"some text"', { type: 'string' })]
        expect(lay(mixed, 230, 2)).toEqual([0, 3, 4])
    })

    it('starts at the touched variable in two rows too', () => {
        const many = ['score', 'old', 'now', 'box', 'text', 'more', 'last', 'extra', 'ninth'].map(name => cell(name, ''))
        expect(lay(many, 320, 2)[0]).toBeGreaterThan(0)
        const touched = many.map((item, index) => index === 0 ? { ...item, read: true } : item)
        const bounds = lay(touched, 320, 2)
        expect(bounds[0]).toBe(0)
        expect(bounds[2]).toBeLessThan(9)
    })

    it('keeps every variable in view when one gets an old value', () => {
        const plain = [cell('a', '1'), cell('b', '2'), cell('c', '3'), cell('d', '4'), cell('e', '5')]
        const changed = plain.map((item, index) => index === 4 ? { ...item, changed: true, was: number('123456') } : item)
        expect(lay(changed, 312)).toEqual(lay(plain, 312))
        expect(lay(changed, 312, 2)).toEqual(lay(plain, 312, 2))
    })

    it('gives an old value the room its row has left, and none in a full row', () => {
        const was = number('5')
        const alone = layNarrowCells([cell('score', '7', { changed: true, was })], 312)
        expect(alone.wasRooms).toEqual([NARROW_WAS_ROOM])
        const full = ['one', 'two', 'three'].map(name => cell(name, '1234567', { was }))
        const { bounds, wasRooms } = layNarrowCells(full, 270, 2)
        expect(bounds).toEqual([0, 2, 3])
        expect(fitWas(was, wasRooms[0])).toBeNull()
        expect(fitWas(was, wasRooms[2])).toBe('5')
        expect(layNarrowCells([cell('a', '1')], 312).wasRooms).toEqual([0])
    })

    it('shares the room of a row between two old values', () => {
        const was = number('123456789')
        const { wasRooms } = layNarrowCells([cell('a', '1', { was }), cell('b', '2', { was })], 312)
        expect(wasRooms[0]).toBe(NARROW_WAS_ROOM)
        expect(wasRooms[1]).toBeLessThan(wasRooms[0])
    })
})

describe('the words printed on the box of a variable', () => {
    it('name the part of the code the variable lives in', () => {
        expect(getCaption(cell('i', '1', { block: 'for loop' }))).toBe('for loop')
        expect(getCaption(cell('x', '1', { block: 'block' }))).toBe('{ } block')
        expect(getCaption(cell('x', '1'))).toBeNull()
    })

    it('say that a variable is hidden, in one word', () => {
        expect(getCaption(cell('i', '1', { hiddenBy: 'for loop' }))).toBe('hidden')
    })

    it('take room in the row of a narrow screen', () => {
        const plain = ['a', 'b', 'c', 'd', 'e', 'f'].map(name => cell(name, '1'))
        const [first] = lay(plain, 312)
        const inLoop = plain.map(item => ({ ...item, block: 'while loop' }))
        expect(lay(inLoop, 312)[0]).toBeGreaterThan(first)
    })
})

describe('the variable a line puts its value in', () => {
    const names = ['apples', 'pears', 'fruit', 'double', 'jam']
    const cells = (more: Record<string, Partial<MemoryCell>> = {}) => names.map(name => cell(name, '', more[name]))

    it('stays in view on a narrow screen, where the newest variables would push it out', () => {
        expect(lay(cells(), 260, 2)[0]).toBeGreaterThan(0)
        expect(lay(cells({ apples: { isTarget: true } }), 260, 2)[0]).toBe(0)
    })

    it('changes nothing when it is in view anyway', () => {
        expect(lay(cells({ jam: { isTarget: true } }), 312, 2)).toEqual(lay(cells(), 312, 2))
    })

    it('gives way to the variable the step reads, when both do not fit', () => {
        const many = Array.from({ length: 12 }, (_, index) => cell(`name${index}`, '', index === 0 ? { isTarget: true } : index === 9 ? { read: true } : {}))
        const bounds = lay(many, 312, 2)
        expect(bounds[0]).toBeGreaterThan(0)
        expect(bounds[bounds.length - 1]).toBeGreaterThan(9)
    })

    it('stays in view in a wide memory with more variables than rows', () => {
        const many = (more: Partial<MemoryCell>[] = []) => Array.from({ length: 15 }, (_, index) => cell(`name${index}`, '1', more[index]))
        expect(layWideCells(many(), 12)).toEqual([3, 15])
        expect(layWideCells(many([{ isTarget: true }]), 12)).toEqual([0, 12])
        expect(layWideCells(many([{}, { read: true }]), 12)).toEqual([1, 13])
        expect(layWideCells(many([{ isTarget: true }, { read: true }]), 12)).toEqual([0, 12])
        expect(layWideCells(many().slice(0, 5), 12)).toEqual([0, 5])
    })
})

describe('what a variable holds', () => {
    it('is either a value of its own, or a link to something that lives elsewhere', () => {
        expect((['object', 'array', 'promise', 'function'] as const).every(isReference)).toBe(true)
        expect((['number', 'string', 'boolean', 'undefined', 'null', 'symbol'] as const).some(isReference)).toBe(false)
    })
})

describe('the mark on the names a scope makes', () => {
    const made = (name: string, more: Partial<MemoryCell> = {}) => cell(name, '', { changed: true, isMade: true, ...more })

    it('is one mark over all the names, as wide as the longest needs', () => {
        const [mark, ...others] = markNames([made('apples'), made('pears'), made('jam')], MEMORY.width)
        expect(others).toEqual([])
        expect(mark).toMatchObject({ from: 0, count: 3 })
        expect(mark.width).toBe(markNames([made('apples')], MEMORY.width)[0].width)
        expect(mark.width).toBeGreaterThan(markNames([made('jam')], MEMORY.width)[0].width)
    })

    it('stays on the box, however long the name is', () => {
        const [mark] = markNames([made('aVeryLongNameIndeedForAVariable')], MEMORY.width)
        expect(mark.width).toBeLessThan(MEMORY.width - 2 * 11)
    })

    it('leaves out the variables that were there already, and a value a line writes', () => {
        expect(markNames([cell('total', '3'), made('i', { block: 'for loop' })], MEMORY.width)).toMatchObject([{ from: 1, count: 1 }])
        expect(markNames([cell('total', '3', { changed: true })], MEMORY.width)).toEqual([])
    })
})
