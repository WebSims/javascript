import { describe, it } from 'vitest'
import { expectSameAsNode } from '@/core/tests/run'

// Objects and arrays: making them, reading and changing their parts, and sharing them.

describe('objects', () => {
    it.each([
        ['an object literal', 'const user = { name: "Ana", age: 30, "full name": "Ana B", 1: "one" }', ['user']],
        ['reading properties', 'const user = { name: "Ana", age: 30 }\nlet a = user.name, b = user["age"], key = "name", c = user[key], d = user.missing', ['a', 'b', 'c', 'd']],
        ['adding and changing properties', 'const user = { name: "Ana" }\nuser.age = 30\nuser["name"] = "Bo"\nuser.age += 1\nuser.age++', ['user']],
        ['logical assignment on properties', 'const o = { a: 0, b: 1 }\no.a ||= 5\no.b &&= 7\no.c ??= 9\no.b ??= 100', ['o']],
        ['computed keys', 'const key = "score"\nconst o = { [key]: 1, [key + "2"]: 2, [1 + 1]: "two" }', ['o']],
        ['shorthand properties', 'const name = "Ana", age = 3\nconst o = { name, age }', ['o']],
        ['methods in an object', 'const o = { hi() { return "hi" }, twice: function (n) { return n * 2 } }\nlet a = o.hi(), b = o.twice(2)', ['a', 'b']],
        ['nested objects', 'const o = { inner: { deep: { value: 1 } } }\no.inner.deep.value = 2\nlet a = o.inner.deep.value', ['o', 'a']],
        ['spreading an object', 'const base = { a: 1, b: 2 }\nconst copy = { ...base, b: 3, c: 4 }\nconst empty = { ...null, ...undefined }', ['base', 'copy', 'empty']],
        ['numbers as keys come first, in order', 'const o = { b: 1, 2: "x", a: 2, 1: "y" }', ['o']],
        ['deleting a property', 'const o = { a: 1, b: 2 }\nlet r = delete o.a\nlet s = delete o["nothing"]', ['o', 'r', 's']],
        ['two names for one object', 'const a = { n: 1 }\nconst b = a\nb.n = 2\nlet same = a === b', ['a', 'same']],
        ['objects holding each other', 'const adam = { name: "Adam" }\nconst eve = { name: "Eve" }\nconst children = [{ name: "Cain", father: adam, mother: eve }]\nadam.children = children\neve.children = children\nlet r = adam.children[0].mother.name', ['r', 'adam']],
        ['an object passed to a function is shared', 'function rename(user) { user.name = "Bo" }\nconst user = { name: "Ana" }\nrename(user)', ['user']],
        ['reading a property of undefined is an error', 'let o\nlet a = o.name', []],
        ['reading a property of null is an error', 'const o = null\nlet a = o.name', []],
        ['reading a computed property of undefined is an error', 'const o = {}\nlet a = o[1 + 1].b', []],
        ['setting a property of undefined is an error', 'let o\no.name = "x"', []],
        ['setting a property of null is an error', 'let o = null\no["a"] = 1', []],
        ['changing a property of undefined is an error', 'let o\no.count += 1', []],
        ['++ on a property of undefined is an error', 'let o\no.count++', []],
        ['setting on undefined works out the right side first', 'let calls = 0\nlet o\ntry { o.x = calls++ } catch (e) {}', ['calls']],
        ['a property of a text', 'const s = "hello"\nlet a = s.length, b = s[1], c = s[10], d = "abc"["length"]', ['a', 'b', 'c', 'd']],
        ['properties of numbers and booleans are undefined', 'let a = (5).nothing, b = true.nothing', ['a', 'b']],
        ['the property example', 'c = j = 1;\n[[]][0][1] = 1\nconst a = {}\n{\n    const x = {}\n    a.xBoxOne = x\n    y = x\n}\nconst fn = (a, b) => a + b\na[fn(\'x\', \'Box\') + \'One\'].y = 1\na.b = a.xBoxOne[\'y\'].x', ['a', 'c', 'j', 'y']],
        ['optional chaining', 'const o = { inner: { v: 1 }, f: () => 2 }\nlet n = null\nlet a = o?.inner?.v, b = n?.inner, c = n?.inner.v.w, d = o.nothing?.v, e = o.f?.(), g = o.nothing?.(), h = n?.[0]', ['a', 'b', 'c', 'd', 'e', 'g', 'h']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('arrays', () => {
    it.each([
        ['an array literal', 'const a = [1, "two", true, null, [3]]', ['a']],
        ['reading items', 'const a = [10, 20, 30]\nlet first = a[0], last = a[a.length - 1], none = a[5], neg = a[-1], text = a["1"]', ['first', 'last', 'none', 'neg', 'text']],
        ['length', 'const a = [1, 2, 3]\nlet n = a.length, e = [].length', ['n', 'e']],
        ['changing items', 'const a = [1, 2, 3]\na[0] = 10\na[1] += 5\na[2]++', ['a']],
        ['adding an item at the end', 'const a = [1]\na[a.length] = 2\na[a.length] = 3', ['a']],
        ['writing past the end fills the gap', 'const a = [1]\na[3] = 4\nlet n = a.length, gap = a[2]', ['n', 'gap']],
        ['setting length cuts the array', 'const a = [1, 2, 3, 4]\na.length = 2', ['a']],
        ['empty slots', 'const a = [1, , 3]\nlet n = a.length, hole = a[1]', ['n', 'hole']],
        ['spreading arrays', 'const a = [1, 2]\nconst b = [0, ...a, 3, ..."hi"]', ['b']],
        ['nested arrays', 'const grid = [[1, 2], [3, 4]]\ngrid[1][0] = 30\nlet r = grid[1][0] + grid[0][1]', ['grid', 'r']],
        ['an array passed to a function is shared', 'function fill(list) { list[0] = "x" }\nconst list = []\nfill(list)', ['list']],
        ['a property on an array', 'const a = [1]\na.label = "x"\nlet r = a.label', ['r']],
        ['keys of arrays are texts', 'const a = [5]\nlet r = a["0"], s = a[0.0], t = a["00"]', ['r', 's', 't']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('destructuring', () => {
    it.each([
        ['from an array', 'const [a, b, c = 3, d] = [1, 2]', ['a', 'b', 'c', 'd']],
        ['skipping and rest', 'const [first, , third, ...rest] = [1, 2, 3, 4, 5]', ['first', 'third', 'rest']],
        ['from an object', 'const { name, age = 1, missing } = { name: "Ana" }', ['name', 'age', 'missing']],
        ['renaming and nesting', 'const { name: label, pet: { kind } } = { name: "Ana", pet: { kind: "cat" } }', ['label', 'kind']],
        ['object rest', 'const { a, ...others } = { a: 1, b: 2, c: 3 }', ['a', 'others']],
        ['swapping two variables', 'let a = 1, b = 2\n;[a, b] = [b, a]', ['a', 'b']],
        ['assigning from an object', 'let x, y\n;({ x, y } = { x: 1, y: 2 })', ['x', 'y']],
        ['from a text', 'const [a, b] = "hi"', ['a', 'b']],
        ['from undefined is an error', 'const { a } = undefined', []],
        ['from a number is an error', 'const [a] = 5', []],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})
