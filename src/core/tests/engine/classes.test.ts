import { describe, it } from 'vitest'
import { expectSameAsNode } from '@/core/tests/run'

// `this`, `new` and classes. Each test runs the same code in Node and compares.

describe('this', () => {
    it.each([
        ['this in a method is the object before the dot', 'const user = { name: "Ana", hi() { return "Hi, " + this.name } }\nlet a = user.hi()', ['a']],
        ['a method can change its object', 'const counter = { count: 0, up() { this.count++; return this } }\ncounter.up().up()', ['counter']],
        ['a method borrowed by another object', 'function hi() { return this.name }\nconst a = { name: "A", hi }, b = { name: "B", hi }\nlet x = a.hi(), y = b.hi()', ['x', 'y']],
        ['this in an arrow function is the one around it', 'const o = { name: "o", later() { const f = () => this.name; return f() } }\nlet a = o.later()', ['a']],
        ['this in a callback arrow', 'const team = { name: "Reds", members: ["a", "b"], list() { return this.members.map(m => m + " of " + this.name) } }\nconst r = team.list()', ['r']],
        ['a method taken off its object loses this', '"use strict"\nconst o = { name: "o", get() { return this } }\nconst get = o.get\nlet a = get()', ['a']],
        ['this at the top of a strict program', '"use strict"\nfunction f() { return this }\nlet a = f()', ['a']],
        ['reading a property of a lost this is an error', '"use strict"\nconst o = { name: "o", get() { return this.name } }\nconst get = o.get\nget()', []],
        ['this with call and apply', 'function full(last) { return this.first + " " + last }\nlet a = full.call({ first: "Ana" }, "B"), b = full.apply({ first: "Bo" }, ["C"])', ['a', 'b']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('new with functions', () => {
    it.each([
        ['new makes an object', 'function Person(name) { this.name = name; this.legs = 2 }\nconst p = new Person("Ana")', ['p']],
        ['methods on the prototype are shared', 'function Dog(name) { this.name = name }\nDog.prototype.bark = function () { return this.name + " says woof" }\nconst a = new Dog("Rex"), b = new Dog("Fido")\nlet x = a.bark(), y = b.bark(), same = a.bark === b.bark', ['x', 'y', 'same']],
        ['instanceof', 'function A() {}\nfunction B() {}\nconst a = new A()\nlet x = a instanceof A, y = a instanceof B, z = a instanceof Object, w = [] instanceof Array', ['x', 'y', 'z', 'w']],
        ['a constructor that gives back an object', 'function F() { this.a = 1; return { b: 2 } }\nconst o = new F()', ['o']],
        ['a constructor that gives back a primitive', 'function F() { this.a = 1; return 5 }\nconst o = new F()', ['o']],
        ['new on an arrow function is an error', 'const F = () => {}\nnew F()', []],
        ['new on something that is not a function', 'const x = 5\nnew x()', []],
        ['new on a method is an error', 'const o = { m() {} }\nnew o.m()', []],
        ['new Object and new Array', 'const o = new Object()\nconst a = new Array(2, 3)', ['o', 'a']],
        ['the constructor property', 'function P() {}\nconst p = new P()\nclass Q {}\nlet a = p.constructor === P, b = ({}).constructor === Object, c = new Q().constructor === Q, d = [].constructor === Array', ['a', 'b', 'c', 'd']],
        ['changing the prototype of a function', 'function P() {}\nP.prototype = { kind: "p" }\nconst p = new P()\nlet k = p.kind, own = Object.keys(p)', ['k', 'own']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('classes', () => {
    it.each([
        ['a class with a constructor and a method', 'class Person {\n  constructor(name) { this.name = name }\n  greet() { return "Hi, I am " + this.name }\n}\nconst p = new Person("Ana")\nlet a = p.greet()', ['p', 'a']],
        ['fields', 'class Counter {\n  count = 0\n  step = 2\n  up() { this.count += this.step }\n}\nconst c = new Counter()\nc.up()\nc.up()', ['c']],
        ['fields are set before the constructor runs', 'class A {\n  x = 1\n  constructor() { this.y = this.x + 1 }\n}\nconst a = new A()', ['a']],
        ['fields can use this', 'class A {\n  a = 2\n  b = this.a * 10\n}\nconst o = new A()', ['o']],
        ['static members', 'class MathPlus {\n  static two = 2\n  static double(n) { return n * MathPlus.two }\n}\nlet a = MathPlus.double(4), b = MathPlus.two', ['a', 'b']],
        ['static fields can use this', 'class A {\n  static base = 10\n  static more = this.base + 1\n}\nlet a = A.more', ['a']],
        ['each object has its own fields', 'class Box { items = [] }\nconst a = new Box(), b = new Box()\na.items.push(1)', ['a', 'b']],
        ['methods are shared', 'class A { m() {} }\nconst x = new A(), y = new A()\nlet same = x.m === y.m, own = x.hasOwnProperty("m")', ['same', 'own']],
        ['extends and super', 'class Animal {\n  constructor(name) { this.name = name }\n  speak() { return this.name + " makes a sound" }\n}\nclass Dog extends Animal {\n  constructor(name) { super(name); this.kind = "dog" }\n  speak() { return this.name + " barks" }\n}\nconst d = new Dog("Rex")\nlet a = d.speak(), b = d instanceof Dog, c = d instanceof Animal', ['d', 'a', 'b', 'c']],
        ['a child class without a constructor', 'class A { constructor(x) { this.x = x } }\nclass B extends A { y = 2 }\nconst b = new B(1)', ['b']],
        ['super.method()', 'class A { hi() { return "A" } }\nclass B extends A { hi() { return super.hi() + "B" } }\nlet r = new B().hi()', ['r']],
        ['fields of the child are set after super()', 'class A { constructor() { this.order = ["A"] } }\nclass B extends A {\n  tag = this.order.push("field")\n  constructor() { super(); this.order.push("B") }\n}\nconst b = new B()', ['b']],
        ['inherited static methods', 'class A { static make() { return "made" } }\nclass B extends A {}\nlet r = B.make()', ['r']],
        ['three levels', 'class A { who() { return "A" } }\nclass B extends A { who() { return "B" + super.who() } }\nclass C extends B { who() { return "C" + super.who() } }\nlet r = new C().who()', ['r']],
        ['a class expression', 'const Point = class {\n  constructor(x, y) { this.x = x; this.y = y }\n  sum() { return this.x + this.y }\n}\nlet r = new Point(2, 3).sum()', ['r']],
        ['typeof a class', 'class A {}\nlet t = typeof A', ['t']],
        ['a class called without new is an error', 'class A {}\nA()', []],
        ['a class is not ready before its line', 'const a = new A()\nclass A {}', []],
        ['extends something that is not a class', 'const x = 5\nclass A extends x {}', []],
        ['a method that throws', 'class Account {\n  balance = 0\n  take(n) { if (n > this.balance) throw new Error("not enough money"); this.balance -= n }\n}\nconst acc = new Account()\nlet msg\ntry { acc.take(5) } catch (e) { msg = e.message }', ['msg', 'acc']],
        ['methods calling each other', 'class Calc {\n  total = 0\n  add(n) { this.total += n; return this }\n  double() { return this.add(this.total) }\n}\nconst c = new Calc().add(3).double()', ['c']],
        ['an object made by a class prints its fields', 'class P { constructor() { this.n = 1 } }\nconsole.log(new P())', []],
        ['a class extending Error', 'class MyError extends Error {\n  constructor(message) { super(message); this.name = "MyError" }\n}\nlet a, b, c\ntry { throw new MyError("bad") } catch (e) { a = e.name; b = e.message; c = e instanceof Error }', ['a', 'b', 'c']],
        ['a thrown custom error, uncaught', 'class MyError extends Error {\n  constructor(message) { super(message); this.name = "MyError" }\n}\nthrow new MyError("bad")', []],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('a class expression with a name of its own', () => {
    it.each([
        ['the code of the class can use the name, the code around it cannot', 'const A = class Named { static make() { return new Named() } who() { return Named.name } }\nconsole.log(A.make() instanceof A, new A().who(), typeof Named)'],
        ['the name still means the class when the variable changes', 'let C = class Self { static count = 0; constructor() { Self.count++ } }\nnew C(); new C(); const D = C; C = null\nnew D(); console.log(D.count)'],
        ['a nearer variable with the same name wins', 'const Named = "outer"\nconst A = class Named { m() { return typeof Named } n(Named) { return Named } o() { { let Named = 5; return Named } } }\nconsole.log(new A().m(), new A().n(3), new A().o(), Named)'],
        ['in a callback, a getter and a static field', 'const A = class B { m() { return [1].map(() => B.name) } get g() { return B === A } static s = B.name }\nconsole.log(new A().m(), new A().g, A.s)'],
        ['outside the class the name is not defined', 'const A = class B {}\nB'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('instanceof asks [Symbol.hasInstance]', () => {
    it.each([
        ['a class says what counts as its own', 'class Even { static [Symbol.hasInstance](n) { return n % 2 === 0 } }\nconsole.log(2 instanceof Even, 3 instanceof Even)'],
        ['an object that is no function can answer too', 'const odd = { [Symbol.hasInstance](n) { return n % 2 } }\nconsole.log(1 instanceof odd, 2 instanceof odd, [] instanceof Array)'],
        ['without the method the right side must be a function', 'try { 1 instanceof {} } catch (e) { console.log(e.name, e.message) }\ntry { 1 instanceof 5 } catch (e) { console.log(e.name, e.message) }'],
        ['an error in the method goes on', 'class T { static [Symbol.hasInstance]() { throw new RangeError("no") } }\ntry { 1 instanceof T } catch (e) { console.log(e.name, e.message) }'],
        ['classes without the method work as before', 'class U {}\nclass V extends U {}\nconsole.log(new V() instanceof U, Object.create(U.prototype) instanceof U, new U() instanceof V)'],
    ])('%s', (_, code) => expectSameAsNode(code))
})
