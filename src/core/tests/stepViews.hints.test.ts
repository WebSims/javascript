import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// A mistake that throws no error shows as a wrong value some lines later. The sentence of the
// step where it happens says the rule behind it, so the learner sees the cause, not only the value.

const sentencesOf = (code: string) => buildStepViews(runEngine(code), code).map(view => view.sentence)

describe('a function without a return', () => {
    it('says why its answer is undefined, where the line needs the answer', () => {
        const sentences = sentencesOf('function add(a, b) {\n  a + b\n}\nconst sum = add(2, 3)\n')
        expect(sentences).toContain('The add(2, 3) card is finished.')
        expect(sentences).toContain('add(2, 3) gives undefined, because add has no return.')
        expect(sentences).toContain('sum now holds undefined.')
    })

    it('says so inside a longer line too, and then why the sum is NaN', () => {
        const sentences = sentencesOf('function area(w, h) {\n  const result = w * h\n}\nconsole.log(area(2, 3) + 1)\n')
        expect(sentences).toContain('area(2, 3) gives undefined, because area has no return.')
        expect(sentences).toContain('undefined + 1 is NaN: undefined is not a number.')
    })

    it('names the method of an object', () => {
        const sentences = sentencesOf('const cart = { total() { 5 } }\nconst due = cart.total()\n')
        expect(sentences).toContain('cart.total() gives undefined, because total has no return.')
    })

    it('is no mistake for a call on a line of its own: it is done, and gives nothing back', () => {
        const sentences = sentencesOf('function greet(name) {\n  console.log("hi " + name)\n}\ngreet("Ana")\n')
        expect(sentences).toContain('Back in the main program: greet("Ana") is done. It gives nothing back.')
        expect(sentences.join(' ')).not.toContain('undefined')
    })

    it('says nothing new for a return, with or without a value', () => {
        const sentences = sentencesOf('function one() {\n  return 1\n}\nfunction none() {\n  return\n}\nconst a = one()\nconst b = none()\n')
        expect(sentences).toContain('Back in the main program: one() is replaced by its answer, 1.')
        expect(sentences).toContain('Back in the main program: none() is replaced by its answer, undefined.')
    })

    it('does not carry over to a later call that does return', () => {
        const sentences = sentencesOf('function log() {\n  console.log("x")\n}\nfunction pick() {\n  return undefined\n}\nlog()\nconst p = pick()\n')
        expect(sentences).toContain('Back in the main program: log() is done. It gives nothing back.')
        expect(sentences).toContain('Back in the main program: pick() is replaced by its answer, undefined.')
    })

    it('tells map and filter that they get undefined', () => {
        const sentences = sentencesOf('const nums = [1, 2]\nconst doubled = nums.map(x => { x * 2 })\nconst big = nums.filter(function (x) { x > 1 })\n')
        expect(sentences).toContain('The function(1) card is finished. It has no return, so map gets undefined.')
        expect(sentences).toContain('The function(2) card is finished. It has no return, so filter gets undefined.')
    })

    it('leaves forEach alone, and an arrow without { }', () => {
        const sentences = sentencesOf('const nums = [1]\nnums.forEach(x => { x * 2 })\nconst same = nums.map(x => undefined)\nconst twice = nums.map(x => x * 2)\n')
        expect(sentences).toContain('The function(1) card is finished. Its answer, undefined, goes back to forEach.')
        expect(sentences).toContain('The function(1) card is finished. Its answer, undefined, goes back to map.')
        expect(sentences).toContain('The function(1) card is finished. Its answer, 2, goes back to map.')
    })
})

describe('a property the value does not have', () => {
    it('offers the name that is one or two letters off', () => {
        const sentences = sentencesOf('const list = [1, 2, 3]\nconst user = { name: "Ana", age: 30 }\nconst text = "hello"\nconsole.log(list.lenght, user.nmae, text.lenght)\n')
        expect(sentences).toContain('list.lenght is undefined: the array has no lenght. Did you mean length?')
        expect(sentences).toContain('user.nmae is undefined: the object has no nmae. Did you mean name?')
        expect(sentences).toContain('text.lenght is undefined: a text has no lenght. Did you mean length?')
    })

    it('offers nothing when no name is close', () => {
        const sentences = sentencesOf('const user = { name: "Ana" }\nconst text = "hello"\nconsole.log(user.email, text.size, text[9])\n')
        expect(sentences).toContain('user.email is undefined: the object has no email.')
        expect(sentences).toContain('text.size is undefined: a text has no size.')
        expect(sentences).toContain('text[9] is undefined.')
    })
})

describe('one = where a test is meant', () => {
    it('warns before the if, in place of the question', () => {
        const sentences = sentencesOf('let count = 5\nif (count = 0) {\n  console.log("zero")\n}\n')
        expect(sentences).toContain('Next: check the if. Careful: one = puts 0 in count. To compare, write ===.')
        expect(sentences).toContain('count now holds 0. That counts as false. Skip the code inside the if.')
    })

    it('warns at the test of a loop', () => {
        const sentences = sentencesOf('let n = 3\nwhile (n = 1) {\n  break\n}\n')
        expect(sentences).toContain('The loop checks its test. Careful: one = puts 1 in n. To compare, write ===.')
    })

    it('does not warn when a value is fetched in the test on purpose', () => {
        const sentences = sentencesOf('const list = [1]\nlet item\nwhile (item = list.pop()) {\n  console.log(item)\n}\nif (item === undefined) {}\n')
        expect(sentences.join(' ')).not.toContain('Careful')
        expect(sentences).toContain('Next: check the if. Is item === undefined?')
    })
})

describe('an operator between two types', () => {
    // the sentence of the first operator of the program
    const first = (code: string) => sentencesOf(code).find(sentence => /^Is .*\?/.test(sentence) || /^\S+ [-+*/%]+ \S+ is /.test(sentence))

    it('says that === never holds between two types', () => {
        const sentences = sentencesOf('const age = "18"\nif (age === 18) {\n  console.log("adult")\n}\nconst other = age !== 18\n')
        expect(sentences).toContain('Is "18" equal to 18? No: a text is never === a number. Skip the code inside the if.')
        expect(sentences).toContain('Is "18" not equal to 18? Yes: a text is never === a number.')
        expect(first('null === undefined')).toBe('Is null equal to undefined? No: null is never === undefined.')
    })

    it('says nothing more for two values of one type', () => {
        expect(first('const a = 2 === 3')).toBe('Is 2 equal to 3? No, so it is false.')
        expect(first('const a = "a" === "a"')).toBe('Is "a" equal to "a"? Yes, so it is true.')
        expect(first('const a = 1 < 2')).toBe('Is 1 less than 2? Yes, so it is true.')
    })

    it('says that two arrays or objects that look the same are still two', () => {
        const sentences = sentencesOf('const a = [1]\nconst b = [1]\nconst c = a\nconsole.log(a === b, a === c, {} == {})\n')
        expect(sentences).toContain('Is a equal to b? No: two different arrays, even if they look the same.')
        expect(sentences).toContain('Is a equal to c? Yes, so it is true.')
        expect(sentences).toContain('Is {} equal to {}? No: two different objects, even if they look the same.')
    })

    it('says that == turns a text into a number', () => {
        expect(first('const a = 5 == "5"')).toBe('Is 5 equal to "5"? Yes: == turns the text into a number first.')
        expect(first('const a = 5 == "6"')).toBe('Is 5 equal to "6"? No, so it is false.')
    })

    it('says that + joins a number and a text that reads like a number', () => {
        expect(first('const a = 1 + "2"')).toBe('1 + "2" is "12": "2" is a text, so + joins the two.')
        const sentences = sentencesOf('let total = 0\ntotal += "3"\ntotal += 4\n')
        expect(sentences).toContain('0 + "3" is "03": "3" is a text, so + joins the two. total now holds "03".')
        expect(sentences).toContain('"03" + 4 is "034": "03" is a text, so + joins the two. total now holds "034".')
    })

    it('says nothing more where a text is joined on purpose', () => {
        expect(sentencesOf('const a = "Total: " + 5')).toContain('"Total: " + 5 is "Total: 5".')
        expect(first('const a = "a" + "b"')).toBe('"a" + "b" is "ab".')
        expect(sentencesOf('let line = "n = "\nline += 4\n')).toContain('line += 4 means line = line + 4. "n = " + 4 is "n = 4", so line now holds "n = 4".')
    })

    it('says why a sum is NaN', () => {
        expect(first('let x\nconst a = x + 1')).toBe('undefined + 1 is NaN: undefined is not a number.')
        expect(first('const a = "abc" * 2')).toBe('"abc" * 2 is NaN: "abc" is not a number.')
        expect(first('const a = "3" * 2')).toBe('"3" * 2 is 6.')
        expect(first('const a = NaN + 1')).toBe('NaN + 1 is NaN.')
    })

    it('says that two texts are compared letter by letter', () => {
        expect(first('const a = "10" < "9"')).toBe('Is "10" less than "9"? Yes: texts are compared letter by letter.')
        expect(first('const a = "b" < "a"')).toBe('Is "b" less than "a"? No, so it is false.')
        expect(first('const a = "10" < 9')).toBe('Is "10" less than 9? No, so it is false.')
    })
})
