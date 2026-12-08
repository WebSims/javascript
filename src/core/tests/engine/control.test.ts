import { describe, it } from 'vitest'
import { expectSameAsNode } from '@/core/tests/run'

// Choosing what runs next: if, switch and loops.

describe('if', () => {
    it.each([
        ['if / else if / else', 'const pick = (age) => {\n  let label = "none"\n  if (age >= 18) {\n    label = "adult"\n  } else if (age > 12) {\n    label = "teen"\n  } else {\n    label = "child"\n  }\n  return label\n}\nlet a = pick(30), b = pick(15), c = pick(5)', ['a', 'b', 'c']],
        ['truthy and falsy tests', 'const seen = []\nfor (const v of [0, 1, "", "x", null, undefined, NaN, [], {}]) { if (v) { seen[seen.length] = true } else { seen[seen.length] = false } }', ['seen']],
        ['if without braces', 'let x = 0\nif (true) x = 1\nif (false) x = 2; else x = x + 10', ['x']],
        ['nested if', 'let r\nconst x = 2\nif (x == 1) { r = "one" } else { if (x == 2) { r = "two" } }', ['r']],
        ['the if example', 'if (1); 6\nif (5) x = 1\nif (7) if (8) 9\nif (0) {\n    if (0) { }\n}\nif (0) 0; else;\nif (0) { } else if (0); else 1;\nif (true) {\n    let a = 5;\n}\nif (false) a = 1; else b = 2;\nif (x == 1) {\n    y = 2;\n} else {\n    if (x == 2) {\n        y = 3;\n    }\n}\nlet result = true ? 1 : 2;\nconst fn = () => {\n    if (true) return 5;\n};\nfn();\nif ((a = 1, b = 2, a + b > 2)) { true }', ['x', 'y', 'a', 'b', 'result']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('switch', () => {
    it.each([
        ['picks the matching case', 'const name = (n) => { switch (n) { case 1: return "one"; case 2: return "two"; default: return "many" } }\nlet r = [name(1), name(2), name(9)]', ['r']],
        ['runs on into the next case without break', 'const seen = []\nswitch (2) { case 1: seen[seen.length] = 1\ncase 2: seen[seen.length] = 2\ncase 3: seen[seen.length] = 3; break\ncase 4: seen[seen.length] = 4 }', ['seen']],
        ['default in the middle', 'let r = []\nswitch ("x") { case "a": r = [...r, "a"]\ndefault: r = [...r, "d"]\ncase "b": r = [...r, "b"] }', ['r']],
        ['compares with ===', 'let r = "none"\nswitch ("1") { case 1: r = "number"; break; case "1": r = "text"; break }', ['r']],
        ['no match and no default', 'let r = 0\nswitch (5) { case 1: r = 1 }', ['r']],
        ['let inside cases', 'let r\nswitch (1) { case 1: let x = "in"; r = x; break }', ['r']],
        ['continue in a switch goes to the loop', 'let r = []\nfor (let i = 0; i < 3; i++) { switch (i) { case 1: continue } r = [...r, i] }', ['r']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('loops', () => {
    it.each([
        ['for adds numbers', 'let sum = 0\nfor (let i = 1; i <= 5; i++) { sum = sum + i }', ['sum']],
        ['for counting down', 'let r = []\nfor (let i = 3; i > 0; i--) r = [...r, i]', ['r']],
        ['for with var and outside counter', 'let i\nlet n = 0\nfor (i = 0; i < 4; i += 2) n++', ['i', 'n']],
        ['for without parts', 'let n = 0\nfor (;;) { n++; if (n === 3) break }', ['n']],
        ['for with two variables', 'let r = []\nfor (let i = 0, j = 10; i < j; i += 4, j -= 1) r = [...r, i + ":" + j]', ['r']],
        ['the loop variable is gone after the loop', 'for (let i = 0; i < 2; i++) {}\nlet r = typeof i', ['r']],
        ['the for-loop example', 'i = 10\nlet x = 0\nx = i++\nfor (let i = 0; i <= 3; i++) {\n    i\n}', ['i', 'x']],
        ['while', 'let n = 1\nwhile (n < 100) n = n * 3', ['n']],
        ['while that never runs', 'let n = 0\nwhile (false) n++', ['n']],
        ['do while runs at least once', 'let n = 0\ndo { n++ } while (false)\nlet m = 0\ndo { m += 2 } while (m < 7)', ['n', 'm']],
        ['break', 'let r = []\nfor (let i = 0; i < 10; i++) { if (i === 3) break; r = [...r, i] }', ['r']],
        ['continue', 'let r = []\nfor (let i = 0; i < 5; i++) { if (i % 2) continue; r = [...r, i] }', ['r']],
        ['continue in while', 'let i = 0, r = []\nwhile (i < 5) { i++; if (i === 2) continue; r = [...r, i] }', ['r']],
        ['continue in do while checks the test', 'let i = 0\ndo { i++; continue } while (i < 3)', ['i']],
        ['break leaves only the inner loop', 'let r = []\nfor (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) { if (j === 1) break; r = [...r, i + "" + j] } }', ['r']],
        ['labelled break leaves the outer loop', 'let r = []\nouter: for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) { if (j === 1 && i === 1) break outer; r = [...r, i + "" + j] } }', ['r']],
        ['labelled continue', 'let r = []\nouter: for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) { if (j === 1) continue outer; r = [...r, i + "" + j] } }', ['r']],
        ['break out of a labelled block', 'let r = 1\nblock: { r = 2; break block; r = 3 }', ['r']],
        ['for...of an array', 'let sum = 0\nfor (const n of [1, 2, 3]) sum += n', ['sum']],
        ['for...of a text', 'let r = []\nfor (const letter of "abc") r = [letter, ...r]', ['r']],
        ['for...of with destructuring', 'let r = []\nfor (const [a, b] of [[1, 2], [3, 4]]) r = [...r, a + b]', ['r']],
        ['for...of with an outside variable', 'let item\nfor (item of [1, 2]) {}', ['item']],
        ['for...of sees items added during the loop', 'const list = [1, 2]\nlet n = 0\nfor (const x of list) { n++; if (list.length < 4) list[list.length] = x * 10 }', ['n', 'list']],
        ['for...of a number is an error', 'for (const x of 5) {}', []],
        ['for...of an object is an error', 'const o = {}\nfor (const x of o) {}', []],
        ['for...in an object', 'const o = { a: 1, b: 2 }\nlet keys = [], sum = 0\nfor (const key in o) { keys = [...keys, key]; sum += o[key] }', ['keys', 'sum']],
        ['for...in an array', 'let keys = []\nfor (const i in ["x", "y"]) keys = [...keys, i]', ['keys']],
        ['for...in null does nothing', 'let n = 0\nfor (const k in null) n++', ['n']],
        ['break in for...of and for...in', 'let a = 0, b = 0\nfor (const x of [1, 2, 3]) { if (x === 2) break; a += x }\nfor (const k in { p: 1, q: 2 }) { b++; break }', ['a', 'b']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})
