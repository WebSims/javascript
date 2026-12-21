import { describe, it } from 'vitest'
import { expectSameAsNode } from '@/core/tests/run'

// `new Number(5)`, `new String("a")`, `new Boolean(false)` and `Object(5)` make an object around
// a plain value. It works like that value in sums and method calls, but it is an object:
// typeof says "object", it counts as true, and two of them are never equal.
// Each test runs the same code in Node and compares.

describe('making a wrapper object', () => {
    it.each([
        ['new Number, new String, new Boolean', 'console.log(new Number(5), new String("a"), new Boolean(false), [new Number(1)], { n: new Number(2) })'],
        ['what the argument turns into', 'console.log(new Number("12") + 1, new Number() + 1, new String() + "x", new String(12).length, new Boolean().valueOf(), new Boolean("false").valueOf())'],
        ['Object() around a plain value', 'console.log(typeof Object(1), Object("abc").length, new Object(3) + 1, new Object("a").length, Object(null), Object(undefined), Object({ a: 1 }).a)'],
        ['a symbol and a bigint', 'console.log(Object(Symbol()) instanceof Symbol, typeof Object(Symbol("x")), Object(1n) + 1n, typeof Object(1n))'],
        ['new Symbol and new BigInt are errors', 'try { new Symbol() } catch (e) { console.log(e.name, e.message) }\ntry { new BigInt(1) } catch (e) { console.log(e.name, e.message) }'],
        ['without new the value stays plain', 'console.log(typeof Number("5"), typeof String(5), typeof Boolean(0), Number(new Number(5)), typeof Number(new Number(5)))'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('a wrapper object is an object', () => {
    it.each([
        ['typeof and instanceof', 'const n = new Number(5)\nconsole.log(typeof n, n instanceof Number, n instanceof Object, 5 instanceof Number, Object(1) instanceof Number, n.constructor === Number)'],
        ['equal or not', 'const a = new Number(5), b = new Number(5)\nconsole.log(a == b, a === b, a == 5, a === 5, new String("5") == 5, new Number(5) == new String("5"), null == new Number(0), new Number(0) == false)'],
        ['new Boolean(false) counts as true', 'const t = new Boolean(true), f = new Boolean(false)\nconsole.log(!f, !!f, f == false, f && 1, Boolean(f), f ? 1 : 2, t.valueOf(), f.toString())'],
        ['how Object.prototype.toString names it', 'const name = Object.prototype.toString\nconsole.log(name.call(new Number(1)), name.call(Object("a")), name.call(new Boolean(true)), name.call(1))'],
        ['it can take properties of its own', 'const s = new String("ab")\ns.extra = 1\nconsole.log(s, s.extra, Object.keys(s), delete s.extra, s)'],
        ['array methods compare the objects', 'console.log([1, 2].includes(new Number(1)), [new String("b"), new String("a")].sort().map(String))'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('a wrapper object used as its plain value', () => {
    it.each([
        ['in sums and comparisons', 'const a = new Number(5), b = new Number(7)\nconsole.log(a + b, a * 2, a > 4, a < b, `${a}`, String(a), a + "", +new String("7"), typeof (a + b))'],
        ['the methods of numbers', 'console.log(new Number(3).toFixed(1), new Number(5).toString(2), new Number(255).toString(16), new Number(1.5).toFixed(0), new Number(5).valueOf())'],
        ['the methods of texts', 'const s = new String("hi")\nconsole.log(s.toUpperCase(), s + "!", s.at(-1), s.includes("i"), new String("a,b").split(","), new String("abc").slice(1), new String(" a ").trim(), s.localeCompare("ho"))'],
        ['the letters and the length of a text', 'const s = new String("abc")\nconsole.log(s.length, s[0], s[9], [...s], "length" in s, 0 in s, 5 in s, Object.keys(s), Object.getOwnPropertyNames(s), s.hasOwnProperty(1))'],
        ['loops over a text object', 'const s = new String("ab")\nfor (const k in s) console.log(k)\nfor (const c of s) console.log(c)\nconsole.log(Array.from(s), Object.values(s), { ...s }, Object.assign({}, s))'],
        ['the letters are fixed', 'const s = new String("abc")\ns[0] = "z"\ns.length = 1\ns[5] = "q"\nconsole.log(s[0], s.length, s[5])'],
        ['the letters are fixed: an error in strict mode', '"use strict"\nconst s = new String("abc")\ntry { s[0] = "z" } catch (e) { console.log(e.message) }\ntry { s.length = 1 } catch (e) { console.log(e.message) }'],
        ['as an argument of a built-in', 'console.log(Math.max(new Number(3), 2), parseInt(new String("12")), isNaN(new Number(NaN)), "abc".indexOf(new String("b")), [1, 2, 3][new Number(1)])'],
        ['its own valueOf wins', 'const n = new Number(5)\nn.valueOf = () => 42\nconsole.log(n + 1, `${n}`)'],
        ['JSON and a deep copy', 'const s = new String("x")\nconsole.log(JSON.stringify(s), JSON.stringify({ n: new Number(1), b: new Boolean(false), s }))\nconst c = structuredClone({ n: new Number(5), s })\nconsole.log(c, typeof c.n, c.n + 1, c.s.length)'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('this as a wrapper object', () => {
    it.each([
        ['a function that is not strict gets an object', 'function kind() { return typeof this }\nconsole.log(kind.call(1), kind.call("s"), kind.call(true), kind.apply(5), kind.bind("x")())'],
        ['a strict function gets the plain value', '"use strict"\nfunction kind() { return typeof this }\nconsole.log(kind.call(1), kind.call("s"), kind.call(true), kind.call(null), kind())'],
        ['the object holds the value', 'function who() { return this }\nconsole.log(who.call("x") == "x", who.call("x") === "x", typeof who.call(7), who.call(7) + 1, who.call(1), who.apply("s"))'],
        ['a method added to every text and number', 'String.prototype.shout = function () { return this.toUpperCase() + "!" }\nNumber.prototype.double = function () { return this * 2 }\nconsole.log("hi".shout(), (4).double(), typeof "a".shout())'],
        ['such a method in strict mode', 'String.prototype.kind = function () { return typeof this }\nString.prototype.strictKind = function () { "use strict"; return typeof this }\nconsole.log("a".kind(), "a".strictKind())'],
        ['an arrow function keeps the this around it', 'function outer() { return (() => typeof this)() }\nconsole.log(outer.call(5))'],
    ])('%s', (_, code) => expectSameAsNode(code))
})
