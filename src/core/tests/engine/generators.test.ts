import { describe, expect, it } from 'vitest'
import { expectSameAsNode, runEngine } from '@/core/tests/run'

// Generator functions: function*, yield and yield*, and the generator objects they give.

const COUNT = 'function* count(to) {\n  for (let i = 1; i <= to; i++) yield i\n}\n'

describe('a generator pauses at each yield', () => {
    it.each([
        ['next() by hand', `${COUNT}const it = count(2)\nconst r = [it.next(), it.next(), it.next(), it.next()]`, ['r']],
        ['nothing runs until the first next()', 'const log = []\nfunction* g() { log.push("start"); yield 1; log.push("end") }\nconst it = g()\nlog.push("made")\nit.next()\nlog.push("first")\nit.next()', ['log']],
        ['the parameters are set at the call', 'const log = []\nfunction* g(a, b = log.push("default")) { yield a + b }\nconst it = g(1)\nlog.push("made")\nconst r = it.next().value', ['log', 'r']],
        ['return gives the last answer', 'function* g() { yield 1; return 2; yield 3 }\nconst it = g()\nconst r = [it.next(), it.next(), it.next()]', ['r']],
        ['a generator without yield', 'function* g() { return "x" }\nconst it = g()\nconst r = [it.next(), it.next()]', ['r']],
        ['an empty generator', 'function* g() {}\nconst r = [g().next(), [...g()]]', ['r']],
        ['yield without a value', 'function* g() { yield; yield undefined }\nconst r = [...g()]', ['r']],
        ['each call makes its own generator', `${COUNT}const a = count(3), b = count(3)\na.next()\na.next()\nconst r = [a.next().value, b.next().value]`, ['r']],
        ['it keeps its variables between calls', 'function* g() { let total = 0; while (true) { total += 10; yield total } }\nconst it = g()\nconst r = [it.next().value, it.next().value, it.next().value]', ['r']],
        ['a generator that never ends, stopped by break', 'function* naturals() { let n = 0; while (true) yield n++ }\nconst r = []\nfor (const n of naturals()) { if (n > 3) break; r.push(n) }', ['r']],
        ['yield in the middle of an expression', 'function* g() { const x = 1 + (yield "a") * 2; yield x }\nconst it = g()\nconst r = [it.next().value, it.next(5).value]', ['r']],
        ['yield inside if, while, try and switch', 'function* g(n) {\n  if (n > 0) { yield "if" }\n  let i = 0\n  while (i < 2) { yield "while" + i; i++ }\n  do { yield "do" } while (false)\n  try { yield "try" } finally { yield "finally" }\n  switch (n) { case 1: yield "case"; break; default: yield "default" }\n  for (const k in { a: 1 }) yield k\n  for (const x of [7]) yield x\n  label: { yield "label"; break label }\n}\nconst r = [...g(1)]', ['r']],
        ['yield as an argument, an item and a property', 'function* g() { const list = [yield 1, yield 2]; const o = { a: yield 3 }; return Math.max(yield 4, ...list, o.a) }\nconst it = g()\nconst r = [it.next().value, it.next(10).value, it.next(20).value, it.next(30).value, it.next(5)]', ['r']],
        ['yield in a template, a condition and a logical', 'function* g() { const t = `a${yield 1}b`; const c = (yield 2) ? "yes" : "no"; const l = (yield 3) || (yield 4); return [t, c, l] }\nconst it = g()\nit.next()\nit.next("X")\nit.next(0)\nit.next(null)\nconst r = it.next("end")', ['r']],
        ['what a paused generator leaves does not mix with the caller', 'function* g() { return 1 + (yield 2) }\nconst it = g()\nconst r = 100 + it.next().value + it.next(3).value', ['r']],
        ['two generators take turns', 'function* g(name) { yield name + 1; yield name + 2 }\nconst a = g("a"), b = g("b")\nconst r = [a.next().value, b.next().value, a.next().value, b.next().value]', ['r']],
        ['a generator that calls itself', 'function* walk(tree) { if (!tree) return; yield* walk(tree.left); yield tree.value; yield* walk(tree.right) }\nconst tree = { value: 2, left: { value: 1 }, right: { value: 3 } }\nconst r = [...walk(tree)]', ['r']],
        ['a closure made in a generator', 'function* g() { let n = 0; const add = () => ++n; yield add; yield n }\nconst it = g()\nconst add = it.next().value\nadd()\nadd()\nconst r = it.next().value', ['r']],
        ['fibonacci', 'function* fib() { let [a, b] = [0, 1]; while (true) { yield a; [a, b] = [b, a + b] } }\nconst r = []\nfor (const n of fib()) { if (n > 50) break; r.push(n) }', ['r']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('talking to a generator', () => {
    it.each([
        ['next(value) becomes the value of yield', 'function* g() { const a = yield "first"; const b = yield a + "!"; return [a, b] }\nconst it = g()\nconst r = [it.next("lost"), it.next("A"), it.next("B")]', ['r']],
        ['return(value) stops it', `${COUNT}const it = count(5)\nit.next()\nconst r = [it.return("stop"), it.next()]`, ['r']],
        ['return() before the first next()', `${COUNT}const it = count(5)\nconst r = [it.return(7), it.next()]`, ['r']],
        ['return() runs finally', 'const log = []\nfunction* g() { try { yield 1; yield 2 } finally { log.push("cleanup") } }\nconst it = g()\nit.next()\nconst r = it.return("bye")', ['log', 'r']],
        ['a yield in finally keeps it going', 'function* g() { try { yield 1 } finally { yield "cleanup" } }\nconst it = g()\nit.next()\nconst r = [it.return("bye"), it.next(), it.next()]', ['r']],
        ['a return in finally wins', 'function* g() { try { yield 1 } finally { return "from finally" } }\nconst it = g()\nit.next()\nconst r = it.return("bye")', ['r']],
        ['throw(error) is caught inside', 'function* g() { try { yield 1 } catch (error) { yield "caught " + error.message } yield "after" }\nconst it = g()\nit.next()\nconst r = [it.throw(new Error("oops")), it.next(), it.next()]', ['r']],
        ['throw(error) that nobody catches', 'function* g() { yield 1; yield 2 }\nconst it = g()\nit.next()\nlet message\ntry { it.throw(new Error("oops")) } catch (error) { message = error.message }\nconst r = it.next()', ['message', 'r']],
        ['throw() before the first next()', 'const log = []\nfunction* g() { log.push("ran"); yield 1 }\nconst it = g()\nlet message\ntry { it.throw(new Error("early")) } catch (error) { message = error.message }\nconst r = it.next()', ['log', 'message', 'r']],
        ['an error inside ends it', 'function* g() { yield 1; throw new RangeError("inside"); yield 2 }\nconst it = g()\nit.next()\nlet message\ntry { it.next() } catch (error) { message = error.name + ": " + error.message }\nconst r = it.next()', ['message', 'r']],
        ['an error nobody catches', 'function* g() { yield 1; null.x }\nfor (const x of g()) {}', []],
        ['a generator cannot wake itself', 'let it\nfunction* g() { yield 1; it.next() }\nit = g()\nit.next()\nit.next()', []],
        ['break in for...of runs finally', 'const log = []\nfunction* g() { try { yield 1; yield 2 } finally { log.push("cleanup") } }\nfor (const x of g()) { log.push(x); break }', ['log']],
        ['a pattern closes the generator', 'const log = []\nfunction* g() { try { yield 1; yield 2; yield 3 } finally { log.push("cleanup") } }\nconst [a, b] = g()\nconst it = g()\nconst [c] = it\nconst rest = it.next()', ['log', 'a', 'b', 'c', 'rest']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('yield* hands over to another iterable', () => {
    it.each([
        ['another generator', 'function* inner() { yield "a"; yield "b" }\nfunction* outer() { yield 1; yield* inner(); yield 2 }\nconst r = [...outer()]', ['r']],
        ['an array and a text', 'function* g() { yield* [1, 2]; yield* "hi" }\nconst r = [...g()]', ['r']],
        ['its value is what the inner one returns', 'function* inner() { yield 1; return "done" }\nfunction* outer() { const result = yield* inner(); yield result }\nconst r = [...outer()]', ['r']],
        ['next(value) goes to the inner one', 'function* inner() { const a = yield 1; return a * 2 }\nfunction* outer() { return yield* inner() }\nconst it = outer()\nit.next()\nconst r = it.next(21)', ['r']],
        ['return() goes to the inner one', 'const log = []\nfunction* inner() { try { yield 1 } finally { log.push("inner") } }\nfunction* outer() { try { yield* inner() } finally { log.push("outer") } }\nconst it = outer()\nit.next()\nconst r = it.return("x")', ['log', 'r']],
        ['throw() goes to the inner one', 'function* inner() { try { yield 1 } catch (error) { yield "inner caught" } }\nfunction* outer() { yield* inner(); yield "outer goes on" }\nconst it = outer()\nit.next()\nconst r = [it.throw(new Error("x")).value, it.next().value]', ['r']],
        ['an iterable the program wrote', 'const twice = { [Symbol.iterator]() { let i = 0; return { next: () => ({ value: i, done: i++ > 1 }) } } }\nfunction* g() { yield* twice; yield "end" }\nconst r = [...g()]', ['r']],
        ['something that cannot be gone through', 'function* g() { yield* 5 }\ng().next()', []],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('the ways to write a generator', () => {
    it.each([
        ['a function expression', 'const g = function* () { yield 1 }\nconst r = [...g()]', ['r']],
        ['a method of an object', 'const o = { base: 10, *items() { yield this.base; yield this.base + 1 } }\nconst r = [...o.items()]', ['r']],
        ['[Symbol.iterator] as a generator', 'const o = { list: ["a", "b"], *[Symbol.iterator]() { yield* this.list } }\nconst r = [...o]\nlet joined = ""\nfor (const x of o) joined += x', ['r', 'joined']],
        ['this in a generator called as a method', 'const o = { n: 3, *down() { while (this.n > 0) yield this.n-- } }\nconst r = [...o.down()]\nconst n = o.n', ['r', 'n']],
        ['hoisted like other functions', 'const r = [...g()]\nfunction* g() { yield "early" }', ['r']],
        ['a generator is not a constructor', 'function* g() {}\nnew g()', []],
        ['typeof and what it is', 'function* g() {}\nconst it = g()\nconst r = [typeof g, typeof it, typeof it.next, it[Symbol.iterator]() === it, String(it)]', ['r']],
        ['used by built-ins', 'function* g() { yield 3; yield 1; yield 2 }\nconst a = Array.from(g(), n => n * 2)\nconst m = Math.max(...g())\nconst o = Object.fromEntries((function* () { yield ["k", 1] })())', ['a', 'm', 'o']],
        ['arguments in a generator are its own', 'function* g(a, ...rest) { yield a; yield rest }\nconst r = [...g(1, 2, 3)]', ['r']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))

    it('says that async generators cannot run yet', () => {
        expect(() => runEngine('async function* g() { yield 1 }\nconst it = g()')).toThrow("can't run yet")
    })
})
