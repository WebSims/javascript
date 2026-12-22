import { describe, expect, it } from 'vitest'
import { EditorState } from '@codemirror/state'
import { CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { javascript } from '@codemirror/lang-javascript'
import { BUILTIN_FUNCTIONS, BUILTIN_OBJECTS } from '@/core/builtins'
import { CONSOLE_NOTES, GLOBAL_NAMES, HOST_NOTES, LEFT_OUT, NAME_SOURCES, getMembers } from '@/components/code-editor/editorNames'

// The names the list offers when the caret stands at the end of `code`.
const offer = (code: string, isAsked = false): string[] => {
    const state = EditorState.create({ doc: code, extensions: [javascript()] })
    const context = new CompletionContext(state, code.length, isAsked)
    const result = NAME_SOURCES.map(source => source(context)).find((found): found is CompletionResult => found !== null)
    if (!result) return []
    const typed = code.slice(result.from)
    return result.options.map(option => option.label).filter(label => label.toLowerCase().startsWith(typed.toLowerCase()))
}

describe('the names that stand on their own', () => {
    it('are the ones the simulator has', () => {
        expect(offer('con')).toEqual(expect.arrayContaining(['console', 'const', 'continue']))
        expect(offer('Mat')).toContain('Math')
        expect(offer('setT')).toEqual(['setTimeout'])
        expect(offer('ale')).toEqual(['alert'])
        expect(offer('pars')).toEqual(['parseInt', 'parseFloat'])
    })

    it('leave out the names of a web page, which would end in "is not defined"', () => {
        for (const typed of ['doc', 'win', 'loc', 'fet', 'nav']) expect(offer(typed), typed).toEqual([])
    })

    it('leave out prompt and confirm: here they always answer "Cancel"', () => {
        expect(offer('con')).not.toContain('confirm')
        expect(offer('pro')).not.toContain('prompt')
        for (const name of LEFT_OUT) expect(BUILTIN_FUNCTIONS.map(fn => fn.name), name).toContain(name)
    })

    it('put console first', () => {
        const console = GLOBAL_NAMES.find(name => name.label === 'console')
        expect(console?.boost).toBeGreaterThan(0)
    })

    it('are not offered inside text, inside a comment, or for a name that is being made', () => {
        expect(offer('let word = "con')).toEqual([])
        expect(offer('// con')).toEqual([])
        expect(offer('let con')).toEqual([])
    })
})

describe('the names after a dot', () => {
    it('are the methods of the console the simulator has, each with a plain note', () => {
        const engine = BUILTIN_OBJECTS.find(object => object.name === 'console')?.methods ?? []
        expect(offer('console.').sort()).toEqual([...engine].sort())
        expect(Object.keys(CONSOLE_NOTES).sort()).toEqual([...engine].sort())
        expect(getMembers('console').find(member => member.label === 'log')?.info).toBe('Prints the values.')
    })

    it('narrow down while typing', () => {
        expect(offer('console.lo')).toEqual(['log'])
        expect(offer('Math.ro')).toEqual(['round'])
    })

    it('cover Math, with its values, and the functions that hold other functions', () => {
        expect(offer('Math.')).toEqual(expect.arrayContaining(['floor', 'random', 'PI']))
        expect(offer('JSON.')).toEqual(['stringify', 'parse'])
        expect(offer('Object.')).toEqual(expect.arrayContaining(['keys', 'entries']))
        expect(offer('Number.')).toEqual(expect.arrayContaining(['isInteger', 'MAX_SAFE_INTEGER']))
    })

    it('follow what the code gave a variable', () => {
        expect(offer('let list = [1, 2]\nlist.')).toEqual(expect.arrayContaining(['push', 'map', 'filter', 'length']))
        expect(offer('const word = "hi"\nword.')).toEqual(expect.arrayContaining(['toUpperCase', 'length']))
        expect(offer('let seen = new Set()\nseen.')).toEqual(expect.arrayContaining(['add', 'has', 'size']))
        expect(offer('let user = { name: "Ada", age: 36 }\nuser.')).toEqual(['name', 'age'])
    })

    it('work on a value written out', () => {
        expect(offer('"hi".')).toContain('toUpperCase')
        expect(offer('[1, 2].')).toContain('push')
    })

    it('offer nothing when the code does not say what the value is', () => {
        expect(offer('function show(list) {\n  list.')).toEqual([])
        expect(offer('document.')).toEqual([])
    })

    it('never offer a name the keyboard cannot write as it is', () => {
        for (const holder of ['Array.prototype', 'String.prototype', 'Map.prototype', 'Math']) {
            for (const member of getMembers(holder)) expect(member.label, holder).toMatch(/^[A-Za-z_$][\w$]*$/)
        }
    })
})

describe('the notes', () => {
    it('are for names the simulator has, one plain sentence each', () => {
        const engine = [...BUILTIN_OBJECTS, ...BUILTIN_FUNCTIONS].map(entry => entry.name)
        for (const [name, note] of Object.entries(HOST_NOTES)) {
            expect(engine, name).toContain(name)
            expect(note, name).toMatch(/^[A-Z].*\.$/)
        }
        for (const [name, note] of Object.entries(CONSOLE_NOTES)) expect(note, name).toMatch(/^[A-Z].*\.$/)
    })
})
