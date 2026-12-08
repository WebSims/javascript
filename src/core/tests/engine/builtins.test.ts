import { describe, it } from 'vitest'
import { expectSameAsNode } from '@/core/tests/run'

// What JavaScript gives every program for free: console, Math, and the methods of numbers,
// texts, arrays and objects. Each test runs the same code in Node and compares.

describe('console', () => {
    it.each([
        ['console.log prints values', 'console.log("hi", 1, true, null, undefined)\nconsole.log()', []],
        ['console.log prints objects and arrays as they are then', 'const o = { a: 1 }\nconst list = [1, [2, 3]]\nconsole.log(o, list)\no.a = 2\nlist.push(4)\nconsole.log(o, list)', []],
        ['the other prints', 'console.info("i")\nconsole.warn("w")\nconsole.error("e")\nconsole.debug("d")', []],
        ['console.log gives back undefined', 'const r = console.log("x")', ['r']],
        ['prints from a loop', 'for (let i = 0; i < 3; i++) console.log(`round ${i}`)', []],
        ['prints from a function', 'function greet(name) { console.log("Hello, " + name) }\ngreet("Ana")\ngreet("Bo")', []],
        ['prints before an error still show', 'console.log("before")\nnull.x\nconsole.log("after")', []],
        ['a print of a function', 'function f() {}\nconsole.log(f, () => 1)', []],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('Math', () => {
    it.each([
        ['constants', 'let a = Math.PI, b = Math.E, c = Math.SQRT2', ['a', 'b', 'c']],
        ['rounding', 'let a = Math.round(2.5), b = Math.round(-2.5), c = Math.floor(-1.5), d = Math.ceil(1.1), e = Math.trunc(-4.7)', ['a', 'b', 'c', 'd', 'e']],
        ['min and max', 'let a = Math.max(1, 5, 3), b = Math.min(4, -2), c = Math.max(), d = Math.min(), e = Math.max(1, "7"), f = Math.max(1, "x")', ['a', 'b', 'c', 'd', 'e', 'f']],
        ['powers and roots', 'let a = Math.pow(2, 10), b = Math.sqrt(16), c = Math.cbrt(27), d = Math.abs(-3), e = Math.sign(-8), f = Math.hypot(3, 4)', ['a', 'b', 'c', 'd', 'e', 'f']],
        ['logs and trig', 'let a = Math.log(Math.E), b = Math.log2(8), c = Math.log10(1000), d = Math.sin(0), e = Math.cos(0)', ['a', 'b', 'c', 'd', 'e']],
        ['random is between 0 and 1', 'const r = Math.random()\nlet ok = r >= 0 && r < 1\nconst dice = Math.floor(Math.random() * 6) + 1\nlet ok2 = dice >= 1 && dice <= 6', ['ok', 'ok2']],
        ['Math is not a function', 'Math()', []],
        ['Math.max with an array spread', 'const nums = [3, 9, 2]\nlet a = Math.max(...nums)', ['a']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('global functions', () => {
    it.each([
        ['parseInt', 'let a = parseInt("42px"), b = parseInt("ff", 16), c = parseInt("x"), d = parseInt("  7 "), e = parseInt(3.9)', ['a', 'b', 'c', 'd', 'e']],
        ['parseFloat', 'let a = parseFloat("3.14abc"), b = parseFloat(".5"), c = parseFloat("x")', ['a', 'b', 'c']],
        ['isNaN and isFinite', 'let a = isNaN("x"), b = isNaN("1"), c = isFinite("12"), d = isFinite(1 / 0)', ['a', 'b', 'c', 'd']],
        ['Number, String, Boolean as functions', 'let a = Number("12"), b = Number(""), c = Number("1e3"), d = String(12), e = String(null), f = Boolean(""), g = Boolean("0"), h = Number([5]), i = String([1, [2, 3]])', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']],
        ['Number statics', 'let a = Number.isInteger(5), b = Number.isInteger(5.5), c = Number.MAX_SAFE_INTEGER, d = Number.isNaN("x"), e = Number.parseInt("8")', ['a', 'b', 'c', 'd', 'e']],
        ['number methods', 'const n = 3.14159\nlet a = n.toFixed(2), b = (255).toString(16), c = n.toPrecision(3), d = (5).toString()', ['a', 'b', 'c', 'd']],
        ['toFixed out of range', 'let a = (1).toFixed(200)', []],
        ['a name that does not exist', 'let a = notThere', []],
        ['typeof built-ins', 'let a = typeof Math, b = typeof console.log, c = typeof parseInt, d = typeof JSON, e = typeof Array', ['a', 'b', 'c', 'd', 'e']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('text methods', () => {
    it.each([
        ['case and trim', 'const s = "  Hello World  "\nlet a = s.toUpperCase(), b = s.toLowerCase(), c = s.trim(), d = s.trimStart(), e = s.trimEnd()', ['a', 'b', 'c', 'd', 'e']],
        ['finding', 'const s = "banana"\nlet a = s.indexOf("an"), b = s.lastIndexOf("an"), c = s.includes("nan"), d = s.startsWith("ba"), e = s.endsWith("na"), f = s.indexOf("x")', ['a', 'b', 'c', 'd', 'e', 'f']],
        ['cutting', 'const s = "JavaScript"\nlet a = s.slice(0, 4), b = s.slice(-6), c = s.substring(4, 1), d = s.charAt(2), e = s.at(-1), f = s.charCodeAt(0)', ['a', 'b', 'c', 'd', 'e', 'f']],
        ['split and join', 'const s = "a,b,,c"\nconst parts = s.split(",")\nconst letters = "abc".split("")\nconst two = s.split(",", 2)\nconst whole = s.split()\nlet back = parts.join("-")', ['parts', 'letters', 'two', 'whole', 'back']],
        ['replace and repeat', 'const s = "a-b-c"\nlet a = s.replace("-", "+"), b = s.replaceAll("-", ""), c = "ab".repeat(3), d = "5".padStart(3, "0"), e = "5".padEnd(3, "*")', ['a', 'b', 'c', 'd', 'e']],
        ['concat and toString', 'let a = "a".concat("b", 1, null), b = "x".toString()', ['a', 'b']],
        ['texts do not change', 'const s = "hi"\nconst t = s.toUpperCase()\ns[0] = "X"', ['s', 't']],
        ['a method that does not exist', 'const s = "hi"\ns.shout()', []],
        ['repeat with a negative count', 'let a = "x".repeat(-1)', []],
        ['methods on a template literal', 'const name = "ana"\nlet a = `${name}!`.toUpperCase()', ['a']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('array methods that change the array', () => {
    it.each([
        ['push and pop', 'const a = [1, 2]\nlet n = a.push(3, 4)\nlet last = a.pop()\nlet none = [].pop()', ['a', 'n', 'last', 'none']],
        ['shift and unshift', 'const a = [1, 2, 3]\nlet first = a.shift()\nlet n = a.unshift(0, 0.5)', ['a', 'first', 'n']],
        ['splice', 'const a = [1, 2, 3, 4, 5]\nconst removed = a.splice(1, 2, "x", "y", "z")\nconst b = [1, 2, 3]\nconst tail = b.splice(-1)\nconst c = [1, 2, 3]\nconst rest = c.splice(1)', ['a', 'removed', 'b', 'tail', 'c', 'rest']],
        ['reverse', 'const a = [1, 2, 3]\nconst same = a.reverse()\nlet isSame = same === a', ['a', 'isSame']],
        ['sort as text by default', 'const a = [10, 9, 1, 100, 25]\na.sort()\nconst words = ["b", "C", "a"]\nwords.sort()', ['a', 'words']],
        ['sort with a compare function', 'const a = [10, 9, 1, 100, 25]\na.sort((x, y) => x - y)\nconst people = [{ n: "a", age: 30 }, { n: "b", age: 20 }, { n: "c", age: 30 }]\npeople.sort((p, q) => p.age - q.age)', ['a', 'people']],
        ['sort puts undefined last', 'const a = [3, undefined, 1, 2]\na.sort()', ['a']],
        ['fill', 'const a = [1, 2, 3, 4]\na.fill(0, 1, 3)\nconst b = new Array(3).fill("x")', ['a', 'b']],
        ['push changes a shared array', 'const a = []\nconst b = a\nb.push(1)\nfunction add(list) { list.push(2) }\nadd(a)', ['a']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('array methods that give a new value', () => {
    it.each([
        ['slice and concat', 'const a = [1, 2, 3, 4]\nconst b = a.slice(1, 3), c = a.slice(-2), d = a.slice()\nconst e = a.concat([5, 6], 7, [[8]])', ['a', 'b', 'c', 'd', 'e']],
        ['join and toString', 'const a = [1, null, "x", undefined, [2, 3]]\nlet b = a.join(), c = a.join(" | "), d = a.toString(), e = [].join()', ['b', 'c', 'd', 'e']],
        ['indexOf, lastIndexOf, includes', 'const a = [1, 2, NaN, 2]\nlet b = a.indexOf(2), c = a.lastIndexOf(2), d = a.indexOf(NaN), e = a.includes(NaN), f = a.includes("2")', ['b', 'c', 'd', 'e', 'f']],
        ['at', 'const a = [1, 2, 3]\nlet b = a.at(0), c = a.at(-1), d = a.at(5)', ['b', 'c', 'd']],
        ['flat', 'const a = [1, [2, [3, [4]]]]\nconst b = a.flat(), c = a.flat(2), d = a.flat(Infinity)', ['b', 'c', 'd']],
        ['Array.isArray, Array.of, Array.from', 'let a = Array.isArray([]), b = Array.isArray({})\nconst c = Array.of(1, 2)\nconst d = Array.from("abc")\nconst e = Array.from([1, 2], x => x * 10)\nconst f = Array.from({ length: 3 }, (_, i) => i)', ['a', 'b', 'c', 'd', 'e', 'f']],
        ['new Array', 'const a = new Array(3)\nconst b = new Array(1, 2)\nconst c = Array(2)\nlet n = a.length', ['b', 'n']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('array methods that call a function', () => {
    it.each([
        ['forEach', 'const seen = []\n[10, 20].forEach((item, index, list) => seen.push(item + index + list.length))\nlet r = [1].forEach(x => x)', ['seen', 'r']],
        ['map', 'const nums = [1, 2, 3]\nconst doubled = nums.map(n => n * 2)\nconst withIndex = nums.map((n, i) => n + i)\nfunction square(n) { return n * n }\nconst squares = nums.map(square)', ['doubled', 'withIndex', 'squares']],
        ['filter', 'const nums = [1, 2, 3, 4, 5]\nconst even = nums.filter(n => n % 2 === 0)\nconst truthy = [0, 1, "", "a", null].filter(Boolean)', ['even', 'truthy']],
        ['find and findIndex', 'const people = [{ name: "Ana", age: 30 }, { name: "Bo", age: 15 }]\nconst young = people.find(p => p.age < 18)\nconst i = people.findIndex(p => p.name === "Ana")\nconst none = people.find(p => p.age > 99)\nconst j = people.findIndex(p => false)\nconst last = [1, 2, 3].findLast(n => n < 3)', ['young', 'i', 'none', 'j', 'last']],
        ['some and every', 'const nums = [1, 2, 3]\nlet a = nums.some(n => n > 2), b = nums.every(n => n > 0), c = [].every(n => false), d = [].some(n => true)', ['a', 'b', 'c', 'd']],
        ['reduce', 'const nums = [1, 2, 3, 4]\nlet sum = nums.reduce((total, n) => total + n, 0)\nlet product = nums.reduce((total, n) => total * n)\nconst counts = ["a", "b", "a"].reduce((acc, w) => { acc[w] = (acc[w] || 0) + 1; return acc }, {})', ['sum', 'product', 'counts']],
        ['reduce of an empty array', 'let a = [].reduce((x, y) => x + y)', []],
        ['flatMap', 'const a = [1, 2].flatMap(n => [n, n * 10])', ['a']],
        ['chained methods', 'const result = [5, 1, 4, 2, 3].filter(n => n > 1).map(n => n * 2).sort((a, b) => a - b).join(", ")', ['result']],
        ['a callback that is not a function', '[1, 2].map(5)', []],
        ['a callback that throws', 'let out = []\ntry { [1, 2, 3].forEach(n => { if (n === 2) throw new Error("stop at " + n); out.push(n) }) } catch (e) { out.push(e.message) }', ['out']],
        ['the callback sees the array change', 'const a = [1, 2, 3]\nconst seen = []\na.forEach(n => { seen.push(n); if (n === 1) a.pop() })', ['a', 'seen']],
        ['map on an array with holes', 'const a = [1, , 3].map(n => n * 2)\nlet len = a.length', ['len']],
        ['a closure in a callback', 'let total = 0\n[1, 2, 3].forEach(n => { total += n })', ['total']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('Object, JSON and functions', () => {
    it.each([
        ['keys, values, entries', 'const o = { a: 1, b: 2 }\nconst k = Object.keys(o), v = Object.values(o), e = Object.entries(o)\nconst ka = Object.keys(["x", "y"])', ['k', 'v', 'e', 'ka']],
        ['assign and fromEntries', 'const target = { a: 1 }\nconst r = Object.assign(target, { b: 2 }, { a: 3 })\nlet same = r === target\nconst f = Object.fromEntries([["x", 1], ["y", 2]])', ['target', 'same', 'f']],
        ['hasOwnProperty and in', 'const o = { a: 1 }\nlet a = o.hasOwnProperty("a"), b = o.hasOwnProperty("toString"), c = "toString" in o, d = "push" in [], e = "x" in o', ['a', 'b', 'c', 'd', 'e']],
        ['in on a text is an error', 'let a = "length" in "hello"', []],
        ['toString of objects', 'let a = ({}).toString(), b = String({}), c = `${[1, 2]}`, d = "" + { x: 1 }', ['a', 'b', 'c', 'd']],
        ['looping over entries', 'const o = { a: 1, b: 2 }\nlet text = ""\nfor (const [key, value] of Object.entries(o)) text += key + "=" + value + ";"', ['text']],
        ['JSON.stringify', 'let a = JSON.stringify({ a: 1, b: [1, "x", null], c: undefined, d: () => 1 }), b = JSON.stringify([undefined]), c = JSON.stringify("hi"), d = JSON.stringify({ a: 1 }, null, 2)', ['a', 'b', 'c', 'd']],
        ['JSON.parse', 'const o = JSON.parse(\'{"a":1,"b":[true,null],"c":{"d":"x"}}\')\nlet n = JSON.parse("5")', ['o', 'n']],
        ['JSON.parse of bad text', 'JSON.parse("{bad")', []],
        ['JSON.stringify of a loop', 'const o = {}\no.self = o\nlet name\ntry { JSON.stringify(o) } catch (e) { name = e.name }', ['name']],
        ['call and apply', 'function greet(greeting, mark) { return greeting + ", " + this.name + mark }\nconst user = { name: "Ana" }\nlet a = greet.call(user, "Hi", "!"), b = greet.apply(user, ["Hey", "?"])', ['a', 'b']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('errors as objects', () => {
    it.each([
        ['new Error', 'const e = new Error("oops")\nlet name = e.name, message = e.message, text = String(e)', ['name', 'message', 'text']],
        ['Error types', 'let a = new TypeError("t").name, b = new RangeError("r").name, c = Error("no new").message', ['a', 'b', 'c']],
        ['instanceof errors', 'const e = new TypeError("t")\nlet a = e instanceof TypeError, b = e instanceof Error, c = e instanceof RangeError', ['a', 'b', 'c']],
        ['a thrown Error, uncaught', 'throw new RangeError("too big")', []],
        ['a caught engine error is an Error', 'let a, b, c\ntry { null.x } catch (e) { a = e instanceof TypeError; b = e.name; c = e.message }', ['a', 'b', 'c']],
        ['an error with no message', 'const e = new Error()\nlet m = e.message, t = e.toString()', ['m', 't']],
        ['console.log of an error message', 'try { undefinedThing } catch (e) { console.log(e.message) }', []],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})
