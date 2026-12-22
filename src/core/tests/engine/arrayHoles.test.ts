import { describe, expect, it } from 'vitest'
import { LimitError } from '@/core'
import { expectSameAsNode, runEngine } from '@/core/tests/run'

// A place of an array that holds nothing at all: `[1, , 3]` has one. Its length counts it,
// a read gives undefined, `in` says false, and most methods pass over it. Each test runs the
// same code in Node and compares, and the comparison tells an empty place from undefined.

describe('how an array gets an empty place', () => {
    it.each([
        ['a skipped comma', 'const a = [1, , 3]\nconsole.log(a, a.length, 1 in a, a[1], [, ].length, [, , 1], [1, , ].length)'],
        ['Array(n)', 'const a = Array(3)\nconsole.log(a, a.length, 0 in a, new Array(2), Array(0), Array("3"), Array(1, 2))'],
        ['delete', 'const a = [1, 2, 3]\nconsole.log(delete a[1], a, 1 in a, a.length)\ndelete a[2]\ndelete a[9]\nconsole.log(a, a.length)'],
        ['a write past the end', 'const a = [1]\na[3] = 4\nconsole.log(a, a.length)\nconst b = []\nb[2] = "c"\nb[0] = "a"\nconsole.log(b, Object.keys(b))'],
        ['a longer length', 'const a = [1]\na.length = 3\nconsole.log(a)\na.length = "5"\nconsole.log(a)\na.length = 1\nconsole.log(a)\na.length = 0\nconsole.log(a)'],
        ['a length that is no length', 'const a = [1]\nfor (const n of [-1, 1.5, 2 ** 32, NaN]) {\n  try { a.length = n } catch (e) { console.log(e.name, e.message) }\n}\ntry { Array(-1) } catch (e) { console.log(e.name, e.message) }\nconsole.log(a)'],
        ['a value fills the place', 'const a = [1, , 3]\na[1] = undefined\nconsole.log(a, 1 in a)\nconst b = [, 1]\nb[0]++\nconsole.log(b)\nconst c = [, ]\nc[0] ??= 5\nconsole.log(c)'],
        ['arrays inside arrays and objects', 'console.log([[1, , 2], { list: [, 1] }], [undefined, , null])'],
        ['a frozen array', 'const a = Object.freeze([1, , 3])\na[1] = 2\ndelete a[0]\nconsole.log(a, Object.isFrozen(a))'],
        ['a frozen array in strict mode', '"use strict"\nconst a = Object.freeze([1, , 3])\ntry { a[1] = 2 } catch (e) { console.log(e.message) }\ntry { delete a[0] } catch (e) { console.log(e.message) }'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('reading an array with empty places', () => {
    it.each([
        ['for...in skips, for...of gives undefined', 'const a = [1, , 3]\nfor (const k in a) console.log(k)\nfor (const v of a) console.log(v)'],
        ['a loop over the indexes', 'const a = [1, , 3]\nconst seen = []\nfor (let i = 0; i < a.length; i++) seen.push(i in a ? a[i] : "gap")\nconsole.log(seen)'],
        ['keys, values, entries of Object', 'const a = [1, , 3]\nconsole.log(Object.keys(a), Object.values(a), Object.entries(a), Object.getOwnPropertyNames(a), a.hasOwnProperty(1), Object.hasOwn(a, 2))'],
        ['the array\'s own keys(), values(), entries()', 'const a = [1, , 3]\nconsole.log([...a.keys()], [...a.entries()], [...a.values()], Array(3).keys().next())'],
        ['spread and Array.from turn it into undefined', 'const a = [1, , 3]\nconsole.log([...a], Array.from(a), Array.from(a, x => x), Array.of(...a), [...Array(2)], Array.from(Array(2), () => 1), new Set(a))'],
        ['as arguments of a call', 'function f(p, q, r) { return [p, q, r, arguments.length] }\nconsole.log(f(...[1, , 3]), f.apply(null, [1, , 3]), Math.max(...[1, , 3]), Array.apply(null, Array(2)))'],
        ['destructuring', 'const [x, y = 5, z] = [1, , 3]\nconst [first, ...rest] = [1, , 3]\nconsole.log(x, y, z, first, rest)'],
        ['as text', 'const a = [1, , 3]\nconsole.log(a.join("-"), String(a), a + "", a.toString(), String(Array(3)), Array(3).join("x"))'],
        ['JSON and a deep copy', 'const o = { list: [1, , 3] }\nconst c = structuredClone(o)\nconsole.log(JSON.stringify(o), JSON.stringify([[, 1]]), c, 1 in c.list, JSON.parse(JSON.stringify(o)))'],
        ['object spread and Object.assign', 'const a = [1, , 3]\nconsole.log(Object.assign({}, a), { ...a })'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('array methods and empty places', () => {
    it.each([
        ['forEach passes over them', 'const a = [1, , 3]\na.forEach((x, i) => console.log(i, x))\nArray(3).forEach(x => console.log("never"))'],
        ['map keeps them', 'const a = [1, , 3]\nlet calls = 0\nconsole.log(a.map(x => { calls++; return x * 2 }), calls, Array(3).map((x, i) => i))'],
        ['filter drops them', 'const a = [1, , 3]\nconsole.log(a.filter(() => true), a.filter(() => true).length)'],
        ['reduce, some, every, flatMap', 'const a = [1, , 3]\nconsole.log(a.reduce((s, x) => s + x, 0), a.reduceRight((s, x) => s + x), a.reduce(s => s + 1, 0), a.some(x => x === undefined), a.every(x => x > 0), a.flatMap(x => [x, x]))'],
        ['find and its family see undefined', 'const a = [, 2]\nconsole.log(a.find(() => true), a.findIndex(() => true), a.findLast(x => !x), a.findLastIndex(x => !x))'],
        ['indexOf skips, includes does not', 'const a = [1, , 3]\nconsole.log(a.indexOf(undefined), a.lastIndexOf(undefined), a.includes(undefined), a.at(1), a.at(-2))'],
        ['sort moves them to the end', 'console.log([3, , 1].sort(), [, 2, , 1].sort(), [undefined, , 1].sort(), [1, , 3].sort((p, q) => q - p))'],
        ['flat drops them', 'console.log([1, , [2, , 3]].flat(), [1, , 3].flat())'],
        ['slice, concat and splice keep them', 'const a = [1, , 3, , 5]\nconsole.log(a.slice(), a.slice(1, 3), a.concat([4, , 5]), [].concat(a), a.splice(1, 2), a)'],
        ['the copying methods give undefined', 'const a = [3, , 1]\nconsole.log(a.toSorted(), a.toReversed(), a.with(0, 9), a.toSpliced(0, 1))'],
        ['reverse, fill, copyWithin', 'const a = [1, , 3]\na.reverse()\nconsole.log(a, a.fill(7), Array(3).fill(0), new Array(3).fill().map((_, i) => i))\nconst b = [1, , 3, 4]\nconsole.log(b.copyWithin(0, 1))'],
        ['push, pop, shift, unshift', 'const a = [1, , 3]\nconsole.log(a.pop(), a, a.pop(), a, a.shift(), a)\nconst b = Array(2)\nb.push(1)\nb.unshift(0)\nconsole.log(b, b.length)'],
        ['a place filled while forEach runs', 'const a = [1, , 3]\nconst seen = []\na.forEach((x, i, all) => { if (i === 0) all[1] = "late"; seen.push(x) })\nconsole.log(seen)'],
        ['a place emptied while forEach runs', 'const a = [1, 2, 3]\na.forEach((x, i, all) => { if (i === 0) delete all[1]; console.log(x) })'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

// A method like forEach reads the length once, when it starts.
describe('an array that changes while a method goes through it', () => {
    it.each([
        ['forEach does not visit what the function adds', 'const a = [1, 2, 3]\nconst seen = []\na.forEach((x, i) => { if (i === 0) a.push(9); seen.push(x) })\nconsole.log(seen, a)'],
        ['map leaves a taken-away place empty', 'const b = [1, 2, 3]\nconsole.log(b.map((x, i) => { if (i === 0) b.pop(); return x }))'],
        ['filter, flatMap and map with a growing array', 'const b = [1, 2, 3]\nconsole.log(b.filter((x, i) => { if (i === 0) b.push(7); return true }), b.flatMap((x, i) => { if (i === 0) b.push(7); return [x] }), b.map((x, i) => { if (i === 0) b.push(7); return x }))'],
        ['some and every', 'const b = [1, 2, 3]\nconst seen = []\nconsole.log(b.some((x, i) => { if (i === 0) b.push(7); seen.push(x); return false }), b.every((x, i) => { if (i === 0) b.length = 1; seen.push(x); return true }), seen)'],
        ['reduce and reduceRight', 'const b = [1, 2, 3]\nconsole.log(b.reduce((s, x, i) => { if (i === 0) b.push(7); return s + x }, 0), b.reduceRight((s, x) => { b.length = 1; return s + x }, 0))'],
        ['find sees undefined where an item was, findIndex ends', 'const b = [1, 2, 3]\nconst seen = []\nconsole.log(b.find((x, i) => { if (i === 0) b.length = 1; seen.push(x); return false }), seen, b.findIndex(() => { b.push(1); return false }), b.length)'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('an array too long to keep', () => {
    it.each([
        ['a write far past the end', 'const a = []\na[1e9] = 1', 2],
        ['Array(n)', 'const a = Array(1e6)', 1],
        ['a new length', 'const a = [1]\nconst b = 2\na.length = 5e5', 3],
    ])('%s stops the run with a plain message and the line it was on', (_, code, line) => {
        let error: unknown
        try { runEngine(code) } catch (thrown) { error = thrown }
        expect(error).toBeInstanceOf(LimitError)
        expect((error as LimitError).limit).toBe('memory')
        expect((error as LimitError).message).toMatch(/^This code makes an array with [\d,]+ places\./)
        expect((error as LimitError).line).toBe(line)
    })

    it('keeps an array of 100,000 places', () => expectSameAsNode('const a = Array(100000)\na[99999] = 1\nconsole.log(a.length, a.indexOf(1))'))
})
