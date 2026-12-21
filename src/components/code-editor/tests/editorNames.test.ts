import { describe, expect, it } from 'vitest'
import ts from 'typescript'
import { BUILTIN_FUNCTIONS, BUILTIN_OBJECTS } from '@/core/builtins'
import { CONSOLE_METHODS, HOST_FUNCTIONS, HOST_NAMES } from '@/components/code-editor/editorNames'

// functions with a small first letter that JavaScript itself has: the editor knows them already
const OWN_FUNCTIONS = ['parseInt', 'parseFloat', 'isNaN', 'isFinite', 'encodeURIComponent', 'decodeURIComponent', 'encodeURI', 'decodeURI']
// they run, but always answer "Cancel" here
const LEFT_OUT = ['prompt', 'confirm']

describe('the names the editor offers', () => {
    it('has every method of the console the simulator has, and no other', () => {
        const engine = BUILTIN_OBJECTS.find(object => object.name === 'console')?.methods ?? []
        expect(CONSOLE_METHODS.map(method => method.name).sort()).toEqual([...engine].sort())
    })

    it('offers only functions the simulator has', () => {
        const engine = BUILTIN_FUNCTIONS.map(fn => fn.name)
        for (const fn of HOST_FUNCTIONS) expect(engine, fn.name).toContain(fn.name)
    })

    it('offers every function of the simulator that is not a part of JavaScript itself', () => {
        const fromOutside = BUILTIN_FUNCTIONS.map(fn => fn.name).filter(name => /^[a-z]/.test(name) && !OWN_FUNCTIONS.includes(name))
        expect([...HOST_FUNCTIONS.map(fn => fn.name), ...LEFT_OUT].sort()).toEqual(fromOutside.sort())
    })

    it('says each name in one plain sentence', () => {
        for (const { name, note } of [...CONSOLE_METHODS, ...HOST_FUNCTIONS]) expect(note, name).toMatch(/^[A-Z].*\.$/)
    })

    it('is written in a form the editor can read', () => {
        const file = ts.createSourceFile('names.d.ts', HOST_NAMES, ts.ScriptTarget.Latest) as ts.SourceFile & { parseDiagnostics: unknown[] }
        expect(file.parseDiagnostics).toEqual([])
        expect(file.statements).toHaveLength(1 + HOST_FUNCTIONS.length)
    })
})
