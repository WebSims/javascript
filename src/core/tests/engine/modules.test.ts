import { describe, expect, it } from 'vitest'
import { CannotRunError } from '@/core'
import { engineOutcome, nodeOutcome, runEngine } from '@/core/tests/run'

// Code with `export` is a module. The simulator runs one file, so an export changes nothing
// here: the declaration behind it runs like any other. An import has nothing to import from.

// The code as a script that Node can run here: without the word export, and strict like a module.
const asScript = (code: string) => `"use strict"\n${code.replace(/^export (default )?/gm, '')}`

describe('export in front of a declaration', () => {
    it.each([
        ['const and let', 'export const a = 1\nexport let b = a + 1\nb++\nconsole.log(a, b)'],
        ['var', 'console.log(v)\nexport var v = 1\nconsole.log(v)'],
        ['several variables and patterns', 'export const [p, q] = [1, 2], { r } = { r: 3 }\nconsole.log(p, q, r)'],
        ['a function can be called before its line', 'console.log(add(1, 2))\nexport function add(x, y) { return x + y }'],
        ['a class cannot be used before its line', 'try { new User() } catch (e) { console.log(e.name) }\nexport class User { hi() { return "hi" } }\nconsole.log(new User().hi())'],
        ['an async function and a generator', 'export async function load() { return 1 }\nexport function* count() { yield 1; yield 2 }\nload().then(v => console.log(v))\nconsole.log([...count()])'],
        ['export default with a named function', 'export default function greet() { return "hi" }\nconsole.log(greet())'],
        ['export default with a named class', 'export default class User {}\nconsole.log(typeof User, new User() instanceof User)'],
    ])('%s', (_, code) => expect(engineOutcome(code)).toEqual(nodeOutcome(asScript(code))))

    it.each([
        ['export default with a value', 'let n = 0\nexport default n = 5\nconsole.log(n)', 'let n = 0\nn = 5\nconsole.log(n)'],
        ['export default with a call', 'const log = []\nexport default log.push("made")\nconsole.log(log)', 'const log = []\nlog.push("made")\nconsole.log(log)'],
        ['export default with a function without a name', 'export default function () { return 1 }\nconsole.log("after")', 'console.log("after")'],
        ['export default with a class without a name', 'export default class { }\nconsole.log("after")', 'console.log("after")'],
        ['export default with an arrow function or an object', 'export default (a, b) => a + b\nconsole.log("after")', 'console.log("after")'],
        ['a list of names', 'const a = 1, b = 2\nexport { a, b as c }\nexport { a as default }\nconsole.log(a + b)', 'const a = 1, b = 2\nconsole.log(a + b)'],
    ])('%s', (_, code, script) => expect(engineOutcome(code)).toEqual(nodeOutcome(`"use strict"\n${script}`)))
})

describe('a module is strict', () => {
    it('gives the main program no this', () => {
        expect(engineOutcome('export const self = this\nconsole.log(self, typeof this)').logs).toEqual([['log', undefined, 'undefined']])
    })

    it('gives a function called on its own no this', () => {
        expect(engineOutcome('function who() { return this }\nexport const found = who()\nconsole.log(found)').logs).toEqual([['log', undefined]])
    })

    it('refuses a variable that was never declared', () => {
        expect(engineOutcome('export const a = 1\nmissing = 2').error).toBe('ReferenceError: missing is not defined')
    })

    it('leaves code without import and export as it was', () => {
        expect(engineOutcome('function who() { return this === globalThis }\nconsole.log(who(), this === globalThis)').logs).toEqual([['log', true, true]])
    })
})

const stopOf = (code: string): CannotRunError => {
    try {
        runEngine(code)
    } catch (error) {
        if (error instanceof CannotRunError) return error
        throw error
    }
    throw new Error('The run was not stopped')
}

describe('code the simulator cannot run', () => {
    const NO_IMPORT = 'The simulator runs one file on its own, so it has nothing to import. Take that line out, or write what it needs in this file.'

    it.each([
        ['import a default', 'import x from "y"\nconsole.log(x)', 'y', 1],
        ['import names', 'const a = 1\nimport { useState } from "react"', 'react', 2],
        ['import everything', 'import * as fs from "fs"', 'fs', 1],
        ['import for its effect only', 'import "./setup.js"', './setup.js', 1],
        ['export from another file', 'export * from "./other.js"', './other.js', 1],
        ['export names from another file', '\n\nexport { a } from "./other.js"', './other.js', 3],
        ['import() as a call', 'const load = () => import("./x.js")\nload()', './x.js', 1],
    ])('%s says where the import is and why it cannot run', (_, code, source, line) => {
        const stop = stopOf(code)
        expect(stop.message).toBe(`This code imports from "${source}". ${NO_IMPORT}`)
        expect(stop.line).toBe(line)
    })

    it('names an import() of a worked-out path without the path', () => {
        expect(stopOf('const name = "./x.js"\nimport(name)').message).toBe(`This code imports. ${NO_IMPORT}`)
    })

    it.each([
        ['with', 'const o = { x: 1 }\nwith (o) { console.log(x) }', "This code uses with, which the simulator can't run. JavaScript itself forbids it in strict code.", 2],
        ['JSX', 'const title = "Hi"\n\nconst el = <h1>{title}</h1>', 'This code has JSX: tags like <div> inside the code. JSX is not plain JavaScript, so the simulator cannot run it.', 3],
        ['for await', 'async function f() {\n  for await (const x of []) {}\n}\nf()', "This code uses for await, which the simulator can't run yet.", 2],
        ['import.meta', 'console.log(import.meta.url)', "This code uses import.meta, which the simulator can't run yet.", 1],
    ])('%s stops the run with a plain message and its line', (_, code, message, line) => {
        const stop = stopOf(code)
        expect(stop.message).toBe(message)
        expect(stop.line).toBe(line)
    })
})
