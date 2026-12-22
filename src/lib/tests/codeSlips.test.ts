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
        ['const add = (a, b) -> a + b', 'An arrow is written =>, not ->.'],
        ['if (a <> b) {}', 'Not equal is written !==.'],
        ['add(1,, 2)', 'Two commas stand side by side. Take one out, or put a value between them.'],
        ['add(, 2)', 'A value is missing before this comma.'],
        ['if (x == 5):\n  y = 1', 'JavaScript has no : here. The code of the if goes inside { }.'],
        ['if (x) {\n} else:\n  y = 1', 'JavaScript has no : here. The code of the else goes inside { }.'],
        ['let x = 5 %% 2', 'Two signs stand side by side: % and %. Take one out, or put a value between them.'],
        ['let x = if (y) 1 else 2', 'if cannot stand in the middle of a line. For a choice inside a line, JavaScript writes test ? a : b.'],
    ])('says what stands there in %j', (code, message) => {
        expect(read(code).message).toBe(message)
    })

    it('leaves a list with an empty place alone', () => {
        expect(() => read('let [a,, b] = [1,, 3]')).toThrow('the code has no mistake')
    })
})

describe('a word in a place where it does not work', () => {
    it.each([
        ['function load() {\n  const data = await get()\n}', 'await only works inside a function marked async. Write async in front of the function this line is in.'],
        ['[1, 2].forEach(n => { await save(n) })', 'await only works inside a function marked async. Write async in front of the function this line is in.'],
        ['function count() {\n  yield 1\n}', 'yield only works inside a generator: a function written function*.'],
        ['let new = 1', 'new is a word of JavaScript, so it cannot be a name. Pick another name.'],
        ['let let = 1', 'let is a word of JavaScript, so it cannot be a name. Pick another name.'],
        ['function return() {}', 'return is a word of JavaScript, so it cannot be a name. Pick another name.'],
        ['let "name" = "Ana"', 'A name is written without quotes.'],
        ["const 'age' = 3", 'A name is written without quotes.'],
        ['let x = 1.2.3', 'A number can have only one point.'],
        ['if (n =< 5) {}', 'Less than or equal is written <=, with the = last.'],
        ['const add = function (a, b) => a + b', 'A function is written with the word function or with the arrow =>, not with both.'],
        ['x = 5 if y else 3', 'if cannot stand in the middle of a line. For a choice inside a line, JavaScript writes test ? a : b.'],
        ['if (x > 5) then {\n}', 'JavaScript has no then after the test of an if. The code comes right after the ( ), inside { }.'],
    ])('says where the word does work in %j', (code, message) => {
        expect(read(code).message).toBe(message)
    })

    it.each([
        ['class A {\n  function hi() {}\n}', 'In a class, a method is written without the word function: hi() { }.'],
        ['class A {\n  let x = 1\n}', 'In a class, a property is written without let: x = a value.'],
        ['class A {\n  this.x = 1\n}', 'In a class, write x = a value here, without this. Or put this line inside the constructor.'],
    ])('says how the body of a class is written in %j', (code, message) => {
        expect(read(code).message).toBe(message)
    })

    it.each([
        ['let x = 0\nwhile (x < 3) do {\n  x++\n}', 'A while loop has no do: write while (test) { }.'],
        ['let x = 0\ndo {\n  x++\n}', 'A do { } loop needs while (test) after its }.'],
    ])('says how the loop is written in %j', (code, message) => {
        expect(read(code).message).toBe(message)
    })

    it('marks the word, not the place where the parser stopped', () => {
        expect(read('function load() {\n  const data = await get()\n}')).toMatchObject({ line: 2, column: 16 })
        expect(read('class A {\n  let x = 1\n}')).toMatchObject({ line: 2, column: 3 })
    })

    it('blames the { of a class, not a function that starts at the left edge after it', () => {
        expect(read('class Dog {\n  bark() {}\n\nfunction walk() {}')).toMatchObject({ message: 'This { is missing its }.', line: 1 })
    })

    it('marks the comma that keeps a let going', () => {
        expect(read('let a = 1,\nlet b = 2')).toMatchObject({
            message: 'This line ends with a comma, so the next one cannot start with let. Take the comma out.',
            line: 1,
            column: 10,
        })
    })

    it.each([
        ['class Dog extends {\n}', 'After extends comes the name of the class to build on, then { }.'],
        ['class Dog\n  bark() {}\n', 'After the name of a class comes its code inside { }, or extends and the class to build on.'],
        ['let x = 1\n/ the total', 'A comment starts with two slashes: //.'],
        ['const copy = { ..user }', 'To copy what an object holds, write three dots: ...name.'],
    ])('says what is written there in %j', (code, message) => {
        expect(read(code).message).toBe(message)
    })

    it('blames the { of a class when the line after it starts at the left edge', () => {
        expect(read('class Dog {\n  bark() {}\n\nconst rex = new Dog()')).toMatchObject({ message: 'This { is missing its }.', line: 1, column: 11 })
    })

    it.each([
        ['const ms = 5\nawait wait(ms)\nlet y = 3 3', 3, 'The computer did not expect this here. Something may be missing just before it.'],
        ['await wait(5)\ncosnt x = 5', 2, 'JavaScript does not know the word cosnt. Did you mean const?'],
        ['await wait(5)\nconsole.log("a"', 2, 'This ( is missing its ).'],
        ['await wait(5)\n}', 2, 'This } has no { that opens it. Take it out, or add the {.'],
        ['await wait(5)\nreturn 5', 2, 'return only works inside a function.'],
        ['await wait(5)\nfunction f() {\n  await wait(1)\n}', 3, 'await only works inside a function marked async. Write async in front of the function this line is in.'],
    ])('tells the real mistake of code that also has an await at its top level: %j', (code, line, message) => {
        expect(read(code)).toMatchObject({ line, message })
    })

    it('lets a number call a method after its point', () => {
        expect(() => read('let t = 1.5.toFixed(1)')).toThrow('the code has no mistake')
    })
})
