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
        ['let a = 1\nfor (let i = 1; i <= 3; i++ {\n  a = a + i\n}', 2, 'This ( is missing its ).'],
        ['let name = "Sam\nlet b = 2', 1, 'A text is missing its closing quote.'],
        ['let s = `abc', 1, 'A text is missing its closing backtick.'],
        ['let a = 1\nif (a > 0) {\n  a = 2\n', 2, 'This { is missing its }.'],
        ['let a = [1, 2\nlet b = 3', 1, 'This [ is missing its ].'],
        ['console.log("hi"', 1, 'This ( is missing its ).'],
        ['let fruit = (1 + 2\n\nfunction double(amount) {\n  return amount * 2\n}', 1, 'This ( is missing its ).'],
        ['a = {x: 1, y 2}', 1, 'Inside { }, a name and its value need a : between them.'],
        ['let x = 3 3', 1, 'The computer did not expect this here. Something may be missing just before it.'],
        ['let a = 5 +', 1, 'The computer expected a value here.'],
        ['let a = 1;\nlet a = 2', 2, 'The name a is already taken. Change it without let, or pick another name.'],
        ['return 5', 1, 'return only works inside a function.'],
        ['const a', 1, 'A const needs its value on the same line.'],
        ['let class = 1', 1, 'class is a word of JavaScript, so it cannot be a name. Pick another name.'],
        ['const = 5', 1, 'A name is missing here, or this word cannot be used as a name.'],
        ['const list = [1, 2]\nlist.forEach(n => {\n  if (n === 2) break\n})', 3, 'break cannot stop forEach: it only works in a loop or a switch. A for...of loop can stop early.'],
        ['[1, 2].forEach(function (n) {\n  if (n === 2) continue\n  console.log(n)\n})', 2, 'continue only works in a loop. In the function of forEach, return goes on to the next item.'],
        ['if (true) {\n  break\n}', 2, 'break only works inside a loop or a switch.'],
        ['const twice = [1].map(n => {\n  continue\n})', 2, 'continue only works inside a loop.'],
    ])('says in plain words what is wrong with %j', (code, line, message) => {
        const error = readCodeError(errorOf(code), code)
        expect(error.line).toBe(line)
        expect(error.message).toBe(message)
        expect(error.raw).not.toBe('')
        expect(error.raw).not.toMatch(/\(\d+:\d+\)/)
    })

    it.each([
        ['if x > 5 {\n}', 'After if, the test needs ( ) around it.'],
        ['while x < 5 {\n}', 'After while, the test needs ( ) around it.'],
        ['do {\n} while x', 'After while, the test needs ( ) around it.'],
        ['switch x {\n}', 'After switch, the value needs ( ) around it.'],
        ['for let i = 0; i < 3; i++ {\n}', 'After for, the parts of the loop go inside ( ).'],
        ['for (let i = 0, i < 3, i++) {}', 'The three parts of a for loop need a ; between them: for (start; test; step).'],
        ['for (let i = 0; i < 3) {}', 'The three parts of a for loop need a ; between them: for (start; test; step).'],
        ['5 = x', 'Only a name can stand left of =. To compare two values, write ===.'],
        ['let 1abc = 5', 'A number cannot have letters right after it, and a name cannot start with a number.'],
        ['function f() {\n}\nfunction g()\nlet a = 1', 'The code of a function goes inside { }.'],
        ['function greet {\n}', 'A function needs ( ) after its name, even when it takes nothing.'],
        ['x === 5 ? "a" "b"', 'After ? come two values with a : between them: test ? a : b.'],
        ['try {\n}\n', 'A try needs a catch right after it: try { } catch (error) { }.'],
        ['console.log(\u201chi\u201d)', 'This is a curly quote. JavaScript needs a straight one: " or \'.'],
        ['let total = 1\ntotal = total 2', 'Two values stand side by side here. A sign like + may be missing between them.'],
        ['let x = 1\n# the total', 'JavaScript does not know # here. A comment starts with //.'],
        ['let x = 1\n/* the total', 'A comment that starts with /* is missing its */.'],
        ['let r = /abc', 'A pattern that starts with / is missing its closing /.'],
        ['let o = { a: 1,, b: 2 }', 'A name is missing here. Is there a comma too many, or a bracket missing?'],
        ['let x := 5', 'A : after a name does not work here. A value is given with =.'],
        ['class A {\n  constructor() {}\n  constructor(a) {}\n}', 'A class can have only one constructor.'],
        ['class A extends {\n}', 'After extends comes the name of the class to build on, then { }.'],
        ['function f() {\n  super.go()\n}', 'super only works inside a class that extends another class.'],
        ['switch (x) {\n  case 1\n    break\n}', 'A colon is missing: a case ends with one, like case 1: or default:'],
        ['switch (x) {\n  1: break\n}', 'Inside a switch, each part starts with case or default, like case 1:'],
        ['try {\n} catch (e) {\n} finally\n', 'After finally, the code goes inside { }.'],
        ['try {\n} catch (e)\n', 'After catch, the code goes inside { }.'],
        ['let x = a ?? b || c', '?? cannot stand beside || or && without ( ). Put ( ) around one of the pairs.'],
    ])('puts the parser\'s words for %j in plain ones', (code, message) => {
        expect(readCodeError(errorOf(code), code).message).toBe(message)
    })

    it('counts the column from 1', () => {
        expect(readCodeError(errorOf('let x = 3 3')).column).toBe(11)
    })

    it('points at the bracket that is never closed, and says where the parser stopped', () => {
        // the parser stops at the end of the code, two lines after the {
        expect(readCodeError(errorOf('let a = 1\nif (a > 0) {\n  a = 2\n'))).toMatchObject({ line: 2, column: 12, noticedLine: 4 })
        // it stops at `function`, which is fine code
        expect(readCodeError(errorOf('let fruit = (1 + 2\n\nfunction double() {}'))).toMatchObject({ line: 1, column: 13, noticedLine: 3 })
        // a bracket that is opened and missed on one line
        expect(readCodeError(errorOf('let a = (1 + 2 let b')).noticedLine).toBeNull()
        expect(readCodeError(errorOf('let x = 3 3')).noticedLine).toBeNull()
        expect(readCodeError(errorOf('let name = "Sam')).noticedLine).toBeNull()
    })

    it('finds the bracket in the code when the parser gives no place for it', () => {
        const call = 'let a = 1\nconsole.log("hi (", a // (\nlet b = 2'
        expect(readCodeError(errorOf(call), call)).toMatchObject({ message: 'This ( is missing its ).', line: 2, column: 12, noticedLine: 3 })
        const loop = 'for (let i = 1; i <= 3; i++ {\n  a = [i, (i)]\n}'
        expect(readCodeError(errorOf(loop), loop)).toMatchObject({ line: 1, column: 5, noticedLine: null })
        const comment = '/* ( */ let list = [1, `(${1}`, f(2)\nlet b'
        expect(readCodeError(errorOf(comment), comment)).toMatchObject({ message: 'This [ is missing its ].', line: 1, column: 20 })
    })

    it('still names the bracket when the parser gives no place for it', () => {
        expect(readCodeError("')' expected (2:4)")).toMatchObject({ message: 'A ( is missing its ).', line: 2, column: 5, noticedLine: null })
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
    it('shows the line of the mistake, two lines before it and one after it', () => {
        const code = 'let a = 1\nlet b = 2\nlet c = 3\nlet x = 3 3\nlet d = 4\nlet e = 5'
        expect(getCodeExcerpt(code, readCodeError(errorOf(code)))).toEqual({
            lines: [{ number: 2, text: 'let b = 2' }, { number: 3, text: 'let c = 3' }, { number: 4, text: 'let x = 3 3' }, { number: 5, text: 'let d = 4' }],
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

    it('marks the bracket that is never closed', () => {
        const code = 'let a = 1\nlet fruit = (a + 2\n\nfunction double() {}'
        expect(getCodeExcerpt(code, readCodeError(errorOf(code)))).toMatchObject({ markLine: 2, markColumn: 13 })
    })

    it('has nothing to show without a place', () => {
        expect(getCodeExcerpt('let a', readCodeError('no place at all'))).toBeNull()
    })
})
