import { describe, expect, it } from 'vitest'
import { inkCode, inkRange } from '@/lib/codeInk'

const kinds = (code: string) => inkCode(code)
    .filter(ink => ink.kind !== 'space')
    .map(ink => [code.slice(ink.start, ink.end), ink.kind])

describe('codeInk', () => {
    it('tells keywords, names, calls, values and signs apart', () => {
        expect(kinds('const sum = add(1, true) // done')).toEqual([
            ['const', 'keyword'], ['sum', 'name'], ['=', 'sign'], ['add', 'function'], ['(', 'sign'],
            ['1', 'number'], [',', 'sign'], ['true', 'literal'], [')', 'sign'], ['// done', 'comment'],
        ])
    })

    it('reads a method after a dot as a call, and a keyword after a dot as a name', () => {
        expect(kinds('list.map(x).new')).toEqual([
            ['list', 'name'], ['.', 'sign'], ['map', 'function'], ['(', 'sign'], ['x', 'name'], [').', 'sign'], ['new', 'name'],
        ])
    })

    it('keeps a template text whole around its ${ }, with code inside', () => {
        expect(kinds('`a ${b + `c`} d`')).toEqual([
            ['`a ${', 'string'], ['b', 'name'], ['+', 'sign'], ['`c`} d`', 'string'],
        ])
    })

    it('tells a regex from a division', () => {
        expect(kinds('x = a / b / c')).toEqual([['x', 'name'], ['=', 'sign'], ['a', 'name'], ['/', 'sign'], ['b', 'name'], ['/', 'sign'], ['c', 'name']])
        expect(kinds('s.match(/a\\/[/]b/g)').map(([text, kind]) => kind === 'string' ? text : kind)).toContain('/a\\/[/]b/g')
    })

    it('reads get and set as keywords only before a name', () => {
        expect(kinds('get name() {}')[0]).toEqual(['get', 'keyword'])
        expect(kinds('get = 1')[0]).toEqual(['get', 'name'])
    })

    it('gives a piece of code the colors it has in the whole code', () => {
        const code = 'let s = "a b"'
        expect(inkRange(code, 10, 13)).toEqual([{ text: ' b"', kind: 'string' }])
    })

    it('covers every letter of the code', () => {
        const code = 'for (let i = 0; i < 10n; i++) {\n  if (x?.y ?? 0x1f) console.log(`n=${i}`)\n}\n/* end'
        expect(inkCode(code).map(ink => code.slice(ink.start, ink.end)).join('')).toBe(code)
    })
})
