import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'vitest'
import { expectSameAsNode } from '@/core/tests/run'

// #private names, and the other parts of a class body: computed names, static blocks,
// `extends null`. Each test runs the same code in Node and compares.

describe('#private fields', () => {
    it.each([
        ['a private field', 'class C {\n  #n = 0\n  up() { this.#n++; return this.#n }\n}\nconst c = new C()\nc.up()\nlet a = c.up()', ['a', 'c']],
        ['a private field is not a property', 'class C { #n = 1; pub = 2 }\nconst c = new C()\nlet k = Object.keys(c), j = JSON.stringify(c), n = c["#n"], names = Object.getOwnPropertyNames(c)\nconst seen = []\nfor (const key in c) seen.push(key)', ['k', 'j', 'n', 'names', 'seen', 'c']],
        ['a private field without a value', 'class C {\n  #v\n  get() { return this.#v }\n  set(v) { this.#v = v; return this }\n}\nconst c = new C()\nlet a = c.get(), b = c.set(5).get()', ['a', 'b']],
        ['set in the constructor', 'class Account {\n  #balance\n  constructor(start) { this.#balance = start }\n  deposit(n) { this.#balance += n; return this }\n  get balance() { return this.#balance }\n}\nconst acc = new Account(10).deposit(5)\nlet b = acc.balance', ['b', 'acc']],
        ['each object has its own', 'class C {\n  #id\n  constructor(id) { this.#id = id }\n  same(other) { return this.#id === other.#id }\n  id() { return this.#id }\n}\nconst a = new C(1), b = new C(2)\nlet x = a.same(b), y = a.same(a), z = b.id()', ['x', 'y', 'z']],
        ['a private field holding an object', 'class Stack {\n  #items = []\n  push(x) { this.#items.push(x); return this }\n  get size() { return this.#items.length }\n  peek() { return this.#items[this.#items.length - 1] }\n}\nconst s = new Stack().push(1).push(2)\nlet n = s.size, p = s.peek()', ['n', 'p', 's']],
        ['used from an arrow function inside a method', 'class C {\n  #n = 2\n  doubles(list) { return list.map(x => x * this.#n) }\n}\nlet r = new C().doubles([1, 2])', ['r']],
        ['used from an arrow function kept in a field', 'class C {\n  #n = 5\n  read = () => this.#n\n}\nconst read = new C().read\nlet r = read()', ['r']],
        ['a private field in a class expression', 'const C = class {\n  #v = 3\n  get v() { return this.#v }\n}\nlet r = new C().v', ['r']],
        ['a private field that uses another field', 'class C {\n  a = 2\n  #b = this.a * 10\n  c = this.#b + 1\n}\nconst o = new C()', ['o']],
        ['#name in object', 'class C {\n  #x = 1\n  static has(o) { return #x in o }\n}\nlet a = C.has(new C()), b = C.has({})', ['a', 'b']],
        ['#name in something that is not an object', 'class C {\n  #x = 1\n  static has(o) { return #x in o }\n}\nC.has(5)', []],
        ['reading a private field of another object is an error', 'class A {\n  #x = 1\n  static read(o) { return o.#x }\n}\nA.read({})', []],
        ['writing a private field of another object is an error', 'class A {\n  #x = 1\n  static write(o) { o.#x = 2 }\n}\nA.write({})', []],
        ['reading a private field of undefined is an error', 'class A {\n  #x = 1\n  static read(o) { return o.#x }\n}\nA.read(undefined)', []],
        ['with ?.', 'class A {\n  #x = 1\n  static read(o) { return o?.#x }\n}\nlet a = A.read(undefined), b = A.read(new A())', ['a', 'b']],
        ['two classes each have their own #x', 'class A {\n  #x = "a"\n  a() { return this.#x }\n}\nclass B extends A {\n  #x = "b"\n  b() { return this.#x }\n}\nconst o = new B()\nlet x = o.a(), y = o.b()', ['x', 'y']],
        ['a child class cannot read the #private of its parent', 'class A { #x = 1; getX() { return this.#x } }\nclass B extends A { own() { return this.getX() + 1 } }\nlet r = new B().own()', ['r']],
        ['a class inside a method uses the outer #private', 'class Outer {\n  #secret = 7\n  make() {\n    const self = this\n    return class Inner { read() { return self.#secret } }\n  }\n}\nconst Inner = new Outer().make()\nlet r = new Inner().read()', ['r']],
        ['a frozen object can still change its private fields', 'class C {\n  #n = 0\n  constructor() { Object.freeze(this) }\n  up() { return ++this.#n }\n}\nconst c = new C()\nc.up()\nlet r = c.up()', ['r']],
        ['an object made by a class with private fields prints its other fields', 'class P { #s = 1; name = "Ana" }\nconsole.log(new P())', []],
        ['a private field with a destructuring and a closure', 'class Counter {\n  #count = 0\n  makeAdder() { return n => { this.#count += n; return this.#count } }\n}\nconst add = new Counter().makeAdder()\nadd(2)\nlet r = add(3)', ['r']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('#private methods, getters and setters', () => {
    it.each([
        ['a private method', 'class C {\n  #double(n) { return n * 2 }\n  run(n) { return this.#double(n) + 1 }\n}\nlet a = new C().run(4)', ['a']],
        ['a private method uses this', 'class C {\n  n = 3\n  #triple() { return this.n * 3 }\n  run() { return this.#triple() }\n}\nconst c = new C()\nlet a = c.run(), k = Object.keys(c)', ['a', 'k', 'c']],
        ['a private method calls another one', 'class C {\n  #a() { return 1 }\n  #b() { return this.#a() + 1 }\n  run() { return this.#b() }\n}\nlet r = new C().run()', ['r']],
        ['a private method in a class without fields or constructor', 'class C {\n  #m() { return "m" }\n  static run(o) { return o.#m() }\n}\nlet r = C.run(new C())', ['r']],
        ['a private getter and setter', 'class C {\n  #v = 1\n  get #double() { return this.#v * 2 }\n  set #double(x) { this.#v = x / 2 }\n  run() { this.#double = 10; return this.#double + this.#v }\n}\nlet r = new C().run()', ['r']],
        ['a static private field', 'class C {\n  static #count = 0\n  static next() { return ++C.#count }\n}\nC.next()\nlet a = C.next()', ['a']],
        ['a static private method', 'class C {\n  static #make(n) { return n + 1 }\n  static run() { return C.#make(1) + this.#make(2) }\n}\nlet a = C.run()', ['a']],
        ['counting objects with a static private field', 'class User {\n  static #made = 0\n  constructor(name) { this.name = name; User.#made++ }\n  static get made() { return User.#made }\n}\nnew User("a")\nnew User("b")\nlet n = User.made', ['n']],
        ['a child class does not have the static private of its parent', 'class A {\n  static #s = 1\n  static read() { return this.#s }\n}\nclass B extends A {}\nlet a = A.read()\nB.read()', []],
        ['private methods are set before the fields', 'class C {\n  v = this.#make()\n  #make() { return 5 }\n}\nconst c = new C()', ['c']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('the other parts of a class', () => {
    it.each([
        ['a computed method name', 'const k = "say"\nclass C { [k + "Hi"]() { return "hi" } }\nlet a = new C().sayHi()', ['a']],
        ['a computed field name', 'const k = "n"\nclass C { [k + 1] = 5; static [k + 2] = 6 }\nconst c = new C()\nlet s = C.n2', ['c', 's']],
        ['a computed name is worked out once, when the class is made', 'let i = 0\nclass C { ["f" + ++i] = 1 }\nconst a = new C(), b = new C()', ['a', 'b', 'i']],
        ['computed names run in order', 'const log = []\nconst k = n => { log.push(n); return n }\nclass C { [k("a")]() {} static [k("b")] = 1; [k("c")] = 2 }', ['log']],
        ['a method named by a text or a number', 'class C { "two words"() { return 1 } 5() { return 2 } }\nconst c = new C()\nlet a = c["two words"](), b = c[5]()', ['a', 'b']],
        ['a method named by a symbol', 'const tag = Symbol("tag")\nclass C { [tag]() { return "t" } }\nlet a = new C()[tag]()', ['a']],
        ['a static block', 'class C {\n  static x = 1\n  static { C.y = C.x + 1 }\n}\nlet a = C.y', ['a']],
        ['this in a static block is the class', 'class C {\n  static list = []\n  static { this.list.push("a"); this.ready = true }\n}\nlet l = C.list, r = C.ready', ['l', 'r']],
        ['static fields and blocks run in order', 'const log = []\nclass C {\n  static a = log.push("a")\n  static { log.push("block 1") }\n  static b = log.push("b")\n  static { log.push("block 2") }\n}', ['log']],
        ['a static block has its own variables', 'class C {\n  static { var x = 1; let y = 2; C.sum = x + y }\n}\nlet s = C.sum, t = typeof x', ['s', 't']],
        ['a static block can use private names', 'let read\nclass C {\n  #v = 42\n  static { read = o => o.#v }\n}\nlet r = read(new C())', ['r']],
        ['a static block with a loop', 'class Table {\n  static squares = []\n  static { for (let i = 1; i <= 3; i++) Table.squares.push(i * i) }\n}\nlet s = Table.squares', ['s']],
        ['a static block can make an object of the class', 'class C {\n  n = 1\n  static first\n  static { C.first = new C() }\n}\nlet f = C.first', ['f']],
        ['an error in a static block', 'class C {\n  static { throw new Error("bad class") }\n}', []],
        ['extends null', 'class N extends null { static hi() { return 1 } }\nlet a = N.hi(), b = Object.getPrototypeOf(N.prototype), c = typeof N', ['a', 'b', 'c']],
        ['new on a class that extends null is an error', 'class N extends null {}\nnew N()', []],
        ['super() in a class that extends null is an error', 'class N extends null { constructor() { super() } }\nnew N()', []],
        ['a field holding an arrow function keeps this', 'class Button {\n  label = "ok"\n  click = () => this.label\n}\nconst click = new Button().click\nlet r = click()', ['r']],
        ['a field without a value', 'class A { x; y = 1 }\nconst a = new A()\nlet has = a.hasOwnProperty("x")', ['a', 'has']],
        ['the prototype of a class cannot be replaced', 'class A { m() { return 1 } }\nA.prototype = {}\nlet r = new A().m(), k = Object.keys(A)', ['r', 'k']],
        ['the class example', fs.readFileSync(path.resolve(__dirname, '../../../examples/class/main.js'), 'utf8') + '\nconst s = new Student("Ana", 20, 3)\nlet g = s.greet(), i = s.info\ns.info = "Bo 30"\nlet n = s.name, c = Person.count, u = s.getUpperName(), h = s.sayHello(), an = Person.createAnonymous()', ['g', 'i', 'n', 'c', 'u', 'h', 'an', 's']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})
