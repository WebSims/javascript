import { describe, it } from 'vitest'
import { expectSameAsNode } from '@/core/tests/run'

// Plain values and the operators that work on them, compared with real JavaScript.

describe('values', () => {
    it.each([
        ['numbers', 'let a = 1, b = 2.5, c = -3, d = 0.1 + 0.2, e = 9999999999999999, f = 1e3', ['a', 'b', 'c', 'd', 'e', 'f']],
        ['texts', 'let a = "double", b = \'single\', c = "", d = "with \\"quotes\\" and \\n new line"', ['a', 'b', 'c', 'd']],
        ['booleans, null and undefined', 'let a = true, b = false, c = null, d = undefined, e', ['a', 'b', 'c', 'd', 'e']],
        ['NaN and Infinity', 'let a = NaN, b = Infinity, c = -Infinity, d = 0 / 0, e = 1 / 0', ['a', 'b', 'c', 'd', 'e']],
        ['template literals', 'let name = "Ana", n = 2\nlet a = `Hi ${name}!`, b = `${n} + ${n} = ${n + n}`, c = `plain`, d = `${[1, 2]} ${null} ${undefined} ${{}}`', ['a', 'b', 'c', 'd']],
        ['template literals over lines', 'let a = `one\ntwo`', ['a']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('math', () => {
    it.each([
        ['+ - * / % **', 'let a = 7 + 2, b = 7 - 2, c = 7 * 2, d = 7 / 2, e = 7 % 2, f = 2 ** 10, g = -7 % 3', ['a', 'b', 'c', 'd', 'e', 'f', 'g']],
        ['order of operations', 'let a = 2 + 3 * 4, b = (2 + 3) * 4, c = 2 ** 3 ** 2, d = 10 - 4 - 3, e = 100 / 10 / 5', ['a', 'b', 'c', 'd', 'e']],
        ['text and numbers', 'let a = "1" + 2, b = 1 + "2", c = 1 + 2 + "3", d = "3" - 1, e = "3" * "4", f = "a" - 1', ['a', 'b', 'c', 'd', 'e', 'f']],
        ['joining texts', 'let a = "Hello, " + "world", b = "x" + true + null + undefined', ['a', 'b']],
        ['unary + - ! ~', 'let a = +"5", b = -"5", c = !0, d = !!"text", e = ~5, f = +true, g = -null, h = +""', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']],
        ['typeof', 'let a = typeof 1, b = typeof "x", c = typeof true, d = typeof undefined, e = typeof null, f = typeof {}, g = typeof [], h = typeof function () {}, i = typeof (() => 1), j = typeof notDeclared', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']],
        ['void', 'let a = void 0, b = void "x"', ['a', 'b']],
        ['bitwise', 'let a = 5 & 3, b = 5 | 3, c = 5 ^ 3, d = 1 << 4, e = -16 >> 2, f = -16 >>> 28', ['a', 'b', 'c', 'd', 'e', 'f']],
        ['objects as numbers and texts', 'let a = [] + [], b = [] + {}, c = [1, 2] + [3], d = [1, [2, 3]] + "", e = [null, undefined, 1] + "", f = {} + "x", g = [5] * 2, h = [] - 1', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']],
        ['true and false in math', 'let a = true + true + true, b = true - true, c = (![] + [] + ![]).length, d = 9 + "1", e = 91 - "1"', ['a', 'b', 'c', 'd', 'e']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('comparisons', () => {
    it.each([
        ['< <= > >=', 'let a = 1 < 2, b = 2 <= 2, c = 3 > 4, d = 4 >= 5, e = "a" < "b", f = "10" < "9", g = 10 < "9", h = "B" < "a"', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']],
        ['texts with quotes in comparisons', 'let a = "it\'s" < "it\\"s", b = "a\\\\b" + "\\"", c = "x\\ny" > "x"', ['a', 'b', 'c']],
        ['=== and !==', 'let a = 1 === 1, b = 1 === "1", c = null === undefined, d = NaN === NaN, e = "a" !== "a", f = 0 === -0', ['a', 'b', 'c', 'd', 'e', 'f']],
        ['== and !=', 'let a = 1 == "1", b = 0 == false, c = null == undefined, d = null == 0, e = undefined == false, f = "" == 0, g = "0" == false, h = NaN == NaN, i = 1 != "2"', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i']],
        ['== with objects', 'const o = {}, p = o\nlet a = o == p, b = o == {}, c = [] == 0, d = [1] == 1, e = [1, 2] == "1,2", f = o == null, g = null == o, h = [] == ""', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']],
        ['=== with objects', 'const o = {}\nconst p = o\nlet a = o === p, b = o === {}, c = [] === [], d = o !== p', ['a', 'b', 'c', 'd']],
        ['in', 'const o = { a: 1 }\nconst list = [5, 6]\nlet a = "a" in o, b = "b" in o, c = 0 in list, d = 2 in list, e = "length" in list', ['a', 'b', 'c', 'd', 'e']],
        ['0.1 + 0.2', 'let a = 0.1 + 0.2 == 0.3, b = 0.5 + 0.1 == 0.6', ['a', 'b']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('logic', () => {
    it.each([
        ['&& || keep the deciding value', 'let a = 1 && 2, b = 0 && 2, c = 0 || "x", d = "y" || "x", e = null ?? "d", f = 0 ?? "d", g = undefined ?? null', ['a', 'b', 'c', 'd', 'e', 'f', 'g']],
        ['&& || skip the right side', 'let calls = 0\nconst hit = () => { calls = calls + 1; return true }\nlet a = false && hit(), b = true || hit(), c = 1 ?? hit(), d = true && hit()', ['a', 'b', 'c', 'd', 'calls']],
        ['mixed && and ||', 'const g = true && false && true, h = true || false, i = g && false || h, j = g || false && h', ['g', 'h', 'i', 'j']],
        ['? :', 'let age = 20\nlet a = age >= 18 ? "adult" : "child", b = age > 30 ? "old" : age > 10 ? "teen+" : "kid"', ['a', 'b']],
        ['? : runs only one side', 'let calls = 0\nconst hit = () => { calls++; return calls }\nlet a = true ? 1 : hit(), b = false ? hit() : 2', ['a', 'b', 'calls']],
        ['comma', 'let a, b\nlet c = (a = 1, b = 2, a + b)', ['a', 'b', 'c']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})
