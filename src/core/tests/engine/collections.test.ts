import { describe, it } from 'vitest'
import { expectSameAsNode } from '@/core/tests/run'

// Symbol, Map, Set, WeakMap and WeakSet. Each test runs the same code in Node and compares.

describe('Symbol', () => {
    it.each([
        ['a symbol is one of a kind', 'const a = Symbol("id"), b = Symbol("id")\nlet same = a === b, self = a === a, t = typeof a', ['same', 'self', 't']],
        ['description and toString', 'const s = Symbol("id"), none = Symbol()\nlet d = s.description, str = s.toString(), text = String(s), n = none.description, ns = none.toString()', ['d', 'str', 'text', 'n', 'ns']],
        ['a symbol as the name of a property', 'const id = Symbol("id")\nconst o = { [id]: 1, a: 2 }\nlet a = o[id], k = Object.keys(o), j = JSON.stringify(o), has = id in o, own = o.hasOwnProperty(id)\nconst seen = []\nfor (const key in o) seen.push(key)', ['a', 'k', 'j', 'has', 'own', 'seen', 'o']],
        ['writing a property named by a symbol', 'const id = Symbol("id")\nconst o = {}\no[id] = 5\no[id]++\nlet a = o[id], n = Object.getOwnPropertySymbols(o).length, same = Object.getOwnPropertySymbols(o)[0] === id', ['a', 'n', 'same']],
        ['two symbols with the same description are two properties', 'const a = Symbol("k"), b = Symbol("k")\nconst o = { [a]: 1, [b]: 2 }\nlet x = o[a], y = o[b]', ['x', 'y']],
        ['spread and Object.assign copy symbol properties', 'const id = Symbol("id")\nconst o = { [id]: 1 }\nconst a = { ...o }, b = Object.assign({}, o)\nlet x = a[id], y = b[id]', ['x', 'y']],
        ['Symbol.for gives the same symbol for a name', 'let same = Symbol.for("app") === Symbol.for("app"), other = Symbol.for("app") === Symbol("app"), key = Symbol.keyFor(Symbol.for("app")), none = Symbol.keyFor(Symbol("x"))', ['same', 'other', 'key', 'none']],
        ['the symbols JavaScript provides', 'let a = typeof Symbol.iterator, b = Symbol.iterator.toString(), c = Symbol.iterator === Symbol.iterator, d = Symbol.toPrimitive.description', ['a', 'b', 'c', 'd']],
        ['a symbol in a variable prints as a symbol', 'const s = Symbol("id")\nconsole.log(s)\nlet list = [s, Symbol()]', ['list', 's']],
        ['new Symbol is an error', 'new Symbol("a")', []],
        ['a symbol in a template is an error', 'const s = Symbol("a")\nlet t = `${s}`', []],
        ['a symbol plus a number is an error', 'Symbol("a") + 1', []],
        ['Symbol.keyFor of something else is an error', 'Symbol.keyFor(1)', []],
        ['a symbol is truthy and never equal to a text', 'const s = Symbol("a")\nlet t = s ? 1 : 2, e = s == "Symbol(a)", b = !s', ['t', 'e', 'b']],
        ['a symbol as a key of a Map', 'const s = Symbol("k")\nconst m = new Map([[s, 1]])\nlet a = m.get(s), b = m.get(Symbol("k"))', ['a', 'b']],
        ['a property named by a symbol in a class', 'const secret = Symbol("secret")\nclass Box {\n  constructor(v) { this[secret] = v }\n  open() { return this[secret] }\n}\nconst b = new Box(5)\nlet v = b.open(), k = Object.keys(b)', ['v', 'k', 'b']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('Map', () => {
    it.each([
        ['set, get, has and size', 'const m = new Map()\nm.set("a", 1).set("b", 2)\nlet a = m.get("a"), s = m.size, h = m.has("c"), none = m.get("c")', ['a', 's', 'h', 'none', 'm']],
        ['made from a list of pairs', 'const m = new Map([["a", 1], ["b", 2]])\nlet s = m.size, b = m.get("b")', ['s', 'b', 'm']],
        ['setting a key again keeps its place', 'const m = new Map([["a", 1], ["b", 2]])\nm.set("a", 9)\nconst keys = [...m.keys()], values = [...m.values()]', ['keys', 'values', 'm']],
        ['delete and clear', 'const m = new Map([["a", 1], ["b", 2]])\nlet d = m.delete("a"), d2 = m.delete("zzz"), s = m.size\nm.clear()\nlet s2 = m.size', ['d', 'd2', 's', 's2', 'm']],
        ['a key of any type', 'const o = {}, f = () => 1\nconst m = new Map()\nm.set(1, "number").set("1", "text").set(true, "bool").set(o, "object").set(f, "fn").set(null, "null").set(undefined, "undef")\nlet a = m.get(1), b = m.get("1"), c = m.get(true), d = m.get(o), e = m.get({}), g = m.get(f), h = m.get(null), i = m.get(undefined), s = m.size', ['a', 'b', 'c', 'd', 'e', 'g', 'h', 'i', 's']],
        ['NaN and -0 as keys', 'const m = new Map()\nm.set(NaN, "nan").set(-0, "zero")\nlet a = m.get(NaN), b = m.get(0), k = [...m.keys()].map(x => Object.is(x, -0))', ['a', 'b', 'k']],
        ['for...of over a Map', 'const m = new Map([["a", 1], ["b", 2]])\nconst out = []\nfor (const [k, v] of m) out.push(k + "=" + v)', ['out']],
        ['for...of over keys(), values() and entries()', 'const m = new Map([["a", 1], ["b", 2]])\nconst out = []\nfor (const k of m.keys()) out.push(k)\nfor (const v of m.values()) out.push(v)\nfor (const [k, v] of m.entries()) out.push(k + v)', ['out']],
        ['forEach', 'const m = new Map([["a", 1], ["b", 2]])\nconst out = []\nm.forEach((value, key, map) => out.push(key + value + (map === m)))', ['out']],
        ['spread and Array.from', 'const m = new Map([["a", 1], ["b", 2]])\nconst a = [...m], b = Array.from(m), c = Array.from(m.values(), v => v * 2), d = Object.fromEntries(m)', ['a', 'b', 'c', 'd']],
        ['a Map from an object and back', 'const m = new Map(Object.entries({ x: 1, y: 2 }))\nconst o = Object.fromEntries(m)\nlet s = m.size', ['o', 's', 'm']],
        ['a Map from another Map is a copy', 'const a = new Map([["k", 1]])\nconst b = new Map(a)\nb.set("k", 2)\nlet x = a.get("k"), y = b.get("k")', ['x', 'y']],
        ['counting words', 'const count = new Map()\nfor (const w of ["a", "b", "a", "c", "a"]) count.set(w, (count.get(w) ?? 0) + 1)\nconst top = [...count].sort((x, y) => y[1] - x[1])[0]', ['count', 'top']],
        ['a Map is not an object with those keys', 'const m = new Map([["a", 1]])\nlet k = Object.keys(m), j = JSON.stringify(m), dot = m.a, t = typeof m, i = m instanceof Map, s = String(m)', ['k', 'j', 'dot', 't', 'i', 's']],
        ['a Map prints its entries', 'console.log(new Map([["a", 1]]))', []],
        ['Map without new is an error', 'Map()', []],
        ['a Map from a list that does not hold pairs is an error', 'new Map([1])', []],
        ['a method of Map on something else is an error', 'Map.prototype.get.call({}, 1)', []],
        ['a class that extends Map', 'class Scores extends Map {\n  add(name, n) { return this.set(name, (this.get(name) ?? 0) + n) }\n}\nconst s = new Scores()\ns.add("ana", 2).add("ana", 3)\nlet a = s.get("ana"), i = s instanceof Map, n = s.size', ['a', 'i', 'n']],
        ['deleting while forEach runs', 'const m = new Map([["a", 1], ["b", 2], ["c", 3]])\nconst seen = []\nm.forEach((v, k) => { seen.push(k); m.delete("b") })', ['seen']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('Set', () => {
    it.each([
        ['each value once', 'const s = new Set([1, 2, 2, 3, 1])\nlet n = s.size, h = s.has(2), h2 = s.has(5)', ['n', 'h', 'h2', 's']],
        ['add and delete', 'const s = new Set()\ns.add(1).add(2).add(1)\nlet d = s.delete(1), d2 = s.delete(9), n = s.size', ['d', 'd2', 'n', 's']],
        ['removing doubles from a list', 'const list = [3, 1, 3, 2, 1]\nconst unique = [...new Set(list)]', ['unique']],
        ['the letters of a text', 'const letters = new Set("hello")\nlet n = letters.size\nconst list = [...letters]', ['n', 'list']],
        ['for...of and forEach', 'const s = new Set(["a", "b"])\nconst out = []\nfor (const v of s) out.push(v)\ns.forEach((v, again, set) => out.push(v + again + (set === s)))', ['out']],
        ['values, keys and entries', 'const s = new Set(["a", "b"])\nconst v = [...s.values()], k = [...s.keys()], e = [...s.entries()]', ['v', 'k', 'e']],
        ['objects are kept by identity', 'const a = { n: 1 }\nconst s = new Set([a, a, { n: 1 }])\nlet n = s.size, h = s.has(a), h2 = s.has({ n: 1 })', ['n', 'h', 'h2']],
        ['NaN is found', 'const s = new Set([NaN, NaN, 0, -0])\nlet n = s.size, h = s.has(NaN)', ['n', 'h']],
        ['clear', 'const s = new Set([1, 2])\ns.clear()\nlet n = s.size', ['n', 's']],
        ['a Set from a Set and from a Map', 'const a = new Set([1, 2])\nconst b = new Set(a)\nb.add(3)\nconst c = new Set(new Map([["k", 1]]).keys())\nlet x = a.size, y = b.size, z = [...c]', ['x', 'y', 'z']],
        ['Array.from a Set', 'const a = Array.from(new Set([1, 1, 2])), b = Array.from(new Set([1, 2]), n => n * 10)', ['a', 'b']],
        ['what two lists share', 'const a = new Set([1, 2, 3]), b = new Set([2, 3, 4])\nconst both = [...a].filter(x => b.has(x))', ['both']],
        ['a Set prints its values', 'console.log(new Set([1, "a"]))', []],
        ['Set without new is an error', 'Set([1])', []],
        ['typeof and instanceof', 'const s = new Set()\nlet t = typeof s, i = s instanceof Set, o = s instanceof Object, m = s instanceof Map', ['t', 'i', 'o', 'm']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('WeakMap and WeakSet', () => {
    it.each([
        ['a WeakMap keeps a value for an object', 'const w = new WeakMap()\nconst k = {}\nw.set(k, 1)\nlet a = w.get(k), h = w.has(k), h2 = w.has({}), d = w.delete(k), after = w.has(k)', ['a', 'h', 'h2', 'd', 'after']],
        ['private data in a WeakMap', 'const ages = new WeakMap()\nclass Person {\n  constructor(age) { ages.set(this, age) }\n  older() { ages.set(this, ages.get(this) + 1); return ages.get(this) }\n}\nlet r = new Person(5).older()', ['r']],
        ['a WeakMap only takes objects as keys', 'new WeakMap().set(1, 1)', []],
        ['a WeakSet', 'const seen = new WeakSet()\nconst a = {}, b = {}\nseen.add(a)\nlet x = seen.has(a), y = seen.has(b), d = seen.delete(a), z = seen.has(a)', ['x', 'y', 'd', 'z']],
        ['a WeakSet only takes objects', 'new WeakSet().add(1)', []],
        ['made from a list', 'const k = {}\nconst w = new WeakMap([[k, "v"]])\nconst s = new WeakSet([k])\nlet a = w.get(k), b = s.has(k)', ['a', 'b']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('Map and Set with iterators and generators', () => {
    it.each([
        ['keys() gives an iterator, asked one item at a time', 'const m = new Map([["a", 1], ["b", 2]])\nconst it = m.keys()\nconst first = it.next(), second = it.next(), third = it.next()\nlet t = typeof it.next, same = it[Symbol.iterator]() === it', ['first', 'second', 'third', 't', 'same']],
        ['a Map and a Set have Symbol.iterator', 'const m = new Map([["a", 1]]), s = new Set([7])\nconst a = m[Symbol.iterator]().next(), b = s[Symbol.iterator]().next()\nlet c = typeof m[Symbol.iterator], d = Symbol.iterator in s', ['a', 'b', 'c', 'd']],
        ['an entry added while the loop runs is visited', 'const s = new Set([1])\nconst out = []\nfor (const v of s) { out.push(v); if (v < 3) s.add(v + 1) }', ['out']],
        ['a pattern takes the first entries of a Map', 'const m = new Map([["a", 1], ["b", 2], ["c", 3]])\nconst [first, [key, value]] = m', ['first', 'key', 'value']],
        ['a Map made from a generator', 'function* pairs() { yield ["a", 1]; yield ["b", 2] }\nconst m = new Map(pairs())\nlet n = m.size, b = m.get("b")', ['n', 'b', 'm']],
        ['a Set made from a generator', 'function* numbers() { yield 1; yield 1; yield 2 }\nconst s = new Set(numbers())\nlet n = s.size', ['n', 's']],
        ['a generator that goes through a Map', 'const m = new Map([["a", 1], ["b", 2]])\nfunction* doubled() { for (const [key, value] of m) yield key + value * 2 }\nconst out = [...doubled()]', ['out']],
        ['yield* over a Set', 'function* all() { yield* new Set([1, 2]); yield 3 }\nconst out = [...all()]', ['out']],
        ['a class with a generator under Symbol.iterator', 'class Bag {\n  items = ["a", "b"];\n  *[Symbol.iterator]() { for (const item of this.items) yield item }\n}\nconst out = [...new Bag()]\nconst s = new Set(new Bag())\nlet n = s.size', ['out', 'n']],
        ['a class with a generator method and a #private list', 'class Queue {\n  #items = [1, 2, 3];\n  *each() { yield* this.#items }\n  static *twice(n) { yield n; yield n }\n}\nconst a = [...new Queue().each()], b = [...Queue.twice(5)]', ['a', 'b']],
        ['an object with a getter for its iterator items', 'const box = {\n  list: [1, 2],\n  get [Symbol.iterator]() { return () => this.list[Symbol.iterator]() }\n}\nconst out = [...box]', ['out']],
        ['a program symbol as a key next to Symbol.iterator', 'const id = Symbol("id")\nconst o = { [id]: 1, *[Symbol.iterator]() { yield this[id] } }\nconst out = [...o]\nlet keys = Object.keys(o).length, symbols = Object.getOwnPropertySymbols(o).length', ['out', 'keys', 'symbols']],
        ['a Set from a number is an error', 'new Set(5)', []],
        ['a Map from an object is an error', 'new Map({})', []],
        ['Object.fromEntries from a number is an error', 'Object.fromEntries(5)', []],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('Map, Set and frozen objects with dates, regular expressions and bound functions', () => {
    it.each([
        ['a date and a regular expression as keys of a Map', 'const day = new Date(2024, 0, 5), word = /a+/g\nconst m = new Map([[day, "day"], [word, "word"]])\nlet a = m.get(day), b = m.get(word), c = m.get(new Date(2024, 0, 5)), n = m.size', ['a', 'b', 'c', 'n']],
        ['the words of a text, each once', 'const words = new Set("the cat and the hat".match(/\\w+/g))\nconst list = [...words]\nlet n = words.size', ['list', 'n']],
        ['a frozen object in strict mode is an error', '"use strict"\nconst point = Object.freeze({ x: 1 })\npoint.x = 2', []],
        ['a new property on a frozen object in strict mode is an error', '"use strict"\nconst point = Object.freeze({ x: 1 })\npoint.y = 2', []],
        ['a frozen array cannot change', 'const list = Object.freeze([3, 1, 2])\nlet a, b\ntry { list.push(4) } catch (e) { a = e.message }\ntry { list.sort() } catch (e) { b = e.message }\nlet f = Object.isFrozen(list)', ['a', 'b', 'f', 'list']],
        ['a bound method keeps this for a getter and a #private field', 'class Counter {\n  #count = 0\n  get count() { return this.#count }\n  add() { this.#count++; return this.count }\n}\nconst c = new Counter()\nconst add = c.add.bind(c)\nadd()\nlet r = add(), n = add.name', ['r', 'n']],
        ['a tagged template gets frozen texts', 'function tag(texts) { return Object.isFrozen(texts) && Object.isFrozen(texts.raw) }\nlet f = tag`a${1}b`', ['f']],
        ['a copy of a Map and a Set', 'const m = new Map([["a", { n: 1 }]]), s = new Set([1, 2])\nconst m2 = structuredClone(m), s2 = structuredClone(s)\nlet same = m2.get("a") === m.get("a"), n = m2.get("a").n, size = s2.size', ['same', 'n', 'size']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('Classes, Map and Set with promises and async functions', () => {
    it.each([
        ['an async method reads a #private field after an await', 'class Shop {\n  #stock = 2\n  async buy() { await null; this.#stock--; return this.#stock }\n  get stock() { return this.#stock }\n}\nconst shop = new Shop()\nlet left\nshop.buy().then(n => { left = n; console.log(n, shop.stock) })\nconsole.log(shop.stock)', ['left']],
        ['a getter that gives a promise', 'const box = { get later() { return Promise.resolve(7) } }\nlet got\nbox.later.then(v => { got = v; console.log(v) })', ['got']],
        ['Promise.all over a Set', 'const jobs = new Set([Promise.resolve(1), 2, Promise.resolve(3)])\nlet out\nPromise.all(jobs).then(values => { out = values; console.log(values) })', ['out']],
        ['a Map filled by async code', 'const seen = new Map()\nasync function visit(name) { await null; seen.set(name, (seen.get(name) ?? 0) + 1) }\nvisit("a")\nvisit("b")\nvisit("a").then(() => console.log(seen.size, seen.get("a")))', ['seen']],
        ['a setter that runs inside a timer', 'const log = []\nconst o = { set value(v) { log.push(v) } }\nsetTimeout(() => { o.value = 2; console.log(log) }, 0)\no.value = 1', ['log']],
        ['a static async method', 'class Api {\n  static #calls = 0\n  static async load() { Api.#calls++; await null; return Api.#calls }\n}\nApi.load()\nApi.load().then(n => console.log(n))', []],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})
