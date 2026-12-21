import { describe, expect, it } from 'vitest'
import { expectSameAsNode, runEngine } from '@/core/tests/run'

// The rest of what JavaScript gives every program: the less common methods of texts, numbers,
// arrays, objects and functions. Each test runs the same code in Node and compares.

describe('more text methods', () => {
    it.each([
        ['from codes', 'let a = String.fromCharCode(72, 105), b = String.fromCodePoint(128512), c = String.fromCharCode(), d = "abc".split("").map(c => String.fromCharCode(c.charCodeAt(0) + 1)).join("")', ['a', 'b', 'c', 'd']],
        ['a code that does not exist', 'String.fromCodePoint(-1)', []],
        ['String.raw called as a function', 'let a = String.raw({ raw: ["a", "b", "c"] }, 1, 2), b = String.raw({ raw: "xyz" }, "-", "-")', ['a', 'b']],
        ['cutting the old way', 'let a = "abcdef".substr(1, 3), b = "abcdef".substr(-2), c = "  x ".trimLeft() + "|", d = "  x ".trimRight() + "|"', ['a', 'b', 'c', 'd']],
        ['comparing', 'let a = "a".localeCompare("b"), b = "b".localeCompare("a"), c = "a".localeCompare("a"), d = ["b", "a", "c"].sort((x, y) => x.localeCompare(y)), e = "a".localeCompare("B", "en", { sensitivity: "base" })', ['a', 'b', 'c', 'd', 'e']],
        ['case for a place', 'let a = "Straße".toLocaleUpperCase(), b = "ABC".toLocaleLowerCase(), c = "é".normalize("NFD").length, d = "abc".valueOf(), e = "abc".isWellFormed()', ['a', 'b', 'c', 'd', 'e']],
        ['in a link', 'let a = encodeURIComponent("a b&c=d/é"), b = decodeURIComponent("a%20b%26c"), c = encodeURI("https://x.org/a b?q=é"), d = decodeURI("a%20b")', ['a', 'b', 'c', 'd']],
        ['a broken link', 'decodeURIComponent("%")', []],
        ['a broken link can be caught', 'let name\ntry { decodeURI("%E0%A4%A") } catch (e) { name = [e.name, e instanceof URIError, e instanceof Error] }', ['name']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('more number methods', () => {
    it.each([
        ['toExponential and valueOf', 'let a = (0.000001234).toExponential(2), b = (123456).toExponential(), c = (5).valueOf(), d = true.valueOf(), e = false.toString()', ['a', 'b', 'c', 'd', 'e']],
        ['toLocaleString', 'let a = (1234567.891).toLocaleString("en-US"), b = (1234.5).toLocaleString("de-DE"), c = (0.256).toLocaleString("en-US", { style: "percent" }), d = (1999.5).toLocaleString("en-US", { style: "currency", currency: "USD" })', ['a', 'b', 'c', 'd']],
        ['the special numbers', 'let a = Number.POSITIVE_INFINITY, b = Number.NEGATIVE_INFINITY, c = Number.NaN, d = Number.MIN_VALUE > 0', ['a', 'b', 'c', 'd']],
        ['toExponential out of range', '(1).toExponential(200)', []],
        ['the rest of Math', 'let a = Math.asin(1), b = Math.acos(1), c = Math.sinh(0), d = Math.cosh(0), e = Math.tanh(0), f = Math.asinh(0), g = Math.acosh(1), h = Math.atanh(0), i = Math.log1p(0), j = Math.expm1(0), k = Math.fround(5.5), l = Math.clz32(1), m = Math.imul(3, 4)', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm']],
        ['the rest of the Math constants', 'let a = Math.SQRT1_2, b = Math.LOG2E, c = Math.LOG10E', ['a', 'b', 'c']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('big whole numbers', () => {
    it.each([
        ['sums stay exact', 'let a = 9007199254740993n + 2n, b = 2n ** 64n, c = 7n / 2n, d = -5n, e = typeof a, f = 10n > 9, g = 2n == 2, h = 2n === 2', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']],
        ['as text and from other values', 'let a = (255n).toString(), b = (255n).toString(16), c = String(12n), d = `${5n}`, e = BigInt(42), f = BigInt("9007199254740993"), g = 5n.valueOf()', ['a', 'b', 'c', 'd', 'e', 'f', 'g']],
        ['counting up and down', 'let n = 5n\nn++\n++n\nlet a = n--, b = n', ['a', 'b', 'n']],
        ['never mixed with other numbers', 'let a = 1n + 1', []],
        ['not from a fraction', 'BigInt(1.5)', []],
        ['not in JSON', 'JSON.stringify({ n: 1n })', []],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('more array methods', () => {
    it.each([
        ['copies that leave the array alone', 'const list = [3, 1, 2]\nconst a = list.toSorted()\nconst b = list.toSorted((x, y) => y - x)\nconst c = list.toReversed()\nconst d = list.toSpliced(1, 1, "x", "y")\nconst e = list.with(0, 9)\nconst f = list.with(-1, 7)\nconst g = list.toSpliced(1)\nconst h = list.toSpliced()', ['list', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']],
        ['with outside the array', '[1, 2].with(5, 0)', []],
        ['from the end', 'const list = [1, 2, 3, 4]\nlet a = list.findLastIndex(x => x % 2 === 1), b = list.findLastIndex(x => x > 9), c = list.reduceRight((all, x) => all + x, ""), d = list.reduceRight((a, b) => a - b), e = [[1, 2], [3]].reduceRight((all, x) => all.concat(x))', ['a', 'b', 'c', 'd', 'e']],
        ['reduceRight of nothing', '[].reduceRight((a, b) => a + b)', []],
        ['copyWithin', 'const a = [1, 2, 3, 4, 5].copyWithin(0, 3)\nconst b = [1, 2, 3, 4, 5].copyWithin(1, 3, 4)\nconst c = [1, 2, 3].copyWithin(-1, 0)', ['a', 'b', 'c']],
        ['where to start looking', 'const list = [1, 2, 3, 1]\nlet a = list.lastIndexOf(1), b = list.lastIndexOf(1, 2), c = list.lastIndexOf(1, -2), d = list.lastIndexOf(9), e = list.includes(1, 1), f = list.includes(1, 4), g = list.includes(3, -1), h = list.lastIndexOf(1, -9), i = [].lastIndexOf(1)', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']],
        ['groupBy', 'const people = [{ n: "Ana", age: 31 }, { n: "Bo", age: 17 }, { n: "Cy", age: 45 }]\nconst groups = Object.groupBy(people, person => person.age >= 18 ? "adult" : "minor")\nlet a = groups.adult.length, b = groups.minor[0].n, c = Object.keys(groups), d = Object.groupBy("abca", letter => letter)', ['a', 'b', 'c', 'd']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('more object functions', () => {
    it.each([
        ['Object.is', 'let a = Object.is(NaN, NaN), b = Object.is(0, -0), c = Object.is(1, 1), d = Object.is("a", "a"), e = Object.is({}, {}), f = Object.is(null, undefined)\nconst o = {}\nlet g = Object.is(o, o)', ['a', 'b', 'c', 'd', 'e', 'f', 'g']],
        ['hasOwn and the names', 'const o = { a: 1 }\nlet a = Object.hasOwn(o, "a"), b = Object.hasOwn(o, "toString"), c = Object.getOwnPropertyNames(o), d = o.propertyIsEnumerable("a"), e = o.valueOf() === o, f = [1].valueOf().length', ['a', 'b', 'c', 'd', 'e', 'f']],
        ['prototypes', 'const animal = { speak() { return this.sound } }\nconst dog = Object.create(animal)\ndog.sound = "woof"\nlet a = dog.speak(), b = Object.getPrototypeOf(dog) === animal, c = Object.getPrototypeOf([]) === Array.prototype, d = Object.getPrototypeOf({}) === Object.prototype, e = animal.isPrototypeOf(dog), f = Object.keys(dog), g = Object.getPrototypeOf(Object.prototype), h = Object.getPrototypeOf("x") === String.prototype', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']],
        ['an object with no prototype', 'const bare = Object.create(null)\nbare.x = 1\nlet a = bare.toString, b = Object.getPrototypeOf(bare), c = "x" in bare', ['bare', 'a', 'b', 'c']],
        ['setPrototypeOf', 'const base = { hi() { return "hi " + this.name } }\nconst user = { name: "Ana" }\nlet same = Object.setPrototypeOf(user, base) === user, a = user.hi()\nObject.setPrototypeOf(user, null)\nlet b = user.hi', ['same', 'a', 'b']],
        ['a prototype has to be an object', 'Object.create(5)', []],
        ['getPrototypeOf of nothing', 'Object.getPrototypeOf(null)', []],
        ['only some properties in JSON', 'const user = { name: "Ana", age: 31, tags: ["a"] }\nlet a = JSON.stringify(user, ["name", "age"]), b = JSON.stringify(user, ["tags"], 1)', ['a', 'b']],
        ['an error with a cause', 'const first = new Error("low")\nconst second = new Error("high", { cause: first })\nlet a = second.cause === first, b = second.cause.message, c = new Error("x").cause, d = "cause" in new Error("x", {})', ['a', 'b', 'c', 'd']],
        ['the other errors', 'const e = new EvalError("e")\nconst u = new URIError("u")\nlet a = e.name, b = u.name, c = e instanceof Error, d = String(u), f = EvalError("x").message', ['a', 'b', 'c', 'd', 'f']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('frozen objects', () => {
    it.each([
        ['a frozen object stays as it is', 'const user = Object.freeze({ name: "Ana", tags: ["a"] })\nuser.name = "Bo"\nuser.age = 5\ndelete user.name\nuser.tags.push("b")\nlet a = Object.isFrozen(user), b = Object.isFrozen({}), c = Object.isFrozen(5), d = Object.freeze(user) === user', ['user', 'a', 'b', 'c', 'd']],
        ['updates and counters do nothing either', 'const o = Object.freeze({ n: 1 })\no.n++\no.n += 5\no.n ||= 9\nlet a = o.n', ['a']],
        ['a frozen array', 'const list = Object.freeze([1, 2])\nlist[0] = 9\nlist.length = 0\nlet a = list.map(x => x * 2), b = list.slice().reverse(), c = list.toSorted((x, y) => y - x)', ['list', 'a', 'b', 'c']],
        ['push on a frozen array', 'const list = Object.freeze([1])\nlist.push(2)', []],
        ['sort on a frozen array', 'const list = Object.freeze([2, 1])\nlist.sort()', []],
        ['pop on a frozen array', 'const list = Object.freeze([2, 1])\nlist.pop()', []],
        ['strict mode says so', '"use strict"\nconst o = Object.freeze({ a: 1 })\no.a = 2', []],
        ['strict mode says so for a new property', '"use strict"\nconst o = Object.freeze({ a: 1 })\no.b = 2', []],
        ['strict mode says so for an array', '"use strict"\nconst list = Object.freeze([1])\nlist[0] = 2', []],
        ['in a class, which is always strict', 'class Point {\n  constructor() { this.x = 1; Object.freeze(this) }\n  move() { this.x = 2 }\n}\nnew Point().move()', []],
        ['const is not frozen', 'const o = { a: 1 }\no.a = 2\nconst f = Object.freeze({ a: 1 })\nf.a = 2\nlet a = o.a, b = f.a', ['a', 'b']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('more about functions', () => {
    it.each([
        ['bind sets this', 'const user = { name: "Ana", hi() { return "hi " + this.name } }\nconst hi = user.hi\nconst bound = hi.bind(user)\nconst other = user.hi.bind({ name: "Bo" })\nlet a = bound(), b = other(), c = typeof bound, d = bound === hi', ['a', 'b', 'c', 'd']],
        ['bind keeps the first arguments', 'function add(a, b, c) { return a + b + c }\nconst add1 = add.bind(null, 1)\nconst add12 = add1.bind(null, 2)\nlet a = add1(2, 3), b = add12(3), c = add1.length, d = add1.name, e = add12.name', ['a', 'b', 'c', 'd', 'e']],
        ['a bound function keeps its this', 'function who() { return this.n }\nconst a1 = who.bind({ n: 1 })\nlet a = a1.call({ n: 2 }), b = a1.bind({ n: 3 })(), c = [0].map(a1)[0], d = { n: 4, a1 }.a1()', ['a', 'b', 'c', 'd']],
        ['a bound function with new', 'function Point(x, y) { this.x = x; this.y = y }\nconst OnAxis = Point.bind(null, 0)\nconst p = new OnAxis(5)\nlet a = p instanceof Point', ['p', 'a']],
        ['bind on a built-in and on a class method', 'const max = Math.max.bind(null, 10)\nclass Counter {\n  count = 0\n  add() { this.count++; return this.count }\n}\nconst c = new Counter()\nconst add = c.add.bind(c)\nadd()\nlet a = max(3), b = add()', ['a', 'b']],
        ['bind keeps a closure alive', 'function make() {\n  let count = 0\n  function next() { count++; return count }\n  return next.bind(null)\n}\nconst next = make()\nnext()\nlet a = next()', ['a']],
        ['bind on something else', 'const bind = (function () {}).bind\nbind()', []],
        ['the name of a function', 'function declared() {}\nconst arrow = () => {}\nconst expression = function () {}\nconst named = function inner() {}\nclass Shape {}\nconst Anonymous = class {}\nlet a = declared.name, b = arrow.name, c = expression.name, d = named.name, e = Shape.name, f = Anonymous.name, g = Math.max.name, h = new Shape().constructor.name, i = (() => {}).name', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']],
        ['a function keeps its first name', 'const first = () => {}\nconst second = first\nlet a = second.name\nconst make = () => () => {}\nconst made = make()\nlet b = made.name', ['a', 'b']],
        ['how many values a function asks for', 'function none() {}\nfunction two(a, b) {}\nconst withDefault = (a, b = 1, c) => {}\nconst withRest = (a, ...more) => {}\nconst pattern = ({ x }, [y]) => {}\nlet a = none.length, b = two.length, c = withDefault.length, d = withRest.length, e = pattern.length', ['a', 'b', 'c', 'd', 'e']],
        ['a property called name or length wins', 'class Box { static name = "box"; static length = 3 }\nfunction f() {}\nf.label = "x"\nlet a = Box.name, b = Box.length, c = f.label', ['a', 'b', 'c']],
        ['functions are instances of Function', 'function f() {}\nlet a = f instanceof Function, b = f.constructor === Function, c = (() => 1) instanceof Function, d = Math.max instanceof Function, e = f instanceof Object, g = typeof Function', ['a', 'b', 'c', 'd', 'e', 'g']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))

    it('a function as text names the function', () => {
        const steps = runEngine('function add(a, b) { return a + b }\nconst text = add.toString()\nconst arrow = String(() => 1)')
        const { scopes } = steps[steps.length - 1].memorySnapshot
        expect(scopes[0].variables.text.value).toEqual({ type: 'primitive', value: 'function add() { [code] }' })
        expect(scopes[0].variables.arrow.value).toEqual({ type: 'primitive', value: 'function () { [code] }' })
    })

    it('does not make functions from text', () => {
        const steps = runEngine('new Function("a", "return a")')
        expect(steps[steps.length - 1].bubbleUp).toBe('throw')
    })
})

describe('arguments', () => {
    it.each([
        ['every value a function was called with', 'function count() { return arguments.length }\nfunction second() { return arguments[1] }\nlet a = count(), b = count(1, 2, 3), c = second("x", "y"), d = second("x")', ['a', 'b', 'c', 'd']],
        ['a sum of any number of values', 'function sum() {\n  let total = 0\n  for (let i = 0; i < arguments.length; i++) total += arguments[i]\n  return total\n}\nlet a = sum(1, 2, 3, 4), b = sum()', ['a', 'b']],
        ['turned into a real array', 'function list() { return Array.from(arguments) }\nfunction spread() { return [...arguments] }\nfunction sliced() { return Array.prototype.slice.call(arguments, 1) }\nlet a = list(1, 2), b = spread("a"), c = sliced(1, 2, 3), d = typeof (function () { return arguments })()', ['a', 'b', 'c', 'd']],
        ['more values than parameters', 'function f(a) { return a + arguments[1] + arguments.length }\nlet a = f(1, 2, 3)', ['a']],
        ['an arrow function uses the ones around it', 'function outer() {\n  const inner = () => arguments[0]\n  return inner("no")\n}\nlet a = outer("yes")', ['a']],
        ['each function has its own', 'function outer() {\n  function inner() { return arguments.length }\n  return inner(1, 2, 3) + arguments.length\n}\nlet a = outer(1)', ['a']],
        ['in a method and a constructor', 'const o = { f() { return arguments.length } }\nclass A { constructor() { this.n = arguments.length } }\nlet a = o.f(1, 2), b = new A(1, 2, 3).n', ['a', 'b']],
        ['with spread', 'function f() { return arguments.length }\nlet a = f(...[1, 2], 3)', ['a']],
        ['outside a function', 'let a = typeof arguments', ['a']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))

    it('only a function that uses arguments gets it in its memory', () => {
        const names = (code: string) => {
            const steps = runEngine(code)
            const hoisting = steps.find(step => step.type === 'hoisting' && step.scopeIndex === 1)
            return Object.keys(hoisting?.memorySnapshot.scopes[1].variables ?? {})
        }
        expect(names('function f(a) { return a }\nf(1)')).toEqual(['a'])
        expect(names('function f(a) { return arguments.length }\nf(1)')).toEqual(['arguments', 'a'])
    })
})

describe('putting values into properties with a pattern', () => {
    it.each([
        ['swap two items of an array', 'const list = [1, 2, 3]\n;[list[0], list[2]] = [list[2], list[0]]', ['list']],
        ['swap in a sort', 'const list = [5, 2, 9, 1]\nfor (let i = 0; i < list.length; i++) {\n  for (let j = 0; j < list.length - 1 - i; j++) {\n    if (list[j] > list[j + 1]) [list[j], list[j + 1]] = [list[j + 1], list[j]]\n  }\n}', ['list']],
        ['into properties of an object', 'const o = {}\n;[o.a, o["b"]] = [1, 2]\n;({ x: o.x, y: o.inner = 5 } = { x: 3 })', ['o']],
        ['with a rest and a default', 'const o = {}\n;[o.first = "none", ...o.rest] = [undefined, 2, 3]', ['o']],
        ['in a for...of', 'const o = {}\nconst seen = []\nfor ([o.k, o.v] of [["a", 1], ["b", 2]]) seen.push(o.k + o.v)', ['o', 'seen']],
        ['into nothing', 'let o\n;[o.a] = [1]', []],
        ['what the assignment gives back', 'const list = [1, 2]\nconst back = ([list[0], list[1]] = [list[1], list[0]])', ['list', 'back']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('tagged templates', () => {
    it.each([
        ['the tag gets the pieces of text, then the values', 'function tag(texts, ...values) {\n  return texts.join("|") + " / " + values.join(",")\n}\nconst name = "Ana"\nlet a = tag`Hello ${name}, you are ${30 + 1}!`, b = tag`plain`, c = tag`${1}${2}`', ['a', 'b', 'c']],
        ['a tag that builds the text itself', 'const shout = (texts, ...values) => texts.reduce((all, text, i) => all + text + (i < values.length ? String(values[i]).toUpperCase() : ""), "")\nconst who = "world"\nlet a = shout`hello ${who} and ${"you"}!`', ['a']],
        ['the pieces as they are written', 'const raw = texts => texts.raw\nconst both = texts => [texts[0], texts.raw[0], texts.length, texts.raw.length, Array.isArray(texts)]\nlet a = raw`a\\n${1}b\\t`, b = both`x\\ny`', ['a', 'b']],
        ['String.raw', 'const dir = "new"\nlet a = String.raw`C:\\${dir}\\table`, b = String.raw`\\n` === "\\\\n", c = String.raw`a${1}b${2}c`, d = `a\\nb`.length, e = String.raw`a\\nb`.length', ['a', 'b', 'c', 'd', 'e']],
        ['a method as the tag', 'const html = { open: "<b>", bold(texts, value) { return this.open + texts[0] + value + "</b>" } }\nlet a = html.bold`Hi ${"Ana"}`', ['a']],
        ['a tag made by a call, and a bound one', 'const make = mark => (texts, ...values) => mark + texts.join(mark) + values.length\nfunction who(texts) { return this.n + texts[0] }\nconst bound = who.bind({ n: "b:" })\nlet a = make("-")`x${1}y`, b = bound`t`', ['a', 'b']],
        ['the tag can give back anything', 'const count = (texts, ...values) => values.length\nconst parts = (texts, ...values) => ({ texts: [...texts], values })\nlet a = count`${1}${2}${3}`, b = parts`a${1}b`', ['a', 'b']],
        ['the pieces cannot be changed', 'const keep = texts => { texts[0] = "x"; texts.raw[0] = "y"; return [texts[0], texts.raw[0], Object.isFrozen(texts), Object.isFrozen(texts.raw)] }\nlet a = keep`a`', ['a']],
        ['a tag that is not a function', 'const tag = 5\ntag`x`', []],
        ['a class as the tag', 'class A {}\nA`x`', []],
        ['an error in the tag', 'const tag = texts => texts.nope.x\nlet a\ntry { tag`x` } catch (e) { a = e.name }\ntag`y`', ['a']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))

    it('calls the tag in one card, like any call', () => {
        const steps = runEngine('const tag = (texts, value) => texts[0] + value\nlet a = tag`n: ${1}`')
        const call = steps.find(step => step.type === 'function_call')
        expect(call?.node.type).toBe('TaggedTemplateExpression')
        expect(steps.filter(step => step.type === 'function_call')).toHaveLength(1)
    })
})

describe('structuredClone', () => {
    it.each([
        ['a copy all the way down', 'const user = { name: "Ana", tags: ["a", "b"], address: { city: "Rome" } }\nconst copy = structuredClone(user)\ncopy.tags.push("c")\ncopy.address.city = "Oslo"\nlet a = copy === user, b = copy.tags === user.tags, c = copy.address === user.address', ['user', 'copy', 'a', 'b', 'c']],
        ['next to a spread, which copies one level', 'const user = { tags: ["a"] }\nconst shallow = { ...user }\nconst deep = structuredClone(user)\nuser.tags.push("b")\nlet a = shallow.tags.length, b = deep.tags.length', ['a', 'b']],
        ['arrays and plain values', 'const list = [1, [2, [3]], "x", null, undefined, true]\nconst copy = structuredClone(list)\nlet a = structuredClone(5), b = structuredClone("s"), c = structuredClone(null), d = copy[1] === list[1]', ['copy', 'a', 'b', 'c', 'd']],
        ['an object that holds itself', 'const node = { name: "a" }\nnode.self = node\nnode.list = [node]\nconst copy = structuredClone(node)\nlet a = copy.self === copy, b = copy.list[0] === copy, c = copy.self === node', ['a', 'b', 'c']],
        ['one object in two places stays one', 'const shared = { n: 1 }\nconst copy = structuredClone({ a: shared, b: shared })\nlet a = copy.a === copy.b, b = copy.a === shared', ['a', 'b']],
        ['dates and regular expressions', 'const from = { at: new Date(5), re: /a/gi }\nconst copy = structuredClone(from)\ncopy.at.setTime(9)\nlet a = from.at.getTime(), b = copy.at.getTime(), c = copy.re === from.re, d = copy.re.flags, e = copy.re.test("A")', ['copy', 'a', 'b', 'c', 'd', 'e']],
        ['an object of a class becomes a plain object', 'class Point { constructor() { this.x = 1 } size() { return 1 } }\nconst copy = structuredClone(new Point())\nlet a = copy instanceof Point, b = copy.x, c = typeof copy.size', ['a', 'b', 'c']],
        ['a function cannot be copied', 'let name\ntry { structuredClone({ run() {} }) } catch (e) { name = e.name }', ['name']],
        ['without a value', 'let name\ntry { structuredClone() } catch (e) { name = e.name }', ['name']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('the other functions of the console', () => {
    it.each([
        ['console.table of a list of objects', 'const users = [{ name: "Ana", age: 30 }, { name: "Bo" }]\nconsole.table(users)\nconsole.table(users, ["name"])\nusers[0].age = 31\nconsole.table(users)'],
        ['console.table of plain values is a plain print', 'console.table(5)\nconsole.table("text", 2)\nconsole.table(null)\nconsole.table()'],
        ['console.group moves the next lines in', 'console.log("a")\nconsole.group("Group")\nconsole.log("b")\nconsole.group()\nconsole.warn("c")\nconsole.groupEnd()\nconsole.log("d")\nconsole.groupEnd()\nconsole.groupEnd()\nconsole.log("e")\nconsole.groupCollapsed("Shut", 1)\nconsole.error("f")'],
        ['console.count counts by label', 'for (let i = 0; i < 3; i++) console.count()\nconsole.count("other")\nconsole.count(undefined)\nconsole.countReset()\nconsole.count()\nconsole.count(5)\nconsole.count({})'],
        ['console.assert prints only when the check fails', 'console.assert(true, "no")\nconsole.assert(1 > 2, "one is not more than two", 1, 2)\nconsole.assert(0)\nconsole.assert("", { a: 1 }, "x")\nconsole.assert()'],
        ['console.time reads the clock of the timers', 'console.time()\nconsole.time("b")\nconsole.timeEnd("unknown")\nconsole.timeLog("b", "so far")\nsetTimeout(() => { console.timeLog("b", 1); console.timeEnd() }, 300)\nsetTimeout(() => { console.timeEnd("b"); console.timeEnd("b") }, 1000)'],
        ['console.dir prints its first value, console.clear prints nothing', 'console.dir({ a: 1 }, { depth: 0 })\nconsole.clear()\nconsole.log(typeof console.table, typeof console.group)'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('JSON with functions of the program', () => {
    it.each([
        ['toJSON says what is written for an object', 'class Money { constructor(n) { this.n = n } toJSON(key) { return `${key}:$${this.n}` } }\nconsole.log(JSON.stringify({ price: new Money(5), list: [new Money(1)] }), JSON.stringify(new Money(2)))\nconst d = { toJSON() { return "custom" } }\nconsole.log(JSON.stringify(d), JSON.stringify({ d }), JSON.stringify([d]))'],
        ['a replacer function changes or drops values', 'console.log(JSON.stringify({ a: 1, b: "x", c: [1] }, (k, v) => typeof v === "number" ? v * 2 : v))\nconsole.log(JSON.stringify({ a: 1, secret: 2 }, (k, v) => k === "secret" ? undefined : v), JSON.stringify([1, 2, 3], (k, v) => v === 2 ? undefined : v), JSON.stringify({ a: 1 }, () => undefined))'],
        ['the replacer gets every key, the first one empty, with the holder as this', 'const keys = []\nJSON.stringify({ a: 1, b: { c: 2 }, d: [3] }, function (k, v) { keys.push([k, typeof v, typeof this, this[k] === v]); return v })\nconsole.log(keys)'],
        ['toJSON runs before the replacer', 'const log = []\nconst o = { x: { toJSON() { log.push("toJSON"); return 1 } } }\nJSON.stringify(o, (k, v) => { log.push(`replacer ${k} ${typeof v}`); return v })\nconsole.log(log)'],
        ['a list of names keeps only those properties', 'console.log(JSON.stringify({ a: 1, b: 2, c: { a: 3, z: 4 } }, ["a", "c"]), JSON.stringify({ 1: "x", b: 2 }, [1]), JSON.stringify([{ a: 1, b: 2 }], ["b"]))'],
        ['what JSON leaves out or turns into null', 'console.log(JSON.stringify({ a: undefined, b: () => 1, c: Symbol("s"), d: NaN, e: Infinity, f: null }), JSON.stringify([undefined, () => 1, Symbol("s")]), JSON.stringify(undefined), JSON.stringify(() => 1), JSON.stringify(null), JSON.stringify("text"), JSON.stringify(5))'],
        ['indent', 'console.log(JSON.stringify({ a: [1, { b: 2 }] }, null, 2))\nconsole.log(JSON.stringify({ a: 1 }, null, "--"), JSON.stringify({}, null, 2), JSON.stringify([], null, 2), JSON.stringify({ a: 1 }, null, null), JSON.stringify({ a: 1 }, "no function"))'],
        ['built-in objects', 'console.log(JSON.stringify(new Map([[1, 2]])), JSON.stringify(new Set([1])), JSON.stringify({ date: new Date(86400000) }), JSON.stringify(new Date(NaN)), JSON.stringify(/x/))'],
        ['getters, inherited and symbol properties', 'const o = { get full() { return "A B" }, plain: 1 }\nconsole.log(JSON.stringify(o), JSON.stringify(Object.create({ inherited: 1 })), JSON.stringify({ [Symbol("s")]: 1, x: 1 }))'],
        ['what cannot be written', 'const o = { a: 1 }\no.self = o\ntry { JSON.stringify(o) } catch (e) { console.log(e.name, e.message.split("\\n")[0]) }\ntry { JSON.stringify({ n: 10n }) } catch (e) { console.log(e.name, e.message) }\ntry { JSON.stringify({ toJSON() { throw new Error("nope") } }) } catch (e) { console.log(e.message) }'],
        ['a reviver sees what is inside first, then the whole', 'const seen = []\nconst out = JSON.parse(\'{"a":{"b":[10,20]},"c":"x"}\', function (k, v) { seen.push(k); return Array.isArray(v) ? v.length : v })\nconsole.log(seen, out)'],
        ['a reviver changes or drops values', 'console.log(JSON.parse("[1,2,3,4]", (k, v) => v === 2 ? undefined : v), JSON.parse(\'{"a":1,"b":2}\', (k, v) => k === "a" ? undefined : v), JSON.parse("5", (k, v) => v * 2))'],
        ['a date written and read back', 'const text = JSON.stringify({ when: new Date(0), n: 1 })\nconst back = JSON.parse(text, (k, v) => k === "when" ? new Date(v) : v)\nconsole.log(text, back.when instanceof Date, back.when.getTime(), back.n)'],
        ['an error in the reviver, and text that is not JSON', 'try { JSON.parse(\'{"a":1}\', () => { throw new RangeError("rev") }) } catch (e) { console.log(e.name, e.message) }\ntry { JSON.parse("{bad") } catch (e) { console.log(e.name) }'],
    ])('%s', (_, code) => expectSameAsNode(code))
})
