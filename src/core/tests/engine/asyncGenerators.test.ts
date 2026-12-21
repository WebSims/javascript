import { describe, it } from 'vitest'
import { expectSameAsModule, expectSameAsNode } from '@/core/tests/run'

// `async function*` makes an async generator: a generator whose code can wait at an await, so
// next() gives a promise for `{ value, done }`. A `for await` loop takes its items one at a
// time. Each test runs the same code in Node and compares. Many print from a chain of `.then`
// beside the generator: the order of the lines says that every yield, return and wait takes
// as many turns of the microtask queue as in JavaScript.

// Prints a, b, c… one per turn of the microtask queue, to see what runs between them.
const TURNS = `const T = n => { let p = Promise.resolve(); for (const c of 'abcdefghijkl'.slice(0, n)) p = p.then(() => console.log(c)) }\n`

describe('a for await loop over an async generator', () => {
    it.each([
        ['items one at a time', 'async function* count() { yield 1; yield 2 }\nasync function f() { for await (const n of count()) console.log(n); console.log(\'end\') }\nf(); console.log(\'main\')'],
        ['an await between the items', 'const sleep = (ms, v) => new Promise(r => setTimeout(r, ms, v))\nasync function* slow() { const a = await sleep(20, \'a\'); yield a; yield await sleep(10, \'b\') }\nasync function f() { for await (const x of slow()) console.log(x) }\nf()'],
        ['a loop with await inside the generator', 'async function* pages() { for (let page = 1; page <= 3; page++) { await null; yield \'page \' + page } }\nasync function f() { const all = []; for await (const p of pages()) all.push(p); console.log(all) }\nf()'],
        ['parameters, a default and arguments', 'async function* g(a, b = 2) { yield a + b; yield arguments.length }\nasync function f() { for await (const x of g(1)) console.log(x) }\nf()'],
        ['a method, a class with Symbol.asyncIterator, a static one', 'const obj = { async *items() { yield \'a\'; yield \'b\' } }\nclass Box { constructor() { this.items = [\'x\', \'y\'] } async *[Symbol.asyncIterator]() { for (const item of this.items) { await null; yield item } } static async *range(n) { for (let i = 0; i < n; i++) yield i } }\nasync function f() { for await (const x of obj.items()) console.log(x); for await (const x of new Box()) console.log(x); for await (const n of Box.range(2)) console.log(n) }\nf()'],
        ['one async generator reads another', 'async function* inner() { yield 1; yield 2 }\nasync function* outer() { for await (const x of inner()) yield x * 10 }\nasync function f() { for await (const x of outer()) console.log(x) }\nf()'],
        ['a generator that never ends, left with break', 'async function* ticks() { let n = 0; while (true) { await new Promise(r => setTimeout(r, 10)); yield ++n } }\nasync function f() { for await (const t of ticks()) { console.log(t); if (t === 3) break } console.log(\'stopped\') }\nf()'],
        ['an error thrown in the generator', 'async function* g() { throw new Error(\'bad\') }\nasync function f() { try { for await (const x of g()) console.log(x) } catch (e) { console.log(\'caught\', e.message) } }\nf()'],
        ['a rejected promise at a yield throws inside the generator', 'async function* g() { try { yield Promise.reject(new Error(\'no\')) } catch (e) { console.log(\'inside\', e.message); yield \'fine\' } }\nasync function f() { for await (const x of g()) console.log(x) }\nf()'],
        ['an error in the loop body runs the generator\'s finally', 'async function* g() { try { yield 1; yield 2 } finally { await null; console.log(\'cleanup\') } }\nasync function f() { try { for await (const x of g()) throw new Error(\'body \' + x) } catch (e) { console.log(e.message) } }\nf()'],
        ['return in the loop body waits for a slow finally', 'async function* g() { try { yield 1 } finally { await null; console.log(\'slow cleanup\') } }\nasync function f() { for await (const x of g()) { return \'early\' } }\nf().then(console.log)'],
    ])('%s', (_, code) => expectSameAsNode(code.includes('T(') ? TURNS + code : code))
})

describe('next(), return() and throw() of an async generator', () => {
    it.each([
        ['next() gives a promise for { value, done }', 'async function* count() { yield 1; yield 2 }\nasync function f() { const gen = count(); console.log(await gen.next()); console.log(await gen.next()); console.log(await gen.next()); console.log(await gen.next()) }\nf()'],
        ['what next(value) sends becomes the value of the yield', 'async function* g() { const got = yield 1; console.log(\'got\', got); const again = yield got * 2; return again }\nasync function f() { const it = g(); console.log(await it.next(\'ignored\')); console.log(await it.next(10)); console.log(await it.next(\'end\')) }\nf()'],
        ['a yield without a value', 'async function* g() { console.log(\'start\'); const x = yield; console.log(\'x\', x); yield }\nconst it = g()\nit.next(\'a\').then(r => { console.log(r); return it.next(\'b\') }).then(r => { console.log(r); return it.next(\'c\') }).then(r => console.log(r))'],
        ['several next() before the first answer', 'async function* g() { yield 1; yield 2; yield 3 }\nasync function f() { const it = g(); const all = await Promise.all([it.next(), it.next(), it.next(), it.next()]); console.log(all) }\nf()'],
        ['throw() is caught inside', 'async function* g() { try { yield 1 } catch (e) { console.log(\'caught\', e); yield 9 } }\nconst it = g()\nit.next().then(r => console.log(r)); it.throw(\'boom\').then(r => console.log(r)); it.next().then(r => console.log(r))'],
        ['throw() before the first next() ends it', 'async function* g() { yield 1; yield 2 }\nconst it = g()\nit.throw(new Error(\'early\')).catch(e => console.log(\'rejected\', e.message)); it.next().then(r => console.log(r))'],
        ['an error after a yield rejects that next()', 'async function* g() { yield 1; throw new Error(\'late\') }\nconst it = g()\nit.next().then(r => console.log(r)); it.next().catch(e => console.log(\'rejected\', e.message)); it.next().then(r => console.log(r))'],
        ['after the end', 'async function* g() { yield 1 }\nasync function f() { const it = g(); await it.next(); await it.next(); console.log(await it.next(), await it.return(5)); try { await it.throw(new Error(\'t\')) } catch (e) { console.log(\'thrown\', e.message) } }\nf()'],
        ['return() with a promise', 'async function* g() { yield 1 }\nconst it = g()\nit.next().then(async r => { console.log(r); console.log(await it.return(Promise.resolve(\'r\'))); console.log(await it.next()) })'],
        ['next() from inside the generator gets in line', 'let it\nasync function* g() { const r = it.next(); r.then(v => console.log(\'inner\', v)); yield 1; yield 2 }\nit = g()\nit.next().then(v => console.log(\'outer\', v))'],
        ['two generators that wait side by side', 'const sleep = ms => new Promise(r => setTimeout(r, ms))\nasync function* a() { await sleep(30); yield \'a\' }\nasync function* b() { await sleep(10); yield \'b\' }\nasync function f() { const [x, y] = await Promise.all([a().next(), b().next()]); console.log(x.value, y.value) }\nf()'],
        ['what kind of object it is', 'async function* g() { yield 1 }\nconst it = g()\nconsole.log(typeof it.next, it[Symbol.asyncIterator]() === it, Object.prototype.toString.call(it), typeof it[Symbol.iterator], String(it))\nconsole.log(g(), [g()], { it: g() })'],
        ['return in a try with catch and finally', 'async function* g() { try { return await Promise.reject(new Error(\'x\')) } catch (e) { return \'saved \' + e.message } finally { console.log(\'fin\') } }\ng().next().then(r => console.log(r))'],
        ['a returned promise that is rejected is caught inside', 'async function* g() { try { return Promise.reject(new Error(\'x\')) } catch (e) { return \'saved \' + e.message } }\ng().next().then(r => console.log(r), e => console.log(\'rej\', e.message))'],
    ])('%s', (_, code) => expectSameAsNode(code.includes('T(') ? TURNS + code : code))
})

describe('what runs first with an async generator', () => {
    it.each([
        ['an item takes turns on its way to the loop', 'async function* g() { yield 1 }\nasync function f() { for await (const x of g()) console.log(x); console.log(\'after\') }\nf(); T(7)'],
        ['a promise as the item', 'async function* g() { yield Promise.resolve(1); yield 2 }\nasync function f() { for await (const x of g()) console.log(x); console.log(\'after\') }\nf(); T(8)'],
        ['break runs the finally', 'async function* g() { try { yield 1; yield 2 } finally { console.log(\'cleanup\') } }\nasync function f() { for await (const x of g()) { console.log(x); break } console.log(\'after\') }\nf(); T(7)'],
        ['three next() in a row, with a return value', 'async function* g() { yield 1; return 5 }\nconst it = g()\nit.next().then(r => console.log(\'1\', r)); it.next().then(r => console.log(\'2\', r)); it.next().then(r => console.log(\'3\', r))\nT(6)'],
        ['four next() in a row', 'async function* g() { yield 1; yield 2; yield 3 }\nconst it = g()\nit.next().then(r => console.log(r)); it.next().then(r => console.log(r)); it.next().then(r => console.log(r)); it.next().then(r => console.log(r))\nT(9)'],
        ['return() before the first next()', 'async function* g() { yield 1; yield 2 }\nconst it = g()\nit.return(7).then(r => console.log(r)); it.next().then(r => console.log(r))\nT(3)'],
        ['return() at a yield runs the finally', 'async function* g() { try { yield 1; yield 2 } finally { console.log(\'fin\') } }\nconst it = g()\nit.next().then(r => console.log(r)); it.return(\'x\').then(r => console.log(r)); it.next().then(r => console.log(r))\nT(5)'],
        ['return() while the code waits at an await', 'async function* g() { await null; yield 1; await null; yield 2 }\nconst it = g()\nit.next().then(r => console.log(r)); it.return(\'stop\').then(r => console.log(r)); it.next().then(r => console.log(r))\nT(8)'],
        ['a yield in the finally after return()', 'async function* g() { try { yield 1 } finally { yield \'cleanup\'; console.log(\'really done\') } }\nconst it = g()\nit.next().then(r => console.log(r)); it.return(\'stop\').then(r => console.log(r)); it.next().then(r => console.log(r)); it.next().then(r => console.log(r))\nT(8)'],
        ['return() with a rejected promise before the start', 'async function* g() { yield 1 }\nconst it = g()\nit.return(Promise.reject(new Error(\'r\'))).catch(e => console.log(\'rejected\', e.message)); it.next().then(r => console.log(r))\nT(5)'],
        ['return() with a rejected promise at a yield throws there', 'async function* g() { try { yield 1 } catch (e) { console.log(\'in\', e.message) } yield 2 }\nconst it = g()\nit.next().then(r => console.log(r)); it.return(Promise.reject(new Error(\'r\'))).then(r => console.log(r), e => console.log(\'rejected\', e.message)); it.next().then(r => console.log(r))\nT(7)'],
        ['a returned promise', 'async function* g() { return Promise.resolve(4) }\ng().next().then(r => console.log(r))\nT(4)'],
        ['return without a value', 'async function* g() { return }\ng().next().then(r => console.log(r))\nT(2)'],
    ])('%s', (_, code) => expectSameAsNode(code.includes('T(') ? TURNS + code : code))
})

describe('yield* in an async generator', () => {
    it.each([
        ['hands on the items of another async generator, and gets what it returned', 'async function* inner() { yield 1; yield 2; return \'r\' }\nasync function* outer() { const got = yield* inner(); console.log(\'got\', got); yield 3 }\nasync function f() { for await (const x of outer()) console.log(x); console.log(\'end\') }\nf(); T(12)'],
        ['a plain list and a text', 'async function* outer() { yield* [1, Promise.resolve(2)]; yield* \'ab\' }\nasync function f() { for await (const x of outer()) console.log(x); console.log(\'end\') }\nf(); T(12)'],
        ['break closes both generators', 'async function* inner() { try { yield 1; yield 2 } finally { console.log(\'inner closed\') } }\nasync function* outer() { try { yield* inner() } finally { console.log(\'outer closed\') } }\nasync function f() { for await (const x of outer()) { console.log(x); break } console.log(\'after\') }\nf(); T(10)'],
        ['throw() goes on to the inner generator', 'async function* inner() { try { yield 1 } catch (e) { console.log(\'inner caught\', e); yield \'recovered\' } }\nasync function* outer() { yield* inner() }\nconst it = outer()\nit.next().then(r => console.log(r)); it.throw(\'x\').then(r => console.log(r)); it.next().then(r => console.log(r))\nT(10)'],
        ['return() goes on to a plain generator', 'function* sync() { try { yield 1; yield 2 } finally { console.log(\'sync closed\') } }\nasync function* outer() { yield* sync() }\nconst it = outer()\nit.next().then(r => console.log(r)); it.return(\'bye\').then(r => console.log(r)); it.next().then(r => console.log(r))\nT(10)'],
        ['return() over an array, with requests in line', 'async function* outer() { yield* [1, 2, 3] }\nconst it = outer()\nit.next().then(r => console.log(r)); it.next().then(r => console.log(r)); it.return(\'bye\').then(r => console.log(r)); it.next().then(r => console.log(r))\nT(10)'],
        ['an object with Symbol.asyncIterator gets what next() sends', 'const feed = { [Symbol.asyncIterator]() { let n = 0; return { next: v => { console.log(\'sent\', v); return Promise.resolve({ value: ++n, done: n > 2 }) } } } }\nasync function* outer() { const r = yield* feed; console.log(\'r\', r) }\nconst it = outer()\nit.next(\'a\').then(r => console.log(r)); it.next(\'b\').then(r => console.log(r)); it.next(\'c\').then(r => console.log(r))\nT(10)'],
        ['throw() to an iterator without a throw method', 'const feed = { [Symbol.asyncIterator]() { return { next: () => Promise.resolve({ value: 1, done: false }) } } }\nasync function* outer() { try { yield* feed } catch (e) { console.log(\'caught\', e.constructor.name, e.message) } }\nconst it = outer()\nit.next().then(r => console.log(r)); it.throw(\'x\').then(r => console.log(r)); it.return(5).then(r => console.log(r))'],
        ['three levels', 'async function* a() { yield 1 }\nasync function* b() { yield* a(); yield* a() }\nasync function* c() { yield* b(); return \'c\' }\nasync function f() { const all = []; for await (const x of c()) all.push(x); console.log(all) }\nf()'],
    ])('%s', (_, code) => expectSameAsNode(code.includes('T(') ? TURNS + code : code))
})

describe('an async generator in the main program', () => {
    it.each([
        ['for await at the top level', 'async function* g() { yield 1; yield 2 }\nfor await (const x of g()) console.log(x)\nconsole.log(\'end\')'],
        ['await gen.next() at the top level', 'async function* g() { yield 1; return 2 }\nconst gen = g()\nconst first = await gen.next()\nconst last = await gen.next()\nconsole.log(first, last, await gen.next())'],
    ])('%s', (_, code) => expectSameAsModule(code))
})
