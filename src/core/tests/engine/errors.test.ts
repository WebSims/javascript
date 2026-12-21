import { describe, it } from 'vitest'
import { expectSameAsNode } from '@/core/tests/run'

// Errors: throwing, catching, finally, and the errors JavaScript makes itself.

describe('try, catch and finally', () => {
    it.each([
        ['catch gets the thrown value', 'let got\ntry { throw "oops" } catch (e) { got = e }', ['got']],
        ['catch gets a thrown object', 'let got\ntry { throw { code: 7 } } catch (e) { got = e.code }', ['got']],
        ['catch gets an error JavaScript made', 'let name, message\ntry { missing() } catch (e) { name = e.name; message = e.message }', ['name', 'message']],
        ['catch without a name', 'let r = 0\ntry { throw 1 } catch { r = 2 }', ['r']],
        ['catch with destructuring', 'let m\ntry { throw { message: "m!" } } catch ({ message }) { m = message }', ['m']],
        ['the code after the throw is skipped', 'let r = []\ntry { r = [...r, 1]; throw 0; r = [...r, 2] } catch (e) { r = [...r, 3] }', ['r']],
        ['no error skips catch', 'let r = "try"\ntry { r = r + "!" } catch (e) { r = "catch" }', ['r']],
        ['finally always runs', 'let r = []\ntry { r = [...r, "t"] } finally { r = [...r, "f"] }\ntry { throw 1 } catch (e) { r = [...r, "c"] } finally { r = [...r, "f2"] }', ['r']],
        ['an error thrown in a function is caught outside', 'function f() { throw "deep" }\nfunction g() { return f() + 1 }\nlet r\ntry { g() } catch (e) { r = e }', ['r']],
        ['an error inside an expression', 'const boom = () => { throw 5 }\nlet r\ntry { r = 1 + 2 * boom() } catch (e) { r = e }', ['r']],
        ['the expression after a caught error works', 'const safe = () => { try { throw 1 } catch (e) { return 10 } }\nlet r = 1 + safe() + 2', ['r']],
        ['caught inside a call, the caller goes on', 'function risky() { try { throw "x" } catch (e) { return "saved " + e } }\nlet a = [1, risky(), 3]', ['a']],
        ['throwing again from catch', 'let r\ntry { try { throw "inner" } catch (e) { throw e + "!" } } catch (e) { r = e }', ['r']],
        ['finally runs before an error goes on', 'let r = []\ntry { try { throw 1 } finally { r = [...r, "f"] } } catch (e) { r = [...r, "c" + e] }', ['r']],
        ['return inside try still runs finally', 'let r = []\nfunction f() { try { return "t" } finally { r = [...r, "f"] } }\nlet a = f()', ['a', 'r']],
        ['return inside finally wins', 'function f() { try { return "t" } finally { return "f" } }\nfunction g() { try { throw 1 } finally { return "g" } }\nlet a = f(), b = g()', ['a', 'b']],
        ['break inside try runs finally', 'let r = []\nfor (let i = 0; i < 3; i++) { try { if (i === 1) break; r = [...r, i] } finally { r = [...r, "f" + i] } }', ['r']],
        ['continue inside try runs finally', 'let r = []\nfor (let i = 0; i < 2; i++) { try { continue } finally { r = [...r, i] } }', ['r']],
        ['an error inside finally replaces the first one', 'let r\ntry { try { throw "first" } finally { throw "second" } } catch (e) { r = e }', ['r']],
        ['catch in a loop', 'let r = []\nfor (let i = 0; i < 3; i++) { try { if (i === 1) throw i; r = [...r, i] } catch (e) { r = [...r, "e" + e] } }', ['r']],
        ['the try example', 'function greet(name, family = "Doe") {\n    const first = "Hello, " + name + " " + family\n    return first\n}\nfunction newError() {\n    throw "Error: "\n}\nfunction run(greet) {\n    let output\n    try {\n        newError()\n    } catch (error) {\n        output = greet\n    }\n    return output\n}\nlet r = run(greet(\'Mak\', undefined, 28))', ['r']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('errors that stop the program', () => {
    it.each([
        ['a thrown text', 'throw "stop"'],
        ['a thrown number', 'let a = 1\nthrow a + 1'],
        ['a name that is not declared', 'let a = 1\nlet b = c'],
        ['calling something that is not a function', 'const user = { name: "Ana" }\nuser.name()'],
        ['calling a number', 'let o = 5\no()'],
        ['calling a property of a property', 'const o = { a: {} }\no.a.f()'],
        ['calling the result of a call', '(() => {})()()'],
        ['calling undefined', 'let f\nf(1)'],
        ['an error deep in calls', 'function a() { b() }\nfunction b() { return null.x }\na()'],
        ['an error after a finally', 'try { throw "x" } finally { let y = 1 }'],
        ['in with a text', 'let r = "a" in "abc"'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('an error as an object', () => {
    it.each([
        ['a loop over an error finds nothing', 'const e = new Error("boom")\nconsole.log(Object.keys(e), JSON.stringify(e), e.name, e.message, String(e), e instanceof Error, Object.getOwnPropertyNames(e).includes("message"))\nfor (const k in e) console.log(k)'],
        ['the name comes from the kind of error', 'const e = new TypeError("t", { cause: 5 })\nconsole.log(e.cause, Object.keys(e), e.hasOwnProperty("cause"), e.hasOwnProperty("name"), e.hasOwnProperty("message"), "message" in e, Object.keys(new Error()), new Error().hasOwnProperty("message"), new Error().message === "")'],
        ['a class that extends Error', 'class MyError extends Error { constructor(m) { super(m); this.code = 7 } }\nconst e = new MyError("x")\nconsole.log(Object.keys(e), JSON.stringify(e), e.name, `${e}`, e instanceof MyError, typeof e.stack, e.stack.split("\\n")[0])'],
        ['a class that gives its errors a name', 'class HttpError extends Error { constructor(m) { super(m); this.name = "HttpError" } }\nconst e = new HttpError("404")\nconsole.log(Object.keys(e), String(e), e.stack.split("\\n")[0], { ...e })'],
        ['an error JavaScript makes', 'try { null.x } catch (e) { console.log(Object.keys(e), e.name, e.message, e.constructor === TypeError, typeof e.stack, Object.assign({}, e)) }'],
        ['what the program adds to an error is listed', 'const e = new Error("a")\ne.message = "b"; e.extra = 1\nconsole.log(Object.keys(e), e.message, String(e), Object.entries(e))'],
        ['stack starts with the error, then the functions that ran', 'function inner() { return new Error("deep") }\nfunction outer() { return inner() }\nconst lines = outer().stack.split("\\n")\nconsole.log(lines[0], lines[1].trim().split(" ").slice(0, 2), lines[2].trim().split(" ").slice(0, 2))'],
        ['one error for several', 'const e = new AggregateError([new Error("a")], "many")\nconsole.log(Object.keys(e), e.errors.length, e.message, e.name, new RangeError("r").toString())'],
    ])('%s', (_, code) => expectSameAsNode(code))
})
