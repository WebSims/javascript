import { describe, expect, it } from 'vitest'
import { parseCode } from '@/core'
import { readCodeError } from '@/lib/codeError'

// Slips that the parser only reports as "something is wrong here". What they are is read from
// the code around the place where the parser stopped.

const read = (code: string) => {
    try {
        parseCode(code)
    } catch (error) {
        return readCodeError(error instanceof Error ? error.message : String(error), code)
    }
    throw new Error('the code has no mistake')
}

describe('a word of JavaScript typed wrong', () => {
    it.each([
        ['cosnt x = 5', 'JavaScript does not know the word cosnt. Did you mean const?'],
        ['fucntion greet() {}', 'JavaScript does not know the word fucntion. Did you mean function?'],
        ['function f() {\n  retrun 5\n}', 'JavaScript does not know the word retrun. Did you mean return?'],
        ['whlie (true) {}', 'JavaScript does not know the word whlie. Did you mean while?'],
        ['fro (let i = 0; i < 3; i++) {}', 'JavaScript does not know the word fro. Did you mean for?'],
        ['if (x) {\n} esle {\n}', 'JavaScript does not know the word esle. Did you mean else?'],
        ['let y = nwe Thing()', 'JavaScript does not know the word nwe. Did you mean new?'],
    ])('offers the word that was meant in %j', (code, message) => {
        expect(read(code).message).toBe(message)
    })

    it.each([
        ['Let x = 5', 'JavaScript writes let in small letters only.'],
        ['Const x = 5', 'JavaScript writes const in small letters only.'],
        ['let x = 5\nIF (x) {}', 'JavaScript writes if in small letters only.'],
        ['Function f() {}', 'JavaScript writes function in small letters only.'],
    ])('says that %j needs small letters', (code, message) => {
        expect(read(code).message).toBe(message)
    })

    it('marks the word, not the place where the parser stopped', () => {
        expect(read('let a = 1\n  cosnt x = 5')).toMatchObject({ line: 2, column: 3, noticedLine: null })
        expect(read('if (x) {\n} esle {\n}')).toMatchObject({ line: 2, column: 3 })
    })

    it.each([
        ['elif (x) {}', 'JavaScript does not know the word elif. It writes else if.'],
        ['def greet(name) {\n}', 'JavaScript does not know the word def. It writes function.'],
        ['int x = 5', 'JavaScript does not say what kind of value a name holds. In place of int, write let.'],
        ['String name = "Ana"', 'JavaScript does not say what kind of value a name holds. In place of String, write let.'],
        ['if (a and b) {}', 'JavaScript writes && for and.'],
        ['if (a > 1 or b) {}', 'JavaScript writes || for or.'],
        ['if (not a) {}', 'JavaScript writes ! for not.'],
    ])('knows the word of another language in %j', (code, message) => {
        expect(read(code).message).toBe(message)
    })

    it('takes a name that every object has, like constructor, for a name', () => {
        expect(read('constructor x = 5').message).toBe('The computer did not expect this here. Something may be missing just before it.')
        expect(read('let a = toString valueOf').message).toBe('The computer did not expect this here. Something may be missing just before it.')
    })

    it('takes a word the code uses elsewhere for a name', () => {
        expect(read('let cost = 5\ncost x = 2').message).toBe('The computer did not expect this here. Something may be missing just before it.')
    })

    it('takes a word for a name when what follows does not fit', () => {
        expect(read('cost = price * (1 + tax').message).toBe('This ( is missing its ).')
        expect(read('consol.log("hi"').message).toBe('This ( is missing its ).')
        expect(read('const o = {\n  get name() { return 1\n}').message).toBe('This { is missing its }.')
    })
})

describe('a bracket too many', () => {
    it.each([
        ['console.log(1))', 'This ) has no ( that opens it. Take it out, or add the (.'],
        ['let a = 1\n}\n', 'This } has no { that opens it. Take it out, or add the {.'],
        ['let list = [1, 2]]', 'This ] has no [ that opens it. Take it out, or add the [.'],
        ['function f() {\n  return 1\n}}', 'This } has no { that opens it. Take it out, or add the {.'],
    ])('says that nothing opens it in %j', (code, message) => {
        expect(read(code).message).toBe(message)
    })

    it('leaves a closing bracket that has its partner alone', () => {
        expect(read('let a = { b: }').message).toBe('The computer expected a value here.')
    })
})

describe('two brackets with a mistake between them', () => {
    it.each([
        ['const user = { name: "Ana" age: 3 }', 1, 28, 'A , is missing before this.'],
        ['function add(a b) {}', 1, 16, 'A , is missing before this.'],
        ['const list = [1, 2 3]', 1, 20, 'Two values stand side by side here. Put a , between them, or a sign like +.'],
        ['console.log("Total:" total)', 1, 22, 'Two values stand side by side here. Put a , between them, or a sign like +.'],
        ['const o = { a: 1; b: 2 }', 1, 17, 'A ; cannot stand inside { }. Put a , between the parts.'],
        ['let a = [1, 2; 3]', 1, 14, 'A ; cannot stand inside [ ]. Put a , between the parts.'],
        ['if (x > 5 y) {}', 1, 11, 'The computer did not expect this here. Something may be missing just before it.'],
    ])('does not blame the bracket in %j', (code, line, column, message) => {
        expect(read(code)).toMatchObject({ line, column, message, noticedLine: null })
    })

    it('marks the end of the line above when the next part starts a line', () => {
        expect(read('const user = {\n  name: "Ana"\n  age: 3\n}')).toMatchObject({ message: 'A , is missing at the end of this line.', line: 2, column: 14, noticedLine: 3 })
        expect(read('const list = [\n  1,\n  2\n\n  3\n]')).toMatchObject({ message: 'A , is missing at the end of this line.', line: 3, column: 4, noticedLine: 5 })
    })

    it('still blames a bracket that is never closed', () => {
        expect(read('if (x > 5 {\n  console.log(x)\n}').message).toBe('This ( is missing its ).')
        expect(read('add(1, 2\nconsole.log("x")').message).toBe('This ( is missing its ).')
        expect(read('const a = [1, 2, 3\nconsole.log(a)').message).toBe('This [ is missing its ].')
    })
})

describe('a line that does not end where it should', () => {
    it.each([
        ['let first name = "Ana"', 'A name is one word, with no space in it: firstName.'],
        ['let my-name = 5', 'A name cannot have a - in it. Write it as one word: myName.'],
        ['let x == 5', 'To give x a value, write one =.'],
        ['const total price * 2', 'A = is missing between the name total and its value.'],
        ['let x 5', 'A = is missing between the name x and its value.'],
        ['let x = 1 let y = 2', 'Two commands stand on one line. Start a new line before let.'],
        ['console.log("a")console.log("b")', 'Two commands stand on one line. Start a new line before console.'],
        ["let s = 'it's'", 'The text ends at its second \'. To have a \' inside the text, put " " around it.'],
    ])('says why for %j', (code, message) => {
        expect(read(code).message).toBe(message)
    })

    it('keeps the plain words where it cannot tell', () => {
        expect(read('let x = 3 3').message).toBe('The computer did not expect this here. Something may be missing just before it.')
    })
})

describe('a place where a value should stand', () => {
    it.each([
        ['else { }', 'else needs an if with its code right before it.'],
        ['if (x) else {}', 'else needs an if with its code right before it.'],
        ['case 1: break', 'case only works inside the { } of a switch.'],
        ['catch (e) {}', 'catch needs a try { } right before it.'],
        ['const f = (a, b) = > a + b', 'An arrow is written => with no space inside.'],
        ['x = = 5', 'Two = with a space between them. Write = to give a value, or === to compare.'],
    ])('says what stands there in %j', (code, message) => {
        expect(read(code).message).toBe(message)
    })
})
