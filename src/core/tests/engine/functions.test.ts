import { describe, it } from 'vitest'
import { expectSameAsNode } from '@/core/tests/run'

// Functions: how they are written, called, given inputs and how they give answers back.

describe('calling functions', () => {
    it.each([
        ['a function declaration', 'function add(a, b) { return a + b }\nlet r = add(2, 3)', ['r']],
        ['a function expression', 'const add = function (a, b) { return a + b }\nlet r = add(2, 3)', ['r']],
        ['an arrow function with a body', 'const add = (a, b) => { return a + b }\nlet r = add(2, 3)', ['r']],
        ['an arrow function without a body', 'const add = (a, b) => a + b\nconst one = x => x\nlet r = add(2, 3), s = one(7)', ['r', 's']],
        ['an arrow function giving back an object', 'const make = () => ({ ok: true })\nlet r = make()', ['r']],
        ['no return gives undefined', 'function f() { let x = 1 }\nlet r = f()', ['r']],
        ['return without a value gives undefined', 'function f() { return }\nlet r = f()', ['r']],
        ['return stops the function', 'let after = false\nfunction f() { return 1; after = true }\nlet r = f()', ['r', 'after']],
        ['return from inside a loop', 'function first(list) { for (let i = 0; i < list.length; i++) { if (list[i] > 2) return list[i] } return -1 }\nlet a = first([1, 5, 3]), b = first([1])', ['a', 'b']],
        ['missing arguments are undefined', 'function f(a, b) { return b }\nlet r = f(1)', ['r']],
        ['extra arguments are ignored', 'function f(a) { return a }\nlet r = f(1, 2, 3)', ['r']],
        ['default parameters', 'function greet(name, word = "Hi") { return word + " " + name }\nlet a = greet("Ana"), b = greet("Bo", "Yo"), c = greet("Cy", undefined)', ['a', 'b', 'c']],
        ['a default can use an earlier parameter', 'function f(a, b = a * 2) { return a + b }\nlet r = f(3)', ['r']],
        ['rest parameters', 'function f(first, ...rest) { return [first, rest] }\nlet r = f(1, 2, 3), s = f()', ['r', 's']],
        ['spreading arguments', 'function add(a, b, c) { return a + b + c }\nconst nums = [1, 2, 3]\nlet r = add(...nums), s = add(0, ...[5, 5])', ['r', 's']],
        ['destructuring parameters', 'function f({ name, age = 1 }, [x, y]) { return name + age + x + y }\nlet r = f({ name: "A" }, [2, 3])', ['r']],
        ['calls inside calls', 'const double = n => n * 2\nconst inc = n => n + 1\nlet r = double(inc(double(3)))', ['r']],
        ['calling right away', 'let r = (function () { return 5 })(), s = (() => 6)()', ['r', 's']],
        ['a function as an argument', 'const apply = (f, x) => f(x)\nlet r = apply(n => n * n, 4)', ['r']],
        ['a function that gives back a function', 'const adder = a => b => a + b\nlet r = adder(2)(3)', ['r']],
        ['a function stored in an object', 'const tools = { twice: n => n * 2 }\nlet r = tools.twice(4), s = tools["twice"](5)', ['r', 's']],
        ['a function stored in an array', 'const list = [n => n + 1]\nlet r = list[0](1)', ['r']],
        ['a function is a value', 'function f() {}\nconst g = f\nlet same = f === g', ['same']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('recursion', () => {
    const FIBONACCI = 'function fib(n) {\n  if (n <= 1) {\n    return n\n  }\n  return fib(n - 1) + fib(n - 2)\n}\n'
    it.each([0, 1, 2, 3, 4, 5, 7, 10])('fib(%i)', (n) => {
        expectSameAsNode(`${FIBONACCI}let result = fib(${n})`, ['result'])
    })

    it.each([
        ['factorial', 'function fact(n) { return n <= 1 ? 1 : n * fact(n - 1) }\nlet r = fact(6)', ['r']],
        ['each call has its own n', 'function down(n, seen) { if (n === 0) return seen; return down(n - 1, [...seen, n]) }\nlet r = down(3, [])', ['r']],
        ['two functions calling each other', 'function isEven(n) { return n === 0 ? true : isOdd(n - 1) }\nfunction isOdd(n) { return n === 0 ? false : isEven(n - 1) }\nlet a = isEven(4), b = isOdd(7)', ['a', 'b']],
        ['a named function expression calls itself', 'const fact = function inner(n) { return n <= 1 ? 1 : n * inner(n - 1) }\nlet r = fact(5)', ['r']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('closures', () => {
    it.each([
        ['a counter keeps its own count', 'function makeCounter() {\n  let count = 0\n  return () => { count = count + 1; return count }\n}\nconst c1 = makeCounter()\nconst c2 = makeCounter()\nc1()\nc1()\nlet a = c1(), b = c2()', ['a', 'b']],
        ['the module pattern', 'function createCounter() {\n  let count = 0\n  return {\n    increment() { count++; return count },\n    reset() { count = 0 }\n  }\n}\nconst counter = createCounter()\ncounter.increment()\nlet a = counter.increment()\ncounter.reset()\nlet b = counter.increment()', ['a', 'b']],
        ['a function sees where it was written, not who calls it', 'let x = "global"\nfunction show() { return x }\nfunction caller() { let x = "caller"; return show() }\nlet r = caller()', ['r']],
        ['a called function cannot see the caller\'s variables', 'function inner() { return typeof secret }\nfunction outer() { let secret = 1; return inner() }\nlet r = outer()', ['r']],
        ['reading a caller\'s variable is an error', 'function inner() { return secret }\nfunction outer() { let secret = 1; return inner() }\nouter()', []],
        ['an inner function changes the outer variable', 'function outer() { let n = 1; const bump = () => { n = n + 10 }; bump(); bump(); return n }\nlet r = outer()', ['r']],
        ['let in a for loop gives each round its own i', 'const fns = []\nfor (let i = 0; i < 3; i++) { fns[i] = () => i }\nlet r = [fns[0](), fns[1](), fns[2]()]', ['r']],
        ['var in a for loop is shared by all rounds', 'const fns = []\nfor (var i = 0; i < 3; i++) { fns[i] = () => i }\nlet r = [fns[0](), fns[1](), fns[2]()]', ['r']],
        ['let in for...of gives each round its own item', 'const fns = []\nfor (const item of ["a", "b"]) { fns[fns.length] = () => item }\nlet r = [fns[0](), fns[1]()]', ['r']],
        ['a closure inside a block', 'let get\n{ let hidden = 42; get = () => hidden }\nlet r = get()', ['r']],
        ['a closure made in a recursive call', 'function make(n) { if (n === 0) return []; const rest = make(n - 1); return [...rest, () => n] }\nconst fns = make(3)\nlet r = [fns[0](), fns[1](), fns[2]()]', ['r']],
        ['an adder made from another function', 'const makeAdder = (a) => (b) => a + b\nconst add5 = makeAdder(5), add10 = makeAdder(10)\nlet r = [add5(1), add10(1)]', ['r']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})
