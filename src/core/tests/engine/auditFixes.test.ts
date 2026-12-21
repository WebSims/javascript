import { describe, it } from 'vitest'
import { expectSameAsNode } from '@/core/tests/run'

// What the audit (src/core/tests/audit) found and what was fixed for it. Each test runs the
// same code in Node and compares what both print.

describe('a paused call that wakes up at another place', () => {
    it.each([
        ['an error thrown into a generator inside a call', 'function* g() { try { yield 1 } catch (e) { console.log("caught", e); yield "recovered" } }\nconst it = g()\nit.next()\nconsole.log(it.throw("err"), it.next())'],
        ['a try around a yield, woken up deeper in an expression', 'function* g() { const out = [10, yield 1]; try { out.push([5, yield 2]) } catch (e) { out.push(e) } return out }\nconst it = g()\nit.next()\nit.next("a")\nconsole.log([0, [1, it.throw("T")]])'],
        ['a try around an await, in a call made inside an expression', 'async function f() { const r = [1, await 2]; try { r.push([1, 2, await Promise.reject(new Error("boom"))]) } catch (e) { r.push(e.message) } return r }\nconst all = [0, f()]\nall[1].then(v => console.log(v))'],
        ['optional chaining around a yield', 'function* g() { const o = null; return [1, o?.[yield 1], 2] }\nconst it = g()\nit.next()\nconsole.log([9, 8, it.next("k")])'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('for...in', () => {
    it.each([
        ['visits inherited properties after its own', 'const o = Object.create({ inherited: 1, shadow: 0 })\no.own = 2\no.shadow = 1\nfor (const k in o) console.log(k)'],
        ['visits what a function\'s prototype was given', 'function P() { this.x = 1 }\nP.prototype.m = function () {}\nfor (const k in new P()) console.log(k)'],
        ['skips the methods of a class and of JavaScript itself', 'class Q { m() {} }\nconst q = new Q()\nq.own = 1\nfor (const k in q) console.log(k)\nfor (const k in [7]) console.log(k)\nfor (const k in "ab") console.log(k)'],
        ['skips a hidden property that hides an inherited one', 'const base = { a: 1 }\nconst o = Object.create(base)\nObject.defineProperty(o, "a", { value: 2, enumerable: false })\nfor (const k in o) console.log(k)\nconsole.log("done")'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('new.target', () => {
    it.each([
        ['is undefined without new', 'function F() { if (!new.target) return "no new"; this.ok = true }\nconsole.log(F(), new F().ok)'],
        ['is the class that new was used on', 'class A { constructor() { this.type = new.target.name } }\nclass B extends A {}\nclass C extends B { constructor() { super(); this.c = new.target === C } }\nconsole.log(new A().type, new B().type, new C().type, new C().c)'],
        ['in an arrow function is the one around it', 'function F() { this.same = (() => new.target === F)() }\nconsole.log(new F().same)'],
        ['is undefined in a method', 'class A { m() { return new.target } }\nconsole.log(new A().m())'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('super() in a class that extends another', () => {
    it.each([
        ['this before super() is an error', 'class A {}\nclass B extends A { constructor() { this.y = 1; super() } }\ntry { new B() } catch (e) { console.log(e.name + ": " + e.message) }'],
        ['a constructor that never calls super() is an error', 'class A {}\nclass B extends A { constructor() { } }\ntry { new B() } catch (e) { console.log(e.name + ": " + e.message) }'],
        ['super() twice is an error', 'class A {}\nclass B extends A { constructor() { super(); super() } }\ntry { new B() } catch (e) { console.log(e.name + ": " + e.message) }'],
        ['a constructor that gives back its own object needs no super()', 'class A {}\nclass B extends A { constructor() { return { own: 1 } } }\nconsole.log(new B())'],
        ['super() called from an arrow function', 'class A { constructor() { this.a = 1 } }\nclass B extends A { constructor() { const f = () => super(); f(); this.b = 2 } }\nconsole.log(new B())'],
        ['this before super(), uncaught', 'class A {}\nclass B extends A { constructor() { this.y = 1; super() } }\nnew B()'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('built-ins the audit missed', () => {
    it.each([
        ['Object.keys, values and entries of null are errors', 'for (const f of [Object.keys, Object.values, Object.entries]) { try { f(null) } catch (e) { console.log(e.name + ": " + e.message) } }\ntry { Object.entries(undefined) } catch (e) { console.log(e.message) }'],
        ['toLocaleString of a list and an object', 'console.log([1, 2].toLocaleString(), [1234.5, null, "a"].toLocaleString(), ({}).toLocaleString(), [].toLocaleString())'],
        ['Object.prototype.toString names the kind of value', 'const t = v => Object.prototype.toString.call(v)\nconsole.log(t([]), t(null), t(new Date(0)), t(/x/), t(1), t(new Map()), t(Promise.resolve()), t((function* () {})()), t(Math), t(JSON), t(new Error("e")), t(() => 1))'],
        ['an object names itself with Symbol.toStringTag', 'class A { get [Symbol.toStringTag]() { return "Tagged" } }\nconsole.log(Object.prototype.toString.call(new A()), String(new A()), `${{ [Symbol.toStringTag]: "T" }}`)'],
        ['AggregateError', 'const e = new AggregateError([new Error("a"), new Error("b")], "multi")\nconsole.log(e.name, e.message, e.errors.length, e.errors[1].message, e instanceof Error, e instanceof AggregateError)'],
        ['Promise.any rejects with an AggregateError', 'Promise.any([Promise.reject(new Error("a"))]).catch(e => console.log(e.name, e.errors.length, e.message, e instanceof AggregateError))'],
        ['Promise.withResolvers', 'const { promise, resolve } = Promise.withResolvers()\npromise.then(v => console.log(v))\nresolve("done")\nconst other = Promise.withResolvers()\nother.promise.catch(e => console.log("caught", e))\nother.reject("no")\nother.resolve("ignored")'],
        ['matchAll gives an iterator', 'const found = "a1b2".matchAll(/\\d/g)\nconsole.log(typeof found.next, found[Symbol.iterator]() === found)\nconsole.log(found.next().value[0], [...found].map(m => m[0] + "@" + m.index), found.next().done)\nfor (const m of "x1y2".matchAll(/[a-z](\\d)/g)) console.log(m[1])'],
        ['Map.groupBy', 'const groups = Map.groupBy([1, 2, 3, 4, 5], x => x % 2 ? "odd" : "even")\nconsole.log(groups.get("odd"), groups.get("even"), groups.size, [...groups.keys()])\nconst key = {}\nconsole.log(Map.groupBy(["a", "b"], () => key).get(key))'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('two sets worked together', () => {
    it.each([
        ['union, intersection and difference', 'const a = new Set([1, 2, 3]), b = new Set([4, 3, 2])\nconsole.log([...a.union(b)], [...a.intersection(b)], [...a.difference(b)], [...a.symmetricDifference(b)], a.size, b.size)'],
        ['the smaller set gives the order of an intersection', 'console.log([...new Set([1, 2, 3, 4]).intersection(new Set([4, 1]))], [...new Set([4, 1]).intersection(new Set([1, 2, 3, 4]))])'],
        ['comparing sets', 'const a = new Set([1, 2]), b = new Set([1, 2, 3])\nconsole.log(a.isSubsetOf(b), b.isSubsetOf(a), b.isSupersetOf(a), a.isSupersetOf(b), a.isDisjointFrom(new Set([9])), a.isDisjointFrom(b))'],
        ['with the keys of a map', 'const m = new Map([["a", 1], ["b", 2]])\nconsole.log([...new Set(["a", "z"]).intersection(m)], [...new Set(["z"]).union(m)])'],
        ['a new set each time', 'const a = new Set([1])\nconst u = a.union(new Set([2]))\nu.add(3)\nconsole.log(a.size, u.size, u instanceof Set)'],
    ])('%s', (_, code) => expectSameAsNode(code))
})
