import { describe, it } from 'vitest'
import { expectSameAsModule, expectSameAsNode } from '@/core/tests/run'

// `for await (const item of list)` waits for each item before its round runs. The list is a
// plain one (an array of promises, a generator) or an object with [Symbol.asyncIterator], whose
// next() gives a promise for each item. Each test runs the same code in Node and compares, so
// the order of the printed lines says that every wait takes as many turns as in JavaScript.

describe('for await: plain lists', () => {
    it.each([
        ['an array of promises and plain values', 'async function f() { for await (const x of [Promise.resolve(1), 2, Promise.resolve(3)]) console.log(x); console.log(\'end\') } f(); console.log(\'main\')'],
        ['in an async arrow function', '(async () => { for await (const x of [Promise.resolve(1), 2]) console.log(x) })()'],
        ['promises that end at different times', 'const sleep = (ms, v) => new Promise(r => setTimeout(() => r(v), ms)); async function f() { for await (const x of [sleep(30, \'a\'), sleep(10, \'b\')]) console.log(x) } f()'],
        ['a destructuring head and a variable made before', 'async function f() { for await (const [a, b] of [[1, 2], Promise.resolve([3, 4])]) console.log(a + b); let k; for await (k of \'ab\') console.log(k) } f()'],
        ['a Set and a Map', 'async function f() { for await (const x of new Set([1, 2])) console.log(x); for await (const [k, v] of new Map([[\'a\', 1]])) console.log(k, v) } f()'],
        ['a text and a Map', 'async function f() { for await (const x of \'ab\') console.log(x); for await (const [k, v] of new Map([[1, 2]])) console.log(k, v) }\nf().then(() => console.log(\'done\'))'],
        ['a generator that yields a promise', 'function* g() { yield 1; yield Promise.resolve(2) } async function f() { for await (const x of g()) console.log(x) } f()'],
        ['each round has its own variable', 'const fns = []; async function f() { for await (const x of [1, 2]) fns.push(() => x); console.log(fns.map(g => g())) } f()'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('for await: leaving early', () => {
    it.each([
        ['a rejected item throws inside the loop', 'async function f() { try { for await (const x of [1, Promise.reject(new Error(\'no\')), 3]) console.log(x) } catch (e) { console.log(\'caught\', e.message) } } f()'],
        ['break', 'async function f() { for await (const x of [1, 2, 3]) { if (x === 2) break; console.log(x) } return \'r\' } f().then(console.log)'],
        ['return', 'async function f() { for await (const x of [1, 2, 3]) { if (x === 2) return x * 10 } } f().then(v => console.log(v))'],
        ['continue with a label', 'async function f() { outer: for await (const x of [1, 2]) { for await (const y of [10, 20]) { if (y === 20) continue outer; console.log(x, y) } } } f()'],
        ['a value that cannot be looped over', 'async function f() { try { for await (const x of 5) {} } catch (e) { console.log(e.name, e.message) } try { for await (const x of null) {} } catch (e) { console.log(e.name) } } f()'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('for await: an object with Symbol.asyncIterator', () => {
    it.each([
        ['next() gives a promise for each item', 'const feed = { [Symbol.asyncIterator]() { let n = 0; return { next() { n++; return Promise.resolve(n > 3 ? { done: true } : { value: n, done: false }) } } } }; async function f() { for await (const x of feed) console.log(x) } f()'],
        ['return() is called on break', 'const feed = { [Symbol.asyncIterator]() { let n = 0; return { next() { return Promise.resolve({ value: ++n, done: false }) }, return() { console.log(\'closed\'); return Promise.resolve({ done: true }) } } } }; async function f() { for await (const x of feed) { if (x === 2) break } console.log(\'after\') } f()'],
        ['a next() that gives a plain object', 'const feed = { [Symbol.asyncIterator]() { return { next() { return { value: 1, done: true } } } } }; async function f() { for await (const x of feed) console.log(x); console.log(\'none\') } f()'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('for await: what runs first', () => {
    it.each([
        ['plain items take two turns each', 'const order = []; async function f() { for await (const x of [1, 2]) order.push(\'f\' + x) } f(); Promise.resolve().then(() => order.push(\'p1\')).then(() => order.push(\'p2\')).then(() => order.push(\'p3\')).then(() => order.push(\'p4\')).then(() => console.log(order))'],
        ['promises take two turns each too', 'const order = []; async function f() { for await (const x of [Promise.resolve(1), Promise.resolve(2)]) order.push(\'f\' + x) } f(); Promise.resolve().then(() => order.push(\'p1\')).then(() => order.push(\'p2\')).then(() => order.push(\'p3\')).then(() => order.push(\'p4\')).then(() => order.push(\'p5\')).then(() => console.log(order))'],
        ['an async iterator takes one turn each', 'const order = []; const feed = { [Symbol.asyncIterator]() { let n = 0; return { next() { n++; return Promise.resolve({ value: n, done: n > 2 }) } } } }; async function f() { for await (const x of feed) order.push(\'f\' + x) } f(); Promise.resolve().then(() => order.push(\'p1\')).then(() => order.push(\'p2\')).then(() => order.push(\'p3\')).then(() => order.push(\'p4\')).then(() => console.log(order))'],
        ['the end of the list takes turns too', 'async function f() { for await (const x of [1]) console.log(x); console.log(\'after\') }\nf(); Promise.resolve().then(() => console.log(\'a\')).then(() => console.log(\'b\')).then(() => console.log(\'c\')).then(() => console.log(\'d\'))'],
        ['break out of an array', 'async function f() { for await (const x of [1, 2]) { console.log(x); break } console.log(\'after\') }\nf(); Promise.resolve().then(() => console.log(\'a\')).then(() => console.log(\'b\')).then(() => console.log(\'c\')).then(() => console.log(\'d\')).then(() => console.log(\'e\'))'],
        ['break out of a generator runs its finally', 'function* g() { try { yield 1; yield 2 } finally { console.log(\'closed\') } }\nasync function f() { for await (const x of g()) { console.log(x); break } console.log(\'after\') }\nf(); Promise.resolve().then(() => console.log(\'a\')).then(() => console.log(\'b\')).then(() => console.log(\'c\')).then(() => console.log(\'d\')).then(() => console.log(\'e\')).then(() => console.log(\'f\'))'],
        ['return out of a generator', 'function* g() { try { yield 1; yield 2 } finally { console.log(\'closed\') } }\nasync function f() { for await (const x of g()) { console.log(x); return \'r\' } }\nf().then(v => console.log(\'got\', v)); Promise.resolve().then(() => console.log(\'a\')).then(() => console.log(\'b\')).then(() => console.log(\'c\')).then(() => console.log(\'d\')).then(() => console.log(\'e\')).then(() => console.log(\'f\'))'],
        ['an error in the body closes the generator', 'function* g() { try { yield 1; yield 2 } finally { console.log(\'closed\') } }\nasync function f() { try { for await (const x of g()) { throw new Error(\'no \' + x) } } catch (e) { console.log(e.message) } }\nf(); Promise.resolve().then(() => console.log(\'a\')).then(() => console.log(\'b\')).then(() => console.log(\'c\')).then(() => console.log(\'d\')).then(() => console.log(\'e\')).then(() => console.log(\'f\'))'],
        ['a rejected item of a generator', 'function* g() { try { yield Promise.reject(new Error(\'bad\')); yield 2 } finally { console.log(\'closed\') } }\nasync function f() { try { for await (const x of g()) { console.log(x) } } catch (e) { console.log(e.message) } console.log(\'end\') }\nf(); Promise.resolve().then(() => console.log(\'a\')).then(() => console.log(\'b\')).then(() => console.log(\'c\')).then(() => console.log(\'d\')).then(() => console.log(\'e\')).then(() => console.log(\'f\'))'],
        ['a generator that returns a promise', 'function* g() { yield 1; return Promise.resolve(5) }\nasync function f() { for await (const x of g()) console.log(x); console.log(\'after\') }\nf(); Promise.resolve().then(() => console.log(\'a\')).then(() => console.log(\'b\')).then(() => console.log(\'c\')).then(() => console.log(\'d\')).then(() => console.log(\'e\')).then(() => console.log(\'f\'))'],
        ['break with an async return()', 'const later = { [Symbol.asyncIterator]() { let n = 0; return { next: () => Promise.resolve({ done: n++ > 1, value: n }), return: () => { console.log(\'ret\'); return Promise.resolve({}) } } } }\nasync function f() { for await (const x of later) { console.log(x); if (x === 2) break } console.log(\'after\') }\nf(); Promise.resolve().then(() => console.log(\'a\')).then(() => console.log(\'b\')).then(() => console.log(\'c\')).then(() => console.log(\'d\')).then(() => console.log(\'e\')).then(() => console.log(\'f\'))'],
        ['an async iterator with plain answers', 'const later = { [Symbol.asyncIterator]() { let n = 0; return { next: () => ({ done: n++ > 1, value: n }) } } }\nasync function f() { for await (const x of later) { console.log(x) } console.log(\'after\') }\nf(); Promise.resolve().then(() => console.log(\'a\')).then(() => console.log(\'b\')).then(() => console.log(\'c\')).then(() => console.log(\'d\')).then(() => console.log(\'e\')).then(() => console.log(\'f\'))'],
        ['continue to an outer loop', 'async function f() { outer: for (const a of [1, 2]) { for await (const x of [10, 20]) { if (x === 20) continue outer; console.log(a, x) } } console.log(\'after\') }\nf(); Promise.resolve().then(() => console.log(\'a\')).then(() => console.log(\'b\')).then(() => console.log(\'c\')).then(() => console.log(\'d\')).then(() => console.log(\'e\')).then(() => console.log(\'f\')).then(() => console.log(\'g\')).then(() => console.log(\'h\'))'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('for await at the top level', () => {
    it.each([
        ['waits in the main program', 'for await (const x of [Promise.resolve(1), 2]) console.log(x)\nconsole.log(\'end\')'],
        ['a rejected item is caught by try', 'try {\n  for await (const x of [1, Promise.reject(new Error(\'no\'))]) console.log(x)\n} catch (error) {\n  console.log(error.message)\n}'],
    ])('%s', (_, code) => expectSameAsModule(code))
})
