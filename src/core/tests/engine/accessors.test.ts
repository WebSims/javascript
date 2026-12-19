import { describe, it } from 'vitest'
import { expectSameAsNode } from '@/core/tests/run'

// Getters and setters, and the built-ins that say how a property or an object behaves.
// Each test runs the same code in Node and compares.

describe('getters and setters in an object', () => {
    it.each([
        ['a getter runs when the property is read', 'const r = { w: 2, h: 3, get area() { return this.w * this.h } }\nlet a = r.area', ['a', 'r']],
        ['a getter reads the values of now', 'const r = { w: 2, get double() { return this.w * 2 } }\nlet a = r.double\nr.w = 5\nlet b = r.double', ['a', 'b']],
        ['a setter runs when the property is written', 'const u = { _n: "a", set name(v) { this._n = v.toUpperCase() } }\nu.name = "bo"\nlet a = u._n, b = u.name', ['a', 'b', 'u']],
        ['a getter and a setter for one property', 'const t = { c: 0, get f() { return this.c * 9 / 5 + 32 }, set f(v) { this.c = (v - 32) * 5 / 9 } }\nt.f = 212\nlet a = t.c, b = t.f', ['a', 'b', 't']],
        ['an assignment gives back the value, not what the setter returns', 'const o = { set x(v) { return 99 } }\nlet a = (o.x = 5)', ['a']],
        ['writing a property that only has a getter does nothing', 'const o = { get x() { return 1 } }\no.x = 5\nlet a = o.x', ['a']],
        ['writing a getter-only property is an error in strict mode', '"use strict"\nconst o = { get x() { return 1 } }\no.x = 5', []],
        ['reading a property that only has a setter is undefined', 'const o = { set x(v) {} }\nlet a = o.x', ['a']],
        ['+= reads with the getter and writes with the setter', 'const log = []\nconst o = { _v: 1, get v() { log.push("get"); return this._v }, set v(x) { log.push("set " + x); this._v = x } }\no.v += 2\no.v++\nlet a = o._v', ['a', 'log']],
        ['a getter with a computed name', 'const k = "size"\nconst o = { items: [1, 2], get [k]() { return this.items.length } }\nlet a = o.size', ['a']],
        ['a getter that throws', 'const o = { get x() { throw new Error("no x") } }\nlet m\ntry { o.x } catch (e) { m = e.message }', ['m']],
        ['an error from a getter that nobody catches', 'const o = { get x() { throw new TypeError("no x") } }\no.x', []],
        ['a getter calls another getter', 'const o = { a: 2, get b() { return this.a + 1 }, get c() { return this.b * 2 } }\nlet r = o.c', ['r']],
        ['a getter is used by a method call', 'const o = { get hi() { return () => "hi" } }\nlet a = o.hi()', ['a']],
        ['a getter keeps the memory of the call it was made in', 'function make() { let n = 0; return { get next() { return ++n } } }\nconst c = make()\nc.next\nlet a = c.next', ['a']],
        ['Object.keys, values and entries run the getter', 'const o = { a: 1, get b() { return 2 } }\nlet k = Object.keys(o), v = Object.values(o), e = Object.entries(o)', ['k', 'v', 'e']],
        ['JSON.stringify runs the getter', 'const o = { a: 1, get b() { return this.a + 1 } }\nlet j = JSON.stringify(o)', ['j']],
        ['spread copies the answer of a getter as a plain value', 'const o = { a: 1, get b() { return this.a + 1 } }\nconst c = { ...o }\no.a = 10\nlet x = c.b', ['c', 'x']],
        ['Object.assign runs getters of the source and setters of the target', 'const log = []\nconst from = { get a() { log.push("get"); return 1 } }\nconst to = { set a(v) { log.push("set " + v) } }\nObject.assign(to, from)', ['log']],
        ['destructuring runs the getter', 'const o = { get a() { return 7 } }\nconst { a } = o', ['a']],
        ['for...in lists a getter', 'const o = { a: 1, get b() { return 2 } }\nconst seen = []\nfor (const k in o) seen.push(k + "=" + o[k])', ['seen']],
        ['a getter prints as a getter', 'const o = { a: 1, get b() { return 2 }, set c(v) {}, get d() { return 1 }, set d(v) {} }\nconsole.log(o)', []],
        ['a later property with the same name replaces a getter', 'const o = { get a() { return 1 }, a: 2 }\nlet x = o.a', ['x', 'o']],
        ['a getter found on the prototype runs with the object as this', 'const base = { get id() { return this.n * 2 } }\nconst o = Object.create(base)\no.n = 4\nlet a = o.id', ['a']],
        ['a setter found on the prototype runs in place of a new property', 'const base = { set v(x) { this._v = x * 2 } }\nconst o = Object.create(base)\no.v = 4\nlet k = Object.keys(o), a = o._v', ['k', 'a']],
        ['super in a getter', 'const base = { get name() { return "base" } }\nconst o = { __proto__: base, get name() { return super.name + "+" } }\nlet a = o.name', ['a']],
        ['hasOwnProperty and in see a getter', 'const o = { get a() { return undefined } }\nlet x = o.hasOwnProperty("a"), y = "a" in o', ['x', 'y']],
        ['deleting a getter', 'const o = { get a() { return 1 } }\ndelete o.a\nlet x = o.a, k = Object.keys(o)', ['x', 'k']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('getters and setters in a class', () => {
    it.each([
        ['a getter', 'class R {\n  constructor(w, h) { this.w = w; this.h = h }\n  get area() { return this.w * this.h }\n}\nconst r = new R(2, 3)\nlet a = r.area', ['a', 'r']],
        ['a getter and a setter', 'class T {\n  c = 0\n  get f() { return this.c * 9 / 5 + 32 }\n  set f(v) { this.c = (v - 32) * 5 / 9 }\n}\nconst t = new T()\nt.f = 212\nlet a = t.f', ['a', 't']],
        ['a setter that checks the value', 'class Age {\n  #v = 0\n  get value() { return this.#v }\n  set value(n) { if (n < 0) throw new RangeError("too small"); this.#v = n }\n}\nconst a = new Age()\na.value = 5\nlet x = a.value, m\ntry { a.value = -1 } catch (e) { m = e.name + ": " + e.message }', ['x', 'm']],
        ['a getter is not a property of the object itself', 'class A { get x() { return 1 } }\nconst a = new A()\nlet k = Object.keys(a), own = a.hasOwnProperty("x"), has = "x" in a, j = JSON.stringify(a)', ['k', 'own', 'has', 'j']],
        ['a getter-only property cannot be written in a class', 'class P { get a() { return 1 } }\nnew P().a = 2', []],
        ['a static getter and setter', 'class C {\n  static #v = 1\n  static get v() { return C.#v }\n  static set v(x) { C.#v = x * 2 }\n}\nC.v = 5\nlet a = C.v', ['a']],
        ['a child class takes the getter of its parent', 'class A { get kind() { return "a:" + this.n } }\nclass B extends A { n = 1 }\nlet r = new B().kind', ['r']],
        ['a child class overrides a getter and calls super', 'class A { get name() { return "A" } }\nclass B extends A { get name() { return super.name + "B" } }\nlet r = new B().name', ['r']],
        ['a getter with a computed name', 'const key = "full"\nclass P {\n  first = "Ana"\n  get [key + "Name"]() { return this.first + " B" }\n}\nlet r = new P().fullName', ['r']],
        ['a getter used with ++', 'class C {\n  #n = 0\n  get n() { return this.#n }\n  set n(v) { this.#n = v }\n}\nconst c = new C()\nc.n++\nc.n += 10\nlet r = c.n', ['r']],
        ['methods of a class are not listed', 'class A { m() {} get g() { return 1 } static s() {} }\nlet a = Object.keys(A.prototype), b = Object.keys(A), c = Object.getOwnPropertyNames(A.prototype)', ['a', 'b', 'c']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('Object.defineProperty', () => {
    it.each([
        ['a read-only property', 'const o = {}\nObject.defineProperty(o, "x", { value: 1, writable: false })\no.x = 2\nlet a = o.x', ['a']],
        ['a property that is not listed', 'const o = { a: 1 }\nObject.defineProperty(o, "x", { value: 1 })\nlet k = Object.keys(o), n = Object.getOwnPropertyNames(o), j = JSON.stringify(o), has = "x" in o\nconst seen = []\nfor (const key in o) seen.push(key)', ['k', 'n', 'j', 'has', 'seen', 'o']],
        ['a listed property', 'const o = {}\nObject.defineProperty(o, "x", { value: 1, enumerable: true })', ['o']],
        ['a getter', 'const o = { n: 2 }\nObject.defineProperty(o, "double", { get() { return this.n * 2 }, enumerable: true })\nlet a = o.double', ['a', 'o']],
        ['a getter and a setter', 'const o = { _v: 1 }\nObject.defineProperty(o, "v", { get() { return this._v }, set(x) { this._v = x + 1 } })\no.v = 5\nlet a = o.v', ['a']],
        ['writing a read-only property is an error in strict mode', '"use strict"\nconst o = {}\nObject.defineProperty(o, "x", { value: 1 })\no.x = 2', []],
        ['a fixed property cannot be deleted', 'const o = {}\nObject.defineProperty(o, "x", { value: 1 })\nlet d = delete o.x, a = o.x', ['d', 'a']],
        ['a fixed property cannot be defined again', 'const o = {}\nObject.defineProperty(o, "a", { value: 1 })\nObject.defineProperty(o, "a", { value: 2 })', []],
        ['the same value can be defined again', 'const o = {}\nObject.defineProperty(o, "a", { value: 1 })\nObject.defineProperty(o, "a", { value: 1 })\nlet a = o.a', ['a']],
        ['a configurable property can be defined again', 'const o = {}\nObject.defineProperty(o, "a", { value: 1, configurable: true })\nObject.defineProperty(o, "a", { value: 2, enumerable: true })', ['o']],
        ['changing only one thing of a property keeps the rest', 'const o = { a: 1 }\nObject.defineProperty(o, "a", { writable: false })\no.a = 2\nlet d = Object.getOwnPropertyDescriptor(o, "a")', ['o', 'd']],
        ['a getter and a value together are an error', 'Object.defineProperty({}, "a", { get() {}, value: 1 })', []],
        ['on something that is not an object', 'Object.defineProperty(1, "a", {})', []],
        ['it gives back the object', 'const o = {}\nlet same = Object.defineProperty(o, "a", { value: 1 }) === o', ['same']],
        ['defineProperties', 'const o = Object.defineProperties({}, { a: { value: 1, enumerable: true }, b: { get() { return this.a + 1 }, enumerable: true } })\nlet b = o.b', ['o', 'b']],
        ['getOwnPropertyDescriptor of a plain property', 'let d = Object.getOwnPropertyDescriptor({ a: 1 }, "a"), none = Object.getOwnPropertyDescriptor({}, "a")', ['d', 'none']],
        ['getOwnPropertyDescriptor of a getter', 'const d = Object.getOwnPropertyDescriptor({ get a() { return 1 } }, "a")\nlet t = typeof d.get, s = d.set, e = d.enumerable, c = d.configurable, k = Object.keys(d)', ['t', 's', 'e', 'c', 'k']],
        ['getOwnPropertyDescriptors', 'let d = Object.getOwnPropertyDescriptors({ a: 1, b: "x" })', ['d']],
        ['the descriptor of an array', 'let a = Object.getOwnPropertyDescriptor([5], "0"), b = Object.getOwnPropertyDescriptor([5], "length")', ['a', 'b']],
        ['getOwnPropertyNames', 'let a = Object.getOwnPropertyNames({ x: 1, y: 2 }), b = Object.getOwnPropertyNames(["p"]), c = Object.getOwnPropertyNames("ab")', ['a', 'b', 'c']],
        ['propertyIsEnumerable', 'const o = { a: 1 }\nObject.defineProperty(o, "b", { value: 2 })\nlet x = o.propertyIsEnumerable("a"), y = o.propertyIsEnumerable("b"), z = o.propertyIsEnumerable("c"), w = [1].propertyIsEnumerable("length")', ['x', 'y', 'z', 'w']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('freezing and sealing', () => {
    it.each([
        ['a frozen object does not change', 'const o = Object.freeze({ a: 1 })\no.a = 2\no.b = 3\ndelete o.a\nlet f = Object.isFrozen(o)', ['o', 'f']],
        ['changing a frozen object is an error in strict mode', '"use strict"\nconst o = Object.freeze({ a: 1 })\no.a = 2', []],
        ['adding to a frozen object is an error in strict mode', '"use strict"\nconst o = Object.freeze({ a: 1 })\no.b = 2', []],
        ['deleting from a frozen object is an error in strict mode', '"use strict"\nconst o = Object.freeze({ a: 1 })\ndelete o.a', []],
        ['freeze gives back the same object', 'const o = { a: 1 }\nlet same = Object.freeze(o) === o', ['same']],
        ['freezing is not deep', 'const o = Object.freeze({ inner: { n: 1 } })\no.inner.n = 2', ['o']],
        ['a frozen array', 'const a = Object.freeze([1, 2])\na[0] = 9\na.length = 0\nlet f = Object.isFrozen(a)', ['a', 'f']],
        ['push on a frozen array is an error', 'const a = Object.freeze([1])\na.push(2)', []],
        ['pop on a frozen array is an error', 'const a = Object.freeze([1])\na.pop()', []],
        ['sort on a frozen array is an error', 'const a = Object.freeze([2, 1])\na.sort()', []],
        ['reading a frozen array still works', 'const a = Object.freeze([3, 1, 2])\nconst b = [...a].sort(), c = a.map(n => n * 2), d = a.slice(1)', ['b', 'c', 'd']],
        ['a sealed object can change values but not grow or shrink', 'const o = Object.seal({ a: 1 })\no.a = 2\no.b = 3\nlet d = delete o.a, s = Object.isSealed(o), f = Object.isFrozen(o)', ['o', 'd', 's', 'f']],
        ['preventExtensions', 'const o = Object.preventExtensions({ a: 1 })\no.b = 2\no.a = 5\ndelete o.a\nlet e = Object.isExtensible(o), e2 = Object.isExtensible({})', ['o', 'e', 'e2']],
        ['an object that is not frozen', 'let a = Object.isFrozen({ a: 1 }), b = Object.isSealed({}), c = Object.isFrozen(1), d = Object.isFrozen(Object.preventExtensions({}))', ['a', 'b', 'c', 'd']],
        ['frozen by hand', 'const o = { a: 1 }\nObject.defineProperty(o, "a", { writable: false, configurable: false })\nObject.preventExtensions(o)\nlet f = Object.isFrozen(o), s = Object.isSealed(o)', ['f', 's']],
        ['freeze on a value that is not an object', 'let a = Object.freeze(5), b = Object.freeze("x")', ['a', 'b']],
        ['defineProperty on a frozen object', 'const o = Object.freeze({ a: 1 })\nObject.defineProperty(o, "b", { value: 1 })', []],
        ['Object.assign into a frozen object is an error', 'Object.assign(Object.freeze({ a: 1 }), { a: 2 })', []],
        ['the descriptor of a frozen property', 'let d = Object.getOwnPropertyDescriptor(Object.freeze({ a: 1 }), "a")', ['d']],
        ['a class can freeze its objects', 'class Point {\n  constructor(x, y) { this.x = x; this.y = y; Object.freeze(this) }\n}\nconst p = new Point(1, 2)\np.x = 9', ['p']],
        ['a const object can change but a frozen one cannot', 'const a = { n: 1 }\na.n = 2\nconst b = Object.freeze({ n: 1 })\nb.n = 2', ['a', 'b']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('prototypes', () => {
    it.each([
        ['Object.create', 'const base = { hi() { return "hi " + this.n } }\nconst o = Object.create(base)\no.n = 1\nlet a = o.hi(), p = Object.getPrototypeOf(o) === base, k = Object.keys(o)', ['a', 'p', 'k']],
        ['Object.create(null)', 'const o = Object.create(null)\no.a = 1\nlet p = Object.getPrototypeOf(o), t = typeof o.toString, k = Object.keys(o)', ['p', 't', 'k']],
        ['Object.create with properties', 'const o = Object.create({ base: 1 }, { a: { value: 2, enumerable: true }, hidden: { value: 3 } })\nlet a = o.a, h = o.hidden, b = o.base', ['o', 'a', 'h', 'b']],
        ['Object.create with something else is an error', 'Object.create(1)', []],
        ['getPrototypeOf', 'class A {}\nlet a = Object.getPrototypeOf(new A()) === A.prototype, b = Object.getPrototypeOf({}) === Object.prototype, c = Object.getPrototypeOf([]) === Array.prototype, d = Object.getPrototypeOf(Object.prototype), e = Object.getPrototypeOf("x") === String.prototype', ['a', 'b', 'c', 'd', 'e']],
        ['setPrototypeOf', 'const base = { kind: "base" }\nconst o = { n: 1 }\nlet same = Object.setPrototypeOf(o, base) === o, k = o.kind', ['same', 'k', 'o']],
        ['setPrototypeOf on a closed object is an error', 'Object.setPrototypeOf(Object.freeze({}), {})', []],
        ['isPrototypeOf', 'const base = {}\nconst o = Object.create(base)\nlet a = base.isPrototypeOf(o), b = o.isPrototypeOf(base), c = Object.prototype.isPrototypeOf(o)', ['a', 'b', 'c']],
        ['__proto__ in an object literal', 'const base = { hi() { return "hi" } }\nconst o = { __proto__: base, a: 1 }\nlet r = o.hi(), k = Object.keys(o), p = Object.getPrototypeOf(o) === base', ['r', 'k', 'p']],
        ['__proto__: null', 'const o = { __proto__: null, a: 1 }\nlet p = Object.getPrototypeOf(o)', ['p', 'o']],
        ['reading and writing __proto__', 'const base = { kind: "b" }\nconst o = {}\nlet a = o.__proto__ === Object.prototype\no.__proto__ = base\nlet k = o.kind, keys = Object.keys(o)', ['a', 'k', 'keys']],
        ['a method taken from the prototype uses the object', 'const proto = { describe() { return this.name + " is " + this.age } }\nconst a = Object.create(proto), b = Object.create(proto)\na.name = "A"; a.age = 1\nb.name = "B"; b.age = 2\nlet x = a.describe(), y = b.describe()', ['x', 'y']],
        ['the own property hides the one on the prototype', 'const base = { n: 1 }\nconst o = Object.create(base)\nlet before = o.n\no.n = 2\nlet after = o.n, kept = base.n', ['before', 'after', 'kept']],
        ['a read-only property on the prototype stops the write', 'const base = {}\nObject.defineProperty(base, "x", { value: 1 })\nconst o = Object.create(base)\no.x = 2\nlet a = o.x, k = Object.keys(o)', ['a', 'k']],
        ['Object.is', 'let a = Object.is(NaN, NaN), b = Object.is(0, -0), c = Object.is("a", "a"), d = Object.is({}, {}), e = NaN === NaN', ['a', 'b', 'c', 'd', 'e']],
        ['Object.hasOwn', 'const o = Object.create({ up: 1 })\no.own = 2\nlet a = Object.hasOwn(o, "own"), b = Object.hasOwn(o, "up"), c = Object.hasOwn([5], 0)', ['a', 'b', 'c']],
        ['valueOf of an object is the object', 'const o = {}\nlet same = o.valueOf() === o', ['same']],
        ['Object.prototype.toString', 'const t = Object.prototype.toString\nlet a = t.call([]), b = t.call({}), c = t.call(null), d = t.call(undefined), e = t.call(1), f = t.call("s"), g = t.call(() => 1), h = t.call(new Map()), i = t.call(new Error("x"))', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})
