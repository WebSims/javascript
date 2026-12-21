import { describe, expect, it } from 'vitest'
import { parseCode } from '@/core'
import { getCodeExcerpt, readCodeError, toFriendlyError } from '@/lib/codeError'

const errorOf = (code: string) => {
    try {
        parseCode(code)
    } catch (error) {
        return error instanceof Error ? error.message : String(error)
    }
    throw new Error('the code has no mistake')
}

describe('readCodeError', () => {
    it.each([
        ['let a = 1\nfor (let i = 1; i <= 3; i++ {\n  a = a + i\n}', 2, 'A ( is missing its ).'],
        ['let name = "Sam\nlet b = 2', 1, 'A text is missing its closing quote.'],
        ['let s = `abc', 1, 'A text is missing its closing backtick.'],
        ['let a = 1\nif (a > 0) {\n  a = 2\n', 4, 'A { is missing its }.'],
        ['let a = [1, 2\nlet b = 3', 2, 'A [ is missing its ].'],
        ['console.log("hi"', 1, 'A ( is missing its ).'],
        ['a = {x: 1, y 2}', 1, 'Inside { }, a name and its value need a : between them.'],
        ['let x = 3 3', 1, 'The computer did not expect this here. Something may be missing just before it.'],
        ['let a = = 5', 1, 'The computer expected a value here.'],
        ['let a = 1;\nlet a = 2', 2, 'The name a is already taken. Change it without let, or pick another name.'],
        ['return 5', 1, 'return only works inside a function.'],
        ['const a', 1, 'A const needs its value on the same line.'],
        ['let class = 1', 1, 'A name is missing here, or this word cannot be used as a name.'],
    ])('says in plain words what is wrong with %j', (code, line, message) => {
        const error = readCodeError(errorOf(code))
        expect(error.line).toBe(line)
        expect(error.message).toBe(message)
        expect(error.raw).not.toBe('')
        expect(error.raw).not.toMatch(/\(\d+:\d+\)/)
    })

    it('counts the column from 1', () => {
        expect(readCodeError(errorOf('let x = 3 3')).column).toBe(11)
    })

    it('gives the line where a block was opened, when the mistake shows up later', () => {
        expect(readCodeError(errorOf('let a = 1\nif (a > 0) {\n  a = 2\n')).startLine).toBe(2)
        expect(readCodeError(errorOf('let x = 3 3')).startLine).toBeNull()
        // the note of a text without its end is on the same line
        expect(readCodeError(errorOf('let name = "Sam')).startLine).toBeNull()
    })

    it('keeps the words of a mistake it does not know', () => {
        expect(readCodeError('something odd (3:0)\nx\n^')).toMatchObject({ message: 'something odd', raw: 'something odd', line: 3, column: 1 })
        expect(readCodeError('no place at all')).toMatchObject({ message: 'no place at all', line: null, column: null })
        expect(readCodeError('2:5: older shape')).toMatchObject({ message: 'older shape', line: 2, column: 6 })
    })
})

describe('toFriendlyError', () => {
    it('is one line with the line number', () => {
        expect(toFriendlyError(errorOf('let a = 1\nlet x = 3 3'))).toBe('Line 2: The computer did not expect this here. Something may be missing just before it.')
        expect(toFriendlyError('no place at all')).toBe('no place at all')
    })
})

describe('getCodeExcerpt', () => {
    it('shows the line of the mistake and the lines before it', () => {
        const code = 'let a = 1\nlet b = 2\nlet c = 3\nlet x = 3 3\nlet d = 4'
        expect(getCodeExcerpt(code, readCodeError(errorOf(code)))).toEqual({
            lines: [{ number: 2, text: 'let b = 2' }, { number: 3, text: 'let c = 3' }, { number: 4, text: 'let x = 3 3' }],
            markLine: 4,
            markColumn: 11,
        })
    })

    it('stays inside the code when the mistake is at its end', () => {
        const code = 'if (true) {'
        const excerpt = getCodeExcerpt(code, readCodeError(errorOf(code)))
        expect(excerpt?.lines).toEqual([{ number: 1, text: 'if (true) {' }])
        expect(excerpt?.markLine).toBe(1)
    })

    it('has nothing to show without a place', () => {
        expect(getCodeExcerpt('let a', readCodeError('no place at all'))).toBeNull()
    })
})
