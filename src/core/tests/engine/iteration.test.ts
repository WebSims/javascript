import { describe, it } from 'vitest'
import { expectSameAsNode } from '@/core/tests/run'

// Going through items one at a time: Symbol.iterator, next(), and everything that uses them.

const RANGE = `const range = {
  from: 1,
  to: 3,
  [Symbol.iterator]() {
    let n = this.from
    const to = this.to
    return { next() { return n <= to ? { value: n++, done: false } : { value: undefined, done: true } } }
  },
}
`

// Hands out 0, 1, 2, ... for ever, and writes down what is asked of it.
const COUNTER = `const log = []
const counter = {
  [Symbol.iterator]() {
    let i = 0
    return {
      next() { log.push('next'); return { value: i++, done: false } },
      return() { log.push('return'); return {} },
    }
  },
}
`

describe('an iterable the program writes', () => {
    it.each([
        ['for...of', `${RANGE}let sum = 0\nfor (const n of range) sum += n`, ['sum']],
        ['spread into an array', `${RANGE}const list = [...range, ...range]`, ['list']],
        ['spread into a call', `${RANGE}const max = Math.max(...range)`, ['max']],
        ['a pattern takes the first items', `${RANGE}const [a, b] = range\nconst [first, ...rest] = range`, ['a', 'b', 'first', 'rest']],
        ['a pattern that asks for more than there is', `${RANGE}const [a, b, c, d = 'none'] = range`, ['a', 'b', 'c', 'd']],
        ['Array.from', `${RANGE}const list = Array.from(range)\nconst doubled = Array.from(range, n => n * 2)`, ['list', 'doubled']],
        ['Object.fromEntries', 'const pairs = { [Symbol.iterator]() { let i = 0; return { next: () => ({ value: ["k" + i, i], done: i++ > 1 }) } } }\nconst o = Object.fromEntries(pairs)', ['o']],
        ['a class whose objects can be gone through', 'class Bag {\n  constructor() { this.items = [] }\n  add(item) { this.items.push(item); return this }\n}\nBag.prototype[Symbol.iterator] = function () { let i = 0; const items = this.items; return { next: () => i < items.length ? { value: items[i++], done: false } : { value: undefined, done: true } } }\nconst r = [...new Bag().add("a").add("b")]', ['r']],
        ['an iterator that is its own iterable', 'const it = { n: 0, next() { return { value: this.n, done: this.n++ > 2 } }, [Symbol.iterator]() { return this } }\nconst r = []\nfor (const x of it) r.push(x)', ['r']],
        ['done is read as true or false', 'const it = { [Symbol.iterator]() { let i = 0; return { next: () => ({ value: i, done: i++ < 2 ? 0 : "yes" }) } } }\nconst r = [...it]', ['r']],
        ['the value of the last answer is left out', 'const it = { [Symbol.iterator]() { let i = 0; return { next: () => i++ < 1 ? { value: "a" } : { value: "end", done: true } } } }\nconst r = [...it]', ['r']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('leaving early tells the iterator', () => {
    it.each([
        ['break', `${COUNTER}for (const x of counter) { if (x === 2) break }`, ['log']],
        ['continue does not', `${COUNTER}let n = 0\nfor (const x of counter) { if (x < 2) continue; n = x; break }`, ['log', 'n']],
        ['return', `${COUNTER}function first() { for (const x of counter) { return x + 10 } }\nconst r = first()`, ['log', 'r']],
        ['an error', `${COUNTER}try { for (const x of counter) { throw new Error('stop') } } catch (error) { log.push(error.message) }`, ['log']],
        ['a break to an outer label', `${COUNTER}outer: for (const a of [1, 2]) { for (const x of counter) { if (x === 1) break outer } }`, ['log']],
        ['a pattern', `${COUNTER}const [a, b] = counter\nconst [] = counter`, ['log', 'a', 'b']],
        ['an error in return() does not hide the first error', 'const it = { [Symbol.iterator]() { return { next: () => ({ value: 1, done: false }), return() { throw new Error("from return") } } } }\nlet message\ntry { for (const x of it) { throw new Error("from the loop") } } catch (error) { message = error.message }', ['message']],
        ['an error in return() after a break is thrown', 'const it = { [Symbol.iterator]() { return { next: () => ({ value: 1, done: false }), return() { throw new Error("from return") } } } }\nfor (const x of it) { break }', []],
        ['the end is reached: no return()', `${COUNTER}const short = { [Symbol.iterator]() { return { next() { log.push('next'); return { done: true } }, return() { log.push('return'); return {} } } } }\nfor (const x of short) {}\nconst r = [...short]`, ['log', 'r']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('the iterators of arrays and texts', () => {
    it.each([
        ['next() by hand', 'const it = [10, 20][Symbol.iterator]()\nconst r = [it.next(), it.next(), it.next(), it.next()]', ['r']],
        ['entries()', "const out = []\nfor (const [index, item] of ['a', 'b'].entries()) out.push(index + item)", ['out']],
        ['keys() and values()', "const keys = [...['a', 'b'].keys()]\nconst values = Array.from(['a', 'b'].values())", ['keys', 'values']],
        ['an iterator is its own iterable', 'const it = [1, 2, 3][Symbol.iterator]()\nit.next()\nconst rest = [...it]\nconst same = it[Symbol.iterator]() === it\nconst after = it.next()', ['rest', 'same', 'after']],
        ['items added while it runs are seen', 'const list = [1]\nconst it = list.values()\nlist.push(2)\nconst r = [...it]\nlist.push(3)\nconst end = it.next()', ['r', 'end']],
        ['the letters of a text', "const it = 'hi'[Symbol.iterator]()\nconst r = [it.next(), it.next(), it.next()]", ['r']],
        ['Symbol.iterator is a symbol', 'const t = typeof Symbol.iterator\nconst same = Symbol.iterator === Symbol.iterator\nconst has = typeof [][Symbol.iterator]', ['t', 'same', 'has']],
        ['Array.from something with a length', "const a = Array.from({ length: 2, 0: 'x', 1: 'y' })\nconst b = Array.from('ab')", ['a', 'b']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('what cannot be gone through', () => {
    it.each([
        ['[Symbol.iterator] is not a function', 'const o = { [Symbol.iterator]: 5 }\nfor (const x of o) {}', []],
        ['the iterator is not an object', 'const o = { [Symbol.iterator]() { return 1 } }\nconst r = [...o]', []],
        ['an answer of next() is not an object', 'const o = { [Symbol.iterator]() { return { next() { return 1 } } } }\nfor (const x of o) {}', []],
        ['an error thrown by next()', 'const o = { [Symbol.iterator]() { return { next() { throw new RangeError("no more") } } } }\nlet r\ntry { r = [...o] } catch (error) { r = error.name + ": " + error.message }', ['r']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('a method under a symbol is not a key', () => {
    it.each([
        ['Object.keys and for...in skip it', 'const o = { a: 1, [Symbol.iterator]() {} }\nconst keys = Object.keys(o)\nlet n = 0\nfor (const key in o) n++', ['keys', 'n', 'o']],
        ['JSON.stringify skips it', 'const o = { a: 1, [Symbol.iterator]: 2 }\nconst text = JSON.stringify(o)', ['text']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})
