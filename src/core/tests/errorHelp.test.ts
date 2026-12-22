import { describe, expect, it } from 'vitest'
import { StepView, createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// The sentence of the step that throws one of JavaScript's own errors: JavaScript's words
// first, then what they mean in this program (stepViews/errorHelp.ts).

const thrownSentence = (code: string) => {
    const steps = runEngine(code)
    const run = createStepViews(steps, code)
    const index = steps.findIndex(step => step.bubbleUp === 'throw')
    if (index < 0) throw new Error('The program threw nothing')
    return (run.at(index) as StepView).sentence
}

const READ = (key: string) => `TypeError: Cannot read properties of undefined (reading '${key}').`
const CALL_RULE = 'Only a function can be called with ( ).'

describe('reading from undefined or null', () => {
    it.each([
        ['a variable without a value', 'let user\nlet name = user.name', `${READ('name')} user is undefined: it has no value yet. So there is nothing to read name from.`],
        ['a parameter the call gave no value', 'function greet(person) { return person.name }\ngreet()', `${READ('name')} person is undefined: the call gave no value for person. So there is nothing to read name from.`],
        ['a misspelled property', 'const user = { name: "Ana", address: { city: "Rome" } }\nconst zip = user.adress.zip', `${READ('zip')} user.adress is undefined: user has no property adress. Did you mean address? So there is nothing to read zip from.`],
        ['a property in another case', 'const user = { name: "Ana" }\nconst size = user.Name.length', `${READ('length')} user.Name is undefined: user has no property Name. Did you mean name? So there is nothing to read length from.`],
        ['a property that does not exist', 'const data = {}\ndata.items.count', `${READ('count')} data.items is undefined: data has no property items. So there is nothing to read count from.`],
        ['a loop that goes one item too far', 'const list = [1, 2, 3]\nfor (let i = 0; i <= list.length; i++) { list[i].toFixed(1) }', `${READ('toFixed')} list[i] is undefined: list has 3 items, so the last one is list[2]. So there is nothing to read toFixed from.`],
        ['the first item of an empty array', 'const users = []\nconst first = users[0].name', `${READ('name')} users[0] is undefined: users is empty. So there is nothing to read name from.`],
        ['a row past the end of a table', 'const table = [[1, 2], [3, 4]]\nconst cell = table[2][0]', `${READ('0')} table[2] is undefined: table has 2 items, so the last one is table[1]. So there is nothing to read 0 from.`],
        ['a letter past the end of a text', 'const word = "hi"\nword[5].toUpperCase()', `${READ('toUpperCase')} word[5] is undefined: word has 2 letters, so the last one is word[1]. So there is nothing to read toUpperCase from.`],
        ['a function without a return', 'function find(id) { if (id === 1) { return { id } } }\nconst name = find(2).name', `${READ('name')} find(2) gave back undefined. A function without a return gives back undefined. So there is nothing to read name from.`],
        ['this in a method of a class called on its own', 'class Box { show() { return this.x } }\nconst show = new Box().show\nshow()', `${READ('x')} this is undefined here: the function was called on its own, not as a method of an object. So there is nothing to read x from.`],
        ['this in a plain function called on its own', 'const user = { pet: { name: "Milo" }, show() { return this.pet.name } }\nconst show = user.show\nshow()', `${READ('name')} this.pet is undefined: this is the global object here, because the function was called on its own, not as a method of an object. So there is nothing to read name from.`],
        ['a getter, which is not run again to explain', 'const config = { get value() { return undefined } }\nconfig.value.x', `${READ('x')} config.value is undefined. So there is nothing to read x from.`],
        ['null', 'const user = null\nuser.name', "TypeError: Cannot read properties of null (reading 'name'). user is null. So there is nothing to read name from."],
        ['a write', 'const data = {}\ndata.items.count = 5', "TypeError: Cannot set properties of undefined (setting 'count'). data.items is undefined: data has no property items. So there is no object to put count in."],
        ['a write to null', 'const user = null\nuser.name = "Ana"', "TypeError: Cannot set properties of null (setting 'name'). user is null. So there is no object to put name in."],
    ])('%s', (_, code, sentence) => expect(thrownSentence(code)).toBe(sentence))
})

describe('calling what is not a function', () => {
    it.each([
        ['a misspelled method of a text', 'const text = "hello"\ntext.toUppercase()', `TypeError: text.toUppercase is not a function. text is "hello", a text, and has no method toUppercase. Did you mean toUpperCase? ${CALL_RULE}`],
        ['a misspelled method of an array', 'const list = [1, 2]\nlist.pusj(3)', `TypeError: list.pusj is not a function. list has no method pusj. Did you mean push? ${CALL_RULE}`],
        ['a method the object does not have', 'const user = { name: "Ana" }\nuser.greet()', `TypeError: user.greet is not a function. user has no method greet. ${CALL_RULE}`],
        ['a method of an array on a number', 'const n = 5\nn.map(x => x)', `TypeError: n.map is not a function. n is 5, a number, and has no method map. ${CALL_RULE}`],
        ['a name another language uses, on an array', 'const nums = [1, 2]\nnums.contains(2)', `TypeError: nums.contains is not a function. nums has no method contains. In JavaScript that is includes. ${CALL_RULE}`],
        ['a name another language uses, on a text', 'const name = "ana"\nname.upper()', `TypeError: name.upper is not a function. name is "ana", a text, and has no method upper. In JavaScript that is toUpperCase. ${CALL_RULE}`],
        ['a name another language uses, on a Map', 'const prices = new Map()\nprices.put("tea", 2)', `TypeError: prices.put is not a function. prices has no method put. In JavaScript that is set. ${CALL_RULE}`],
        ['a method of an array on a Set', 'const seen = new Set()\nseen.push(1)', `TypeError: seen.push is not a function. seen has no method push. In JavaScript that is add. ${CALL_RULE}`],
        ['the size of an array, called', 'const nums = [1, 2]\nnums.size()', `TypeError: nums.size is not a function. nums has no method size. The number of items is nums.length, without ( ). ${CALL_RULE}`],
        ['a method of an array on an object', 'const prices = { tea: 2 }\nprices.forEach(price => price)', `TypeError: prices.forEach is not a function. prices has no method forEach. forEach is a method of arrays, and prices is an object. Object.values(prices) gives its values as an array. ${CALL_RULE}`],
        ['a method of an array on an object of a class', 'class Cart {}\nconst cart = new Cart()\ncart.forEach(item => item)', `TypeError: cart.forEach is not a function. cart has no method forEach. ${CALL_RULE}`],
        ['a number', 'const total = 5\ntotal()', `TypeError: total is not a function. total is 5, a number, not a function. ${CALL_RULE}`],
        ['a text', 'const fn = "text"\nfn()', `TypeError: fn is not a function. fn is "text", a text, not a function. ${CALL_RULE}`],
        ['a variable without a value', 'let callback\ncallback(1)', `TypeError: callback is not a function. callback is undefined: it has no value yet. ${CALL_RULE}`],
        ['a property that holds a number', 'const user = { age: 30 }\nuser.age()', `TypeError: user.age is not a function. user.age is 30, a number, not a function. ${CALL_RULE}`],
        ['a built-in that is given no function', 'const list = [1, 2, 3]\nlist.forEach(5)', 'TypeError: number 5 is not a function. list.forEach needs a function to call, and got 5.'],
        ['new on an arrow function', 'const make = () => ({})\nnew make()', 'TypeError: make is not a constructor. make is a function. new only works on a class, or on a function written with the word function.'],
        ['a class without new', 'class Animal {}\nAnimal()', "TypeError: Class constructor Animal cannot be invoked without 'new'. A class makes an object only with new: write new Animal(...)."],
    ])('%s', (_, code, sentence) => expect(thrownSentence(code)).toBe(sentence))
})

describe('a name that does not exist', () => {
    it.each([
        ['in another case', 'const userName = "Ana"\nconsole.log(username)', 'ReferenceError: username is not defined. No variable is named username here. Did you mean userName? Upper and lower case letters count.'],
        ['one letter off', 'const total = 1\nconsole.log(totl)', 'ReferenceError: totl is not defined. No variable is named totl here. Did you mean total?'],
        ['a misspelled built-in', 'consol.log(1)', 'ReferenceError: consol is not defined. No variable is named consol here. Did you mean console?'],
        ['a built-in in another case', 'Console.log(1)', 'ReferenceError: Console is not defined. No variable is named Console here. Did you mean console? Upper and lower case letters count.'],
        ['a variable of another function', 'function make() { const secret = 1 }\nmake()\nconsole.log(secret)', 'ReferenceError: secret is not defined. No variable is named secret here. Make it first with let or const, or check the spelling.'],
        ['nothing close', 'console.log(answer)', 'ReferenceError: answer is not defined. No variable is named answer here. Make it first with let or const, or check the spelling.'],
        ['used before its line ran', 'console.log(x)\nlet x = 1', "ReferenceError: Cannot access 'x' before initialization. x is made with let, const or class on a line that has not run yet. Until that line runs, x cannot be used."],
    ])('%s', (_, code, sentence) => expect(thrownSentence(code)).toBe(sentence))
})

describe('a name of the browser or of Node.js', () => {
    it.each([
        ['the page', 'document.getElementById("app")', 'ReferenceError: document is not defined. document belongs to a web page in a browser. This simulator runs JavaScript on its own, with no page around it, so document is not there.'],
        ['a request', 'fetch("/users")', 'ReferenceError: fetch is not defined. fetch belongs to a web page in a browser. This simulator runs JavaScript on its own, with no page around it, so fetch is not there.'],
        ['require', 'const fs = require("fs")', 'ReferenceError: require is not defined. require belongs to Node.js, a program that runs JavaScript outside the browser. This simulator does not have it.'],
    ])('%s', (_, code, sentence) => {
        expect(thrownSentence(code)).toBe(sentence)
    })

    it('a variable of the program with such a name is a variable', () => {
        expect(thrownSentence('const windows = 2\nwindow.open()')).toContain('window belongs to a web page')
        expect(thrownSentence('const documents = []\ndocumentz.push(1)')).toContain('Did you mean documents?')
    })
})

describe('other errors of JavaScript', () => {
    it.each([
        ['for...of on an object', 'const obj = { a: 1 }\nfor (const item of obj) {}', 'TypeError: obj is not iterable. Only a list of items can be gone through one by one: an array, a text, a Map or a Set. For the properties of an object, use Object.keys(object).'],
        ['a new value for a const', 'const max = 3\nmax = 5', 'TypeError: Assignment to constant variable. max was made with const, so it keeps its first value for good. Make it with let if it must change.'],
        ['a for loop that counts with const', 'for (const i = 0; i < 2; i++) {}', 'TypeError: Assignment to constant variable. i was made with const, so it keeps its first value for good. Make it with let if it must change.'],
        ['a const in a pattern', 'const a = 1\n;[a] = [2]', 'TypeError: Assignment to constant variable. A variable made with const keeps its first value for good. Make it with let if it must change.'],
        ['reduce on an empty array', '[].reduce((a, b) => a + b)', 'TypeError: Reduce of empty array with no initial value. reduce starts from the first item, and this array has none. Give it a value to start from: reduce(fn, 0).'],
        ['JSON that is not JSON', 'JSON.parse("{name: 1}")', /^SyntaxError: .+ JSON\.parse got a text that is not JSON\. In JSON, names and texts are in double quotes, and no comma comes after the last item\.$/],
        ['a write to a frozen object', '"use strict"\nconst point = Object.freeze({ x: 1 })\npoint.x = 2', /^TypeError: Cannot assign to read only property 'x' of .+\. x is locked: the object is frozen, or the property is read-only\. It keeps the value it has\.$/],
        ['this before super()', 'class A {}\nclass B extends A { constructor() { this.y = 2; super() } }\nnew B()', /A class that extends another has no this until its constructor has called super\(\.\.\.\)\. Call super\(\.\.\.\) first\.$/],
        ['a bigint with a number', '10n + 1', 'TypeError: Cannot mix BigInt and other types, use explicit conversions. A bigint (like 10n) and a number cannot be in one calculation. Turn one into the other first, with BigInt(n) or Number(big).'],
        ['a function that calls itself without end', 'function again() { return again() }\nagain()', 'RangeError: Maximum call stack size exceeded. Too many calls wait inside each other, and there is no room for one more. Does a function here call itself without ever stopping?'],
        ['instanceof with a number', 'null instanceof 5', "TypeError: Right-hand side of 'instanceof' is not an object. instanceof asks whether an object was made by a class, so its right side must be a class or a function."],
    ])('%s', (_, code, sentence) => {
        if (typeof sentence === 'string') expect(thrownSentence(code)).toBe(sentence)
        else expect(thrownSentence(code)).toMatch(sentence)
    })

    it('says only that the code stops when it has no help for an error', () => {
        expect(thrownSentence('structuredClone(() => 1)')).toMatch(/^DataCloneError: .+ could not be cloned\. The code stops here\.$/)
    })

    it('leaves an error the program throws itself as it is', () => {
        expect(thrownSentence('throw new TypeError("x is not a function")')).toBe('The error is thrown. The code stops here and looks for a catch.')
    })
})
