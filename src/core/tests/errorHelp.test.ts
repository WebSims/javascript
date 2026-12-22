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
        ['a property in another case', 'const user = { name: "Ana" }\nconst size = user.Name.length', `${READ('length')} user.Name is undefined: user has no property Name. Did you mean name? Upper and lower case letters count. So there is nothing to read length from.`],
        ['a property that does not exist', 'const data = {}\ndata.items.count', `${READ('count')} data.items is undefined: data has no property items. So there is nothing to read count from.`],
        ['a loop that goes one item too far', 'const list = [1, 2, 3]\nfor (let i = 0; i <= list.length; i++) { list[i].toFixed(1) }', `${READ('toFixed')} list[i] is undefined: list has 3 items, so the last one is list[2]. So there is nothing to read toFixed from.`],
        ['the first item of an empty array', 'const users = []\nconst first = users[0].name', `${READ('name')} users[0] is undefined: users is empty. So there is nothing to read name from.`],
        ['a row past the end of a table', 'const table = [[1, 2], [3, 4]]\nconst cell = table[2][0]', `${READ('0')} table[2] is undefined: table has 2 items, so the last one is table[1]. So there is nothing to read 0 from.`],
        ['a letter past the end of a text', 'const word = "hi"\nword[5].toUpperCase()', `${READ('toUpperCase')} word[5] is undefined: word has 2 letters, so the last one is word[1]. So there is nothing to read toUpperCase from.`],
        ['a find that found nothing', 'const users = [{ id: 1 }]\nconst found = users.find(user => user.id === 9)\nconsole.log(found.id)', `${READ('id')} found is undefined: users.find(...) gave that back, because no item passed the test. So there is nothing to read id from.`],
        ['a find on a written array', 'let best = [3].find(n => n > 5)\nbest.toFixed(1)', `${READ('toFixed')} best is undefined: [3].find(...) gave that back, because no item passed the test. So there is nothing to read toFixed from.`],
        ['a name that got another value later', 'let best = [3].find(n => n > 5)\nbest = undefined\nbest.toFixed(1)', `${READ('toFixed')} best is undefined: it has no value yet. So there is nothing to read toFixed from.`],
        ['a name made by a function without a return', 'function getUser(id) { const user = { id } }\nconst user = getUser(2)\nuser.id', `${READ('id')} user is undefined: it has no value yet. So there is nothing to read id from.`],
        ['a read that found nothing, kept', 'const list = [1]\nconst last = list[3]\nlast.toFixed(1)', `${READ('toFixed')} last is undefined: it got that from list[3]. So there is nothing to read toFixed from.`],
        ['a call of a function without a return, kept', 'function load(id) { const item = { id } }\nconst loaded = load(2)\nloaded.id', `${READ('id')} loaded is undefined: load(...) gave that back. A function without a return gives back undefined. So there is nothing to read id from.`],
        ['a key the Map does not have', 'const ages = new Map()\nages.get("Ana").toFixed(1)', `${READ('toFixed')} ages.get("Ana") gave back undefined: the Map has no such key. So there is nothing to read toFixed from.`],
        ['the answer of forEach', 'const list = [1, 2]\nlist.forEach(n => n).length', `${READ('length')} list.forEach(n => n) gave back undefined: forEach gives nothing back. So there is nothing to read length from.`],
        ['pop of an empty array', '[].pop().name', `${READ('name')} [].pop() gave back undefined: the array was empty. So there is nothing to read name from.`],
        ['a match that found nothing', 'const found = "abc".match(/x/)\nfound[0]', `TypeError: Cannot read properties of null (reading '0'). found is null: "abc".match(...) gave that back, because nothing in the text matched. So there is nothing to read 0 from.`],
        ['the length of an object', 'const items = { a: 1 }\nitems.length.toFixed()', `${READ('toFixed')} items.length is undefined: an object has no length. Object.keys(items).length counts its properties. So there is nothing to read toFixed from.`],
        ['a property of a number', 'const n = 5\nn.length.x', `${READ('x')} n.length is undefined: n is 5, a number, and has no length. So there is nothing to read x from.`],
        ['a place that is NaN', 'const list = [1, 2, 3]\nconst last = list.lenght - 1\nlist[last].toFixed(1)', `${READ('toFixed')} list[last] is undefined: last is NaN, and nothing in list has that place. So there is nothing to read toFixed from.`],
        ['a place that is undefined', 'const list = [1, 2, 3]\nlet i\nlist[i].toFixed(1)', `${READ('toFixed')} list[i] is undefined: i is undefined, and nothing in list has that place. So there is nothing to read toFixed from.`],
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
        ['an input that got the answer of a call', 'function apply(fn, value) { return fn(value) }\nconst twice = n => n * 2\napply(twice(5), 5)', 'TypeError: fn is not a function. fn is 10, a number, not a function. The call gave it twice(5): that is the answer of twice, not twice itself. To pass the function, write twice without ( ).'],
        ['an input that got a plain value', 'function apply(fn, value) { return fn(value) }\napply(10, 5)', `TypeError: fn is not a function. fn is 10, a number, not a function. ${CALL_RULE}`],
        ['a misspelled method of a text', 'const text = "hello"\ntext.toUppercase()', `TypeError: text.toUppercase is not a function. text is "hello", a text, and has no method toUppercase. Did you mean toUpperCase? Upper and lower case letters count. ${CALL_RULE}`],
        ['a misspelled method of an array', 'const list = [1, 2]\nlist.pusj(3)', `TypeError: list.pusj is not a function. list has no method pusj. Did you mean push? ${CALL_RULE}`],
        ['a method the object does not have', 'const user = { name: "Ana" }\nuser.greet()', `TypeError: user.greet is not a function. user has no method greet. ${CALL_RULE}`],
        ['a method of an array on a number', 'const n = 5\nn.map(x => x)', `TypeError: n.map is not a function. n is 5, a number, and has no method map. map is a method of arrays. ${CALL_RULE}`],
        ['a name another language uses, on an array', 'const nums = [1, 2]\nnums.contains(2)', `TypeError: nums.contains is not a function. nums has no method contains. In JavaScript that is includes. ${CALL_RULE}`],
        ['a name another language uses, on a text', 'const name = "ana"\nname.upper()', `TypeError: name.upper is not a function. name is "ana", a text, and has no method upper. In JavaScript that is toUpperCase. ${CALL_RULE}`],
        ['a name another language uses, on a Map', 'const prices = new Map()\nprices.put("tea", 2)', `TypeError: prices.put is not a function. prices has no method put. In JavaScript that is set. ${CALL_RULE}`],
        ['a method of an array on a Set', 'const seen = new Set()\nseen.push(1)', `TypeError: seen.push is not a function. seen has no method push. In JavaScript that is add. ${CALL_RULE}`],
        ['the size of an array, called', 'const nums = [1, 2]\nnums.size()', `TypeError: nums.size is not a function. nums has no method size. The number of items is nums.length, without ( ). ${CALL_RULE}`],
        ['a method of an array on an object', 'const prices = { tea: 2 }\nprices.forEach(price => price)', `TypeError: prices.forEach is not a function. prices has no method forEach. forEach is a method of arrays, and prices is an object. Object.values(prices) gives its values as an array. ${CALL_RULE}`],
        ['a method of an array on an object of a class', 'class Cart {}\nconst cart = new Cart()\ncart.forEach(item => item)', `TypeError: cart.forEach is not a function. cart has no method forEach. forEach is a method of arrays. ${CALL_RULE}`],
        ['a number', 'const total = 5\ntotal()', `TypeError: total is not a function. total is 5, a number, not a function. ${CALL_RULE}`],
        ['a text', 'const fn = "text"\nfn()', `TypeError: fn is not a function. fn is "text", a text, not a function. ${CALL_RULE}`],
        ['a variable without a value', 'let callback\ncallback(1)', `TypeError: callback is not a function. callback is undefined: it has no value yet. ${CALL_RULE}`],
        ['a property that holds a number', 'const user = { age: 30 }\nuser.age(1)', `TypeError: user.age is not a function. user.age is 30, a number, not a function. ${CALL_RULE}`],
        ['a property called with ( )', 'const name = "Ana"\nname.length()', 'TypeError: name.length is not a function. name.length is 3, a number, not a function. Write name.length without ( ).'],
        ['a method of JavaScript in another case', 'console.Log(1)', `TypeError: console.Log is not a function. console has no method Log. Did you mean log? Upper and lower case letters count. ${CALL_RULE}`],
        ['a misspelled method of JavaScript', 'Object.key({ a: 1 })', `TypeError: Object.key is not a function. Object has no method key. Did you mean keys? ${CALL_RULE}`],
        ['a method of numbers on a text', 'const age = "30"\nage.toFixed(1)', `TypeError: age.toFixed is not a function. age is "30", a text, and has no method toFixed. toFixed is a method of numbers. Number(age) gives the number in the text. ${CALL_RULE}`],
        ['a method of texts on a number', 'const id = 5\nid.padStart(3)', `TypeError: id.padStart is not a function. id is 5, a number, and has no method padStart. padStart is a method of texts. String(id) turns the number into a text. ${CALL_RULE}`],
        ['a method of arrays on a text', 'const word = "abc"\nword.reverse()', `TypeError: word.reverse is not a function. word is "abc", a text, and has no method reverse. reverse is a method of arrays. ${CALL_RULE}`],
        ['a built-in that is given no function', 'const list = [1, 2, 3]\nlist.forEach(5)', 'TypeError: number 5 is not a function. list.forEach needs a function to call, and got 5.'],
        ['new on an arrow function', 'const make = () => ({})\nnew make()', 'TypeError: make is not a constructor. make is a function. new only works on a class, or on a function written with the word function.'],
        ['a class without new', 'class Animal {}\nAnimal()', "TypeError: Class constructor Animal cannot be invoked without 'new'. A class makes an object only with new: write new Animal(...)."],
        ['a getter that is called', 'class Temp {\n  constructor(c) { this.c = c }\n  get f() { return this.c + 1 }\n}\nconst t = new Temp(10)\nt.f()', 'TypeError: t.f is not a function. f is a getter: reading t.f gives its value, 11. A getter is read, not called. Write t.f without ( ).'],
        ['a static method called on an object', 'class User {\n  static create() { return new User() }\n}\nconst u = new User()\nu.create()', 'TypeError: u.create is not a function. u has no method create. create is a static method: it belongs to the class User, not to the objects it makes. Write User.create(...).'],
        ['a method of the objects called on the class', 'class User {\n  greet() { return "hi" }\n}\nUser.greet()', 'TypeError: User.greet is not a function. User has no method greet. greet is a method of the objects that User makes, not of the class itself. Make an object first: new User(...).greet().'],
    ])('%s', (_, code, sentence) => expect(thrownSentence(code)).toBe(sentence))
})

describe('a name that does not exist', () => {
    it.each([
        ['in another case', 'const userName = "Ana"\nconsole.log(username)', 'ReferenceError: username is not defined. No variable is named username here. Did you mean userName? Upper and lower case letters count.'],
        ['one letter off', 'const total = 1\nconsole.log(totl)', 'ReferenceError: totl is not defined. No variable is named totl here. Did you mean total?'],
        ['a misspelled built-in', 'consol.log(1)', 'ReferenceError: consol is not defined. No variable is named consol here. Did you mean console?'],
        ['a built-in in another case', 'Console.log(1)', 'ReferenceError: Console is not defined. No variable is named Console here. Did you mean console? Upper and lower case letters count.'],
        ['a variable of another function', 'function make() { const secret = 1 }\nmake()\nconsole.log(secret)', 'ReferenceError: secret is not defined. secret is made inside a function or { }, and lives only there. Here, no variable has that name.'],
        ['a variable of a block', 'if (true) { let seen = 1 }\nconsole.log(seen)', 'ReferenceError: seen is not defined. seen is made inside a function or { }, and lives only there. Here, no variable has that name.'],
        ['a word alone where a value goes', 'console.log(answer)', 'ReferenceError: answer is not defined. No variable is named answer here. For a text, write "answer" in quotes. For a variable, make it first with let or const.'],
        ['a word alone at the end of a line', 'const color = red\nconsole.log(color)', 'ReferenceError: red is not defined. No variable is named red here. For a text, write "red" in quotes. For a variable, make it first with let or const.'],
        ['a name in a calculation', 'const total = price * 2', 'ReferenceError: price is not defined. No variable is named price here. Make it first with let or const, or check the spelling.'],
        ['a function that does not exist', 'greet("Ana")', 'ReferenceError: greet is not defined. No function is named greet here. Make it first with function greet() { }, or check the spelling.'],
        ['a class that does not exist', 'new Robot()', 'ReferenceError: Robot is not defined. No class is named Robot here. Make it first with class Robot { }, or check the spelling.'],
        ['two short names', 'const x = 1\nconsole.log(y + 1)', 'ReferenceError: y is not defined. No variable is named y here. Make it first with let or const, or check the spelling.'],
        ['print of another language', 'print("hi")', 'ReferenceError: print is not defined. JavaScript has no print. To print on the screen, write console.log(...).'],
        ['input of another language', 'const age = input("Age?")', 'ReferenceError: input is not defined. JavaScript has no input. To ask for a text, write prompt(...).'],
        ['len of another language', 'const n = len([1, 2])', 'ReferenceError: len is not defined. JavaScript has no len. The number of items is a property: write list.length.'],
        ['True with a capital letter', 'let ok = True', 'ReferenceError: True is not defined. JavaScript writes true in small letters only.'],
        ['None of another language', 'let v = None', 'ReferenceError: None is not defined. None is not a word of JavaScript. For "no value", write null.'],
        ['println of Java', 'System.out.println("hi")', 'ReferenceError: System is not defined. System.out.println is Java. In JavaScript, write console.log(...).'],
        ['a function of Math without Math', 'const n = floor(2.5)', 'ReferenceError: floor is not defined. floor belongs to Math: write Math.floor(...).'],
        ['a number of Math without Math', 'const c = PI * 2', 'ReferenceError: PI is not defined. PI belongs to Math: write Math.PI.'],
        ['log without console', 'log("hi")', 'ReferenceError: log is not defined. log belongs to console: write console.log(...).'],
        ['a method of an array without the array', 'const list = [1]\npush(2)', 'ReferenceError: push is not defined. push is a method of an array. Write it after the array and a dot, like list.push(...).'],
        ['a method of a text without the text', 'const name = "ana"\nconsole.log(toUpperCase(name))', 'ReferenceError: toUpperCase is not defined. toUpperCase is a method of a text. Write it after the text and a dot, like name.toUpperCase(...).'],
        ['length without its array', 'const list = [1]\nconsole.log(length)', 'ReferenceError: length is not defined. length is a property of an array or a text. Write it after one and a dot, like list.length.'],
        ['a name every object has', 'console.log(constructor)', 'ReferenceError: constructor is not defined. No variable is named constructor here. For a text, write "constructor" in quotes. For a variable, make it first with let or const.'],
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
        ['a function that calls itself without end', 'function again() { return again() }\nagain()', 'RangeError: Maximum call stack size exceeded. Too many calls wait inside each other, and there is no room for one more. again calls itself every time it runs, and nothing stops it. It needs a case that ends without a new call: an if with a return, before the call.'],
        ['a date that is no real moment', 'new Date("soon").toISOString()', 'RangeError: Invalid time value. This date is not a real moment: JavaScript could not read what it was made from. A date is made like new Date("2024-03-10").'],
        ['a formatter without Intl in front', 'const money = new NumberFormat("en-US")', 'ReferenceError: NumberFormat is not defined. NumberFormat belongs to Intl: write Intl.NumberFormat(...).'],
        ['a formatter without new', 'const list = Intl.ListFormat("en")', "TypeError: Constructor Intl.ListFormat requires 'new'. A formatter is made with new: write new Intl.ListFormat(...)."],
        ['money without a currency', 'new Intl.NumberFormat("en-US", { style: "currency" })', 'TypeError: Currency code is required with currency style. The style "currency" needs to know which money. Add it to the options, like currency: "USD".'],
        ['an option with a value it does not know', 'new Intl.NumberFormat("en-US", { style: "money" })', 'RangeError: Value money out of range for Intl.NumberFormat options property style. The option style does not know "money". It can be "decimal", "currency", "percent" or "unit".'],
        ['a currency by its word', 'new Intl.NumberFormat("en-US", { style: "currency", currency: "dollars" })', /^RangeError: Invalid currency code.+ A currency is written with its three letters, like "USD", "EUR" or "JPY"\.$/],
        ['a time zone by a city alone', 'new Intl.DateTimeFormat("en-US", { timeZone: "Paris" })', /^RangeError: Invalid time zone.+ A time zone is written like "UTC" or "Europe\/Paris"\.$/],
        ['a misspelled formatter method', 'const money = new Intl.NumberFormat("en-US")\nmoney.fromat(5)', `TypeError: money.fromat is not a function. money has no method fromat. Did you mean format? ${CALL_RULE}`],
        ['a loop over a promise', 'async function load() { return [1, 2] }\nconst items = load()\nfor (const item of items) console.log(item)', 'TypeError: items is not iterable. items is a promise, not the value in it. To take the value out, write await load().'],
        ['a spread of a call that gives a promise', 'async function load() { return [1, 2] }\nconst all = [...load()]', 'TypeError: load(...) is not iterable. load() gave a promise, not the value in it. To take the value out, write await load().'],
        ['values taken out of a promise', 'const wait = Promise.resolve([1, 2])\nconst [first] = wait', 'TypeError: [object Promise] is not iterable. This is a promise, not the value in it. To take the value out, write await in front of it.'],
        ['an array method on a promise', 'async function load() { return [1, 2] }\nconst items = load()\nitems.map(n => n * 2)', 'TypeError: items.map is not a function. items is a promise, not the value in it. To take the value out, write await load(). A promise has no method map.'],
        ['an array method on a call that gives a promise', 'async function load() { return [1, 2] }\nload().map(n => n * 2)', 'TypeError: load(...).map is not a function. load() gave a promise, not the value in it. To take the value out, write await load(). A promise has no method map.'],
        ['an array method on what then gives', 'const p = Promise.resolve([1])\np.then(list => list).map(n => n)', 'TypeError: p.then(...).map is not a function. p.then(list => list) gave a promise, not the value in it. To take the value out, write await p.then(list => list). A promise has no method map.'],
        ['a property two levels into a promise', 'async function getUser() { return { address: { city: "Rome" } } }\nconst user = getUser()\nuser.address.city', `${READ('city')} user.address is undefined: user is a promise, not the value in it. To take the value out, write await getUser(). So there is nothing to read city from.`],
        ['a promise in a function that is not async', 'async function getUser() { return { name: "Ana" } }\nfunction show() {\n  const user = getUser()\n  return user.name.length\n}\nshow()', `${READ('length')} user.name is undefined: user is a promise, not the value in it. To take the value out, write await getUser(), and mark this function async. So there is nothing to read length from.`],
        ['a call given to a timer in place of the function', 'function greet() { console.log("hi") }\nsetTimeout(greet(), 1000)', 'TypeError: The "callback" argument must be of type function. Received undefined. greet() was called right here, and setTimeout got its answer, undefined. To hand over the function itself, write greet without ( ).'],
        ['a call with values given to a timer', 'function greet(name) { console.log(name) }\nsetInterval(greet("Ana"), 1000)', 'TypeError: The "callback" argument must be of type function. Received undefined. greet("Ana") was called right here, and setInterval got its answer, undefined. To hand over the function itself, write () => greet("Ana").'],
        ['a call given to forEach', 'function show(n) { console.log(n) }\nconst nums = [1, 2]\nnums.forEach(show())', 'TypeError: undefined is not a function. show() was called right here, and nums.forEach got its answer, undefined. To hand over the function itself, write show without ( ).'],
        ['a call given to map of an array written out', 'const double = n => n * 2\nconst out = [1, 2].map(double(2))', 'TypeError: number 4 is not a function. double(2) was called right here, and [1, 2].map got its answer, 4. To hand over the function itself, write () => double(2).'],
        ['a call of a built-in given to forEach', 'const m = new Map([[1, 2]])\nm.forEach(console.log())', 'TypeError: undefined is not a function. console.log() was called right here, and m.forEach got its answer, undefined. To hand over the function itself, write console.log without ( ).'],
        ['a number given to map', '[1, 2].map(5)', 'TypeError: number 5 is not a function. [1, 2].map needs a function to call, and got 5.'],
        ['a test given to filter', 'const nums = [3, 1]\nnums.filter(nums.length > 1)', 'TypeError: boolean true is not a function. nums.filter needs a function to call, and got true.'],
        ['a text given to a timer', 'const cb = "done"\nsetTimeout(cb, 10)', 'TypeError: The "callback" argument must be of type function. Received string "done". setTimeout needs a function to call, and got "done".'],
        ['a promise made without a function', 'const wait = new Promise()', 'TypeError: Promise resolver undefined is not a function. new Promise needs a function to run: new Promise((resolve, reject) => { ... }).'],
        ['a word given to sort', 'const nums = [3, 1]\nnums.sort("desc")', 'TypeError: The comparison function must be either a function or undefined. sort takes a function that compares two items, like (a, b) => a - b. Without one it sorts as texts.'],
        ['a call given to sort', 'function compare(a, b) { return a - b }\n[3, 1].sort(compare())', 'TypeError: The comparison function must be either a function or undefined. compare() was called right here, and [3, 1].sort got its answer. To hand over the function itself, write compare without ( ).'],
        ['JSON of an object that links to itself', 'const a = {}\na.self = a\nJSON.stringify(a)', /^TypeError: Converting circular structure to JSON.* An object in it links back to itself, so writing it all out would never end\. JSON holds values inside values, but no link that goes round in a circle\.$/s],
        ['a pattern that is not complete', 'const find = new RegExp("(")', /^SyntaxError: Invalid regular expression: .+ The pattern is not complete, or a sign stands where it has no meaning\. Every \( and \[ needs its partner, and a sign like \( \+ \* \? that is meant as itself needs a \\ in front\.$/],
        ['instanceof with a number', 'null instanceof 5', "TypeError: Right-hand side of 'instanceof' is not an object. instanceof asks whether an object was made by a class, so its right side must be a class or a function."],
    ])('%s', (_, code, sentence) => {
        if (typeof sentence === 'string') expect(thrownSentence(code)).toBe(sentence)
        else expect(thrownSentence(code)).toMatch(sentence)
    })

    it.each([
        ['a property read without this in a method', 'class User {\n  constructor(name) {\n    this.name = name\n  }\n  greet() {\n    return "Hi " + name\n  }\n}\nnew User("Ana").greet()', 'ReferenceError: name is not defined. name is a property of the object, not a variable. Inside a method, write this.name.'],
        ['a method called without this', 'class User {\n  hello() {\n    return "Hi"\n  }\n  greet() {\n    return hello() + "!"\n  }\n}\nnew User().greet()', 'ReferenceError: hello is not defined. hello is a method of the object, not a function on its own. Inside a method, write this.hello(...).'],
        ['a property made without this in a constructor', 'class Counter {\n  constructor() {\n    count = 0\n  }\n}\nnew Counter()', 'ReferenceError: count is not defined. No variable is named count here. To give the object a property, write this.count = 0.'],
        ['a property read without this in a method of a written object', 'const cat = {\n  name: "Tom",\n  speak() {\n    return name + " says meow"\n  }\n}\ncat.speak()', 'ReferenceError: name is not defined. name is a property of the object, not a variable. Inside a method, write this.name.'],
        ['a name that no object has, in a method', 'class User {\n  greet() {\n    return nmae\n  }\n}\nnew User().greet()', 'ReferenceError: nmae is not defined. No variable is named nmae here. Make it first with let or const, or check the spelling.'],
        ['a method on the number a call gave back', 'const nums = [1, 2]\nnums.push(3).push(4)', `TypeError: nums.push(...).push is not a function. nums.push(3) is 3, a number, and has no method push. push is a method of arrays. ${CALL_RULE}`],
        ['a method on the text a call gave back', 'const total = 5\ntotal.toFixed(2).push(1)', `TypeError: total.toFixed(...).push is not a function. total.toFixed(2) is "5.00", a text, and has no method push. push is a method of arrays. ${CALL_RULE}`],
        ['a misspelled method on the array a call gave back', 'const nums = [3, 1, 2]\nnums.slice(1).sortt()', `TypeError: nums.slice(...).sortt is not a function. nums.slice(1) has no method sortt. Did you mean sort? ${CALL_RULE}`],
        ['a parameter that takes values out, and a call without a value', 'function show({ name }) {\n  console.log(name)\n}\nshow()', "TypeError: Cannot destructure property 'name' of 'undefined' as it is undefined. The call gave no value for the parameter { name }, so there is no object to take values out of."],
        ['a parameter that takes values out, and a call that gives null', 'function show({ name }, { age }) {\n  console.log(name)\n}\nshow({}, null)', "TypeError: Cannot destructure property 'age' of 'null' as it is null. The call gave null for the parameter { age }, so there is no object to take values out of."],
        ['values taken out of undefined on a line of its own', 'const { b } = undefined', "TypeError: Cannot destructure property 'b' of 'undefined' as it is undefined. Taking values out with { } or [ ] needs an object or an array on the right side. Here it is undefined or null."],
    ])('names the object or the call behind %s', (_, code, sentence) => {
        expect(thrownSentence(code)).toBe(sentence)
    })

    it('says only that the code stops when it has no help for an error', () => {
        expect(thrownSentence('structuredClone(() => 1)')).toMatch(/^DataCloneError: .+ could not be cloned\. The code stops here\.$/)
    })

    it('leaves an error the program throws itself as it is', () => {
        expect(thrownSentence('throw new TypeError("x is not a function")')).toBe('The error is thrown. The code stops here and looks for a catch.')
    })
})
