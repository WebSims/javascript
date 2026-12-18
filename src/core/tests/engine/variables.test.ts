import { describe, expect, it } from 'vitest'
import { parseCode } from '@/core'
import { expectSameAsNode } from '@/core/tests/run'

// Variables, the scopes they live in, and what JavaScript sets up before the code runs.

describe('declaring and changing variables', () => {
    it.each([
        ['let, const, var', 'let a = 1\nconst b = 2\nvar c = 3', ['a', 'b', 'c']],
        ['several in one line', 'let a = 1, b = a + 1, c', ['a', 'b', 'c']],
        ['changing a variable', 'let a = 1\na = a + 1\na = a * 10', ['a']],
        ['compound assignment', 'let a = 10\na += 5\na -= 3\na *= 2\na /= 4\na %= 4\na **= 3', ['a']],
        ['compound assignment on text', 'let s = "a"\ns += "b"\ns += 1', ['s']],
        ['logical assignment', 'let a = 0, b = 1, c = null\na ||= 5\nb &&= 7\nc ??= 9', ['a', 'b', 'c']],
        ['++ and --', 'let a = 1\nlet b = a++\nlet c = ++a\nlet d = a--\nlet e = --a', ['a', 'b', 'c', 'd', 'e']],
        ['++ on text', 'let a = "5"\na++', ['a']],
        ['assignment gives back its value', 'let a, b\nlet c = (a = 5)\nb = a = 7', ['a', 'b', 'c']],
        ['chained assignment makes globals', 'c = j = 1', ['c', 'j']],
        ['var without a value keeps its value', 'var a = 1\nvar a\nvar b\nb = 2\nvar b', ['a', 'b']],
        ['let without a value is undefined', 'let a\nlet b = a', ['a', 'b']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('hoisting', () => {
    it.each([
        ['functions can be called before their line', 'let a = double(4)\nfunction double(n) { return n * 2 }', ['a']],
        ['var is undefined before its line', 'let a = typeof v\nlet b = v\nvar v = 5\nlet c = v', ['a', 'b', 'c']],
        ['var inside a block belongs to the whole program', '{ var a = 1 }\nif (true) { var b = 2 }\nfor (var i = 0; i < 2; i++) { var c = i }', ['a', 'b', 'c', 'i']],
        ['var inside a function stays in the function', 'var a = "outer"\nfunction f() { var a = "inner"; return a }\nlet b = f()', ['a', 'b']],
        ['var inside an inner block of a function', 'function f() { if (true) { var x = 1 } return x }\nlet a = f()', ['a']],
        ['a function written later replaces a var', 'var f = 1\nfunction f() {}\nlet a = typeof f', ['a']],
        ['a function and a var of the same name', 'let a = typeof f\nvar f = 1\nfunction f() {}\nlet b = typeof f', ['a', 'b']],
        ['a function inside a block (outside strict mode)', 'if (true) { function hi() { return "hi" } }\nlet a = hi()', ['a']],
        ['let before its line is an error', 'let a = b\nlet b = 1', []],
        ['typeof a let before its line is an error', 'let a = typeof b\nlet b = 1', []],
        ['a function reading a let declared later', 'function f() { return later }\nlet later = 5\nlet a = f()', ['a']],
        ['a function reading a let too early', 'function f() { return later }\nlet a = f()\nlet later = 5', []],
        ['let x = x is an error', 'let x = x', []],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('scopes', () => {
    it.each([
        ['a block has its own let and const', 'let a = 1\n{ let a = 2; const b = 3 }\nlet c = typeof b', ['a', 'c']],
        ['an inner block sees the outer one', 'let a = 1\nlet b\n{ { b = a + 1 } }', ['a', 'b']],
        ['shadowing in nested blocks', 'let x = 1, seen = []\n{ let x = 2\n{ let x = 3\nseen = [x] }\nseen = [...seen, x] }\nseen = [...seen, x]', ['seen']],
        ['a function has its own variables', 'let a = 1\nfunction f() { let a = 2; return a }\nlet b = f()', ['a', 'b']],
        ['a function changes an outer variable', 'let count = 0\nfunction add() { count = count + 1 }\nadd()\nadd()', ['count']],
        ['a parameter hides an outer variable', 'let n = 10\nfunction f(n) { n = n + 1; return n }\nlet a = f(1)', ['n', 'a']],
        ['assigning to an undeclared name makes a global', 'function f() { made = 5 }\nf()\nlet a = made', ['a']],
        ['assigning to an undeclared name in strict mode is an error', '"use strict"\nnotDeclared = 5', []],
        ['strict mode inside a function', 'function f() { "use strict"; nope = 1 }\nf()', []],
        ['reading an undeclared name is an error', 'let a = missing + 1', []],
        ['changing an undeclared name with += is an error', 'nope += 1', []],
        ['++ on an undeclared name is an error', 'nope++', []],
        ['a block variable is gone after the block', '{ let inside = 1 }\nlet a = inside', []],
        ['catch has its own scope', 'let e = "outer"\ntry { throw "inner" } catch (e) { e = e + "!" }', ['e']],
        ['delete on variables', 'var v = 1\ng = 2\nlet a = delete v, b = delete g, c = typeof g, d = delete notThere', ['a', 'b', 'c', 'd']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('const', () => {
    // The parser already refuses these, before the code runs, so the editor shows the error.
    it.each([
        ['const a = 1\na = 2'],
        ['const a = 1\na++'],
        ['const a = 1\na += 1'],
        ['x = 2\nconst x = 1'],
    ])('refuses to change a const: %s', (code) => {
        expect(() => parseCode(code)).toThrow()
    })
})
