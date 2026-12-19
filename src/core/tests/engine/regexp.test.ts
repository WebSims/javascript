import { describe, expect, it } from 'vitest'
import { expectSameAsNode, runEngine } from '@/core/tests/run'

// Regular expressions: /pattern/flags, RegExp, test and exec, and the text methods that take one.
// Each test runs the same code in Node and compares.

describe('regular expressions', () => {
    it.each([
        ['a literal is an object', 'const re = /ab+c/gi\nlet a = typeof re, b = re instanceof RegExp, c = re instanceof Object, d = re.constructor === RegExp', ['re', 'a', 'b', 'c', 'd']],
        ['what it knows about itself', 'const re = /a\\/b/gimsuyd\nlet a = re.source, b = re.flags, c = re.global, d = re.ignoreCase, e = re.multiline, f = re.dotAll, g = re.unicode, h = re.sticky, i = re.hasIndices, j = /a/.global, k = re.lastIndex', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k']],
        ['as text', 'const re = /\\d+/g\nlet a = String(re), b = re.toString(), c = `${re}`, d = re + "", e = [/a/, /b/i].join(" ")', ['a', 'b', 'c', 'd', 'e']],
        ['each literal makes its own object', 'const make = () => /a/\nlet a = make() === make(), b = /a/ == /a/', ['a', 'b']],
        ['new RegExp', 'const a = new RegExp("a+", "g")\nconst b = new RegExp("\\\\d{2}")\nconst c = RegExp("x", "i")\nconst d = new RegExp(a)\nconst e = new RegExp(a, "i")\nconst f = new RegExp()\nconst g = new RegExp("")\nlet same = d === a, kept = RegExp(a) === a', ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'same', 'kept']],
        ['a pattern made from a variable', 'const word = "cat"\nconst re = new RegExp(`\\\\b${word}s?\\\\b`, "gi")\nlet a = "Cat, cats and concat".match(re)', ['re', 'a']],
        ['a pattern that makes no sense', 'const re = new RegExp("(")', []],
        ['flags that do not exist', 'const re = new RegExp("a", "xyz")', []],
        ['a bad pattern can be caught', 'let name\ntry { new RegExp("[") } catch (e) { name = e.name + " " + (e instanceof SyntaxError) }', ['name']],
        ['its own properties', 'const re = /a/\nre.note = "mine"\nlet a = re.note, b = Object.keys(re), c = "lastIndex" in re, d = re.hasOwnProperty("lastIndex"), e = JSON.stringify({ re })', ['a', 'b', 'c', 'd', 'e']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('test and exec', () => {
    it.each([
        ['test', 'let a = /b/.test("abc"), b = /^b/.test("abc"), c = /\\d/.test(12), d = /undefined/.test(), e = /A/i.test("a")', ['a', 'b', 'c', 'd', 'e']],
        ['test in an if', 'const email = "ana@site.org"\nlet ok\nif (/^\\S+@\\S+\\.\\S+$/.test(email)) { ok = "yes" } else { ok = "no" }', ['ok']],
        ['exec gives the match and its groups', 'const m = /(\\d+)-(\\d+)/.exec("call 555-1234 now")\nlet a = m[0], b = m[1], c = m[2], d = m.index, e = m.input, f = m.length, g = m.groups, h = Array.isArray(m)', ['m', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']],
        ['exec without a match', 'const m = /x/.exec("abc")', ['m']],
        ['a group that did not take part', 'const m = /(a)|(b)/.exec("b")\nlet a = m[1], b = m[2]', ['m', 'a', 'b']],
        ['named groups', 'const m = /(?<year>\\d{4})-(?<month>\\d{2})/.exec("on 2024-05")\nlet a = m.groups.year, b = m.groups.month, c = Object.keys(m.groups)\nconst { year, month } = m.groups', ['a', 'b', 'c', 'year', 'month']],
        ['a /g one remembers where it stopped', 'const re = /a/g\nlet a = re.test("aXa"), i = re.lastIndex, b = re.test("aXa"), j = re.lastIndex, c = re.test("aXa"), k = re.lastIndex', ['re', 'a', 'i', 'b', 'j', 'c', 'k']],
        ['one without /g starts over each time', 'const re = /a/\nlet a = re.test("a"), b = re.test("a"), i = re.lastIndex', ['a', 'b', 'i']],
        ['a loop over exec', 'const re = /\\d+/g\nconst found = []\nlet m\nwhile ((m = re.exec("a1b22c333")) !== null) {\n  found.push(m[0] + "@" + m.index + "-" + re.lastIndex)\n}', ['found', 're']],
        ['lastIndex can be set', 'const re = /a/g\nre.lastIndex = 2\nconst m = re.exec("aaXa")\nlet a = m.index, b = re.lastIndex\nre.lastIndex = 0', ['a', 'b', 're']],
        ['a sticky one', 'const re = /a/y\nlet a = re.test("ba"), b = re.lastIndex\nre.lastIndex = 1\nlet c = re.test("ba"), d = re.lastIndex', ['a', 'b', 'c', 'd']],
        ['where the groups are, with /d', 'const m = /a(b)/d.exec("xab")\nlet a = m.indices[0], b = m.indices[1]', ['a', 'b']],
        ['test on something else', 'const test = /a/.test\ntest("a")', []],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('text methods with a regular expression', () => {
    it.each([
        ['match gives the first match', 'const m = "2024-05-17".match(/(\\d+)-(\\d+)/)\nlet a = m[0], b = m[1], c = m.index, d = m.input', ['m', 'a', 'b', 'c', 'd']],
        ['match with /g gives every match', 'let a = "a1b22c333".match(/\\d+/g), b = "abc".match(/\\d/g), c = "abc".match(/\\d/)', ['a', 'b', 'c']],
        ['match with a text, a number or nothing', 'let a = "a.b".match("."), b = "a1".match(1), c = "abc".match(), d = "a null".match(null)', ['a', 'b', 'c', 'd']],
        ['match leaves a /g one at the start', 'const re = /a/g\nre.lastIndex = 1\nlet a = "aa".match(re), i = re.lastIndex', ['a', 'i']],
        ['matchAll in a spread', 'const all = [..."a1b2".matchAll(/([a-z])(\\d)/g)]\nlet a = all.length, b = all[0][1], c = all[1][2], d = all[1].index', ['all', 'a', 'b', 'c', 'd']],
        ['matchAll in a loop', 'const pairs = []\nfor (const m of "x=1, y=22".matchAll(/(\\w)=(\\d+)/g)) {\n  pairs.push(m[1] + ":" + m[2])\n}', ['pairs']],
        ['matchAll needs /g', 'const all = "abc".matchAll(/b/)', []],
        ['matchAll with a text', 'const all = Array.from("a.b.c".matchAll("b"), m => m.index)', ['all']],
        ['search', 'let a = "hello world".search(/o/), b = "abc".search(/x/), c = "a.b".search("."), d = "abc".search()', ['a', 'b', 'c', 'd']],
        ['split', 'let a = "a1b22c".split(/\\d+/), b = "a, b;c".split(/[,;]\\s*/), c = "abc".split(/(b)/), d = "a1b2c".split(/\\d/, 2), e = "abc".split(/(?:)/), f = "one  two".split(/\\s+/)', ['a', 'b', 'c', 'd', 'e', 'f']],
        ['split without a regular expression still works', 'let a = "a,b".split(","), b = "abc".split(""), c = "abc".split(), d = "a,b,c".split(",", 2), e = "a1b".split(1)', ['a', 'b', 'c', 'd', 'e']],
        ['replace', 'let a = "a1b22".replace(/\\d+/, "#"), b = "a1b22".replace(/\\d+/g, "#"), c = "Hello".replace(/l/gi, "L"), d = "abc".replace(/x/, "y")', ['a', 'b', 'c', 'd']],
        ['replace with $1, $& and friends', 'let a = "John Smith".replace(/(\\w+)\\s(\\w+)/, "$2, $1"), b = "abc".replace(/b/, "[$&]"), c = "abc".replace(/b/, "$`|$\'"), d = "a".replace(/a/, "$$"), e = "2020-01".replace(/(?<y>\\d+)-(?<m>\\d+)/, "$<m>/$<y>")', ['a', 'b', 'c', 'd', 'e']],
        ['replace with a function', 'let a = "aBc".replace(/[a-z]/g, letter => letter.toUpperCase())\nlet b = "3 apples and 5 pears".replace(/\\d+/g, n => n * 2)\nlet c = "a-b".replace(/(\\w)-(\\w)/, (whole, x, y, at, text) => y + x + at + text.length)', ['a', 'b', 'c']],
        ['the function gets the named groups', 'let a = "2024-05".replace(/(?<y>\\d+)-(?<m>\\d+)/, (...parts) => {\n  const groups = parts[parts.length - 1]\n  return groups.m + "/" + groups.y\n})', ['a']],
        ['replace with a text and a function', 'let a = "abc".replace("b", m => m.toUpperCase()), b = "aaa".replaceAll("a", (m, i) => i), c = "abc".replace("x", () => "y")', ['a', 'b', 'c']],
        ['the function is called once for each match, in order', 'const seen = []\nlet a = "a1b2".replace(/\\d/g, (digit, at) => {\n  seen.push(digit + "@" + at)\n  return ""\n})', ['seen', 'a']],
        ['an error in the function stops the replace', 'let a = "abc".replace(/b/, m => m.nope.x)', []],
        ['what the function gives back becomes text', 'let a = "abc".replace(/b/, () => 5), b = "abc".replace(/b/, () => null), c = "abc".replace(/b/, () => [1, 2]), d = "abc".replace(/b/, () => "$&")', ['a', 'b', 'c', 'd']],
        ['replaceAll', 'let a = "a-b-c".replaceAll(/-/g, "+"), b = "a-b-c".replaceAll("-", "+"), c = "aXbxc".replaceAll(/x/gi, m => `(${m})`)', ['a', 'b', 'c']],
        ['replaceAll needs /g', 'let a = "x".replaceAll(/x/, "y")', []],
        ['replace still works with plain texts', 'let a = "a-b-c".replace("-", "+"), b = "a.b".replace(".", "!"), c = "abc".replace("b"), d = "a1".replace(1, 2)', ['a', 'b', 'c', 'd']],
        ['a text method on null', 'let s = null\ns.replace(/a/, "b")', []],
        ['real uses', 'const slug = "  Hello, World! It is 2024 ".trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")\nconst words = "the quick  brown fox".split(/\\s+/).length\nconst digits = "tel: +1 (555) 010-9999".replace(/\\D/g, "")\nconst title = "hello big world".replace(/\\b\\w/g, c => c.toUpperCase())\nconst vowels = ("education".match(/[aeiou]/g) || []).length', ['slug', 'words', 'digits', 'title', 'vowels']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('regular expressions in the steps', () => {
    it('a literal is one step pair that makes the object', () => {
        const steps = runEngine('const re = /a/g')
        const made = steps.filter(step => step.memoryChange.type === 'create_heap_object')
        expect(made).toHaveLength(1)
        expect(made[0].node.type).toBe('Literal')
    })

    it('a function given to replace is called from replace', () => {
        const steps = runEngine('const up = c => c.toUpperCase()\nlet a = "ab".replace(/[a-z]/g, up)')
        const calls = steps.filter(step => step.type === 'function_call')
        expect(calls.map(step => step.calledBy)).toEqual(['replace', 'replace'])
        expect(steps.filter(step => step.nativeCall === 'String.prototype.replace')).toHaveLength(1)
    })
})
