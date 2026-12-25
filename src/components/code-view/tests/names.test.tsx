import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { parseCode } from '@/core'
import { LEVELS, setLevel } from '@/lib/level'
import CodeView from '@/components/code-view/CodeView'
import { readExamples } from '@/components/code-view/tests/examples'

type Named = { type: string, label: string, code: string, around: Named | null }

// Every part of the drawn code with its name and the part right around it, read from the markup.
const readNames = (code: string): Named[] => {
    const html = renderToStaticMarkup(<CodeView code={code} node={parseCode(code)} />)
    const parts: Named[] = []
    const open: (Named | null)[] = []
    for (const [, closing, attributes] of html.matchAll(/<(\/?)\w+([^>]*)>/g)) {
        if (closing) {
            open.pop()
            continue
        }
        const read = (name: string) => attributes.match(new RegExp(`data-${name}="([^"]*)"`))?.[1]
        const type = read('node')
        if (!type) {
            open.push(null)
            continue
        }
        const [start, end] = (read('range') ?? '').split(':').map(Number)
        const part = { type, label: read('label') ?? '', code: code.slice(start, end), around: open.filter(item => item !== null).pop() ?? null }
        parts.push(part)
        open.push(part)
    }
    return parts
}

const namesOf = (code: string) => Object.fromEntries(readNames(code).map(part => [part.code, part.label]))

const SNIPPETS = [
    'let a = 1, b',
    'let { a, b: [c, ...d] } = o',
    'for (const x of list) f(x)',
    'for (let i = 0; i < 3; i++) {}',
    'total += 2\ncount++\nuser.age = 1',
    'class A extends B { static x = 1; #p; get y() { return super.y } constructor() { super() } }',
    'function f({ a, b = 2 } = {}, ...r) {}',
    'user?.greet(`a${b}`)',
    'switch (a) { case 1: break }',
    'try { throw a } catch (e) {} finally {}',
]

describe('names of the parts', () => {
    afterEach(() => setLevel('beginner'))

    it('tells the whole `let` line from the name and value inside it', () => {
        const names = namesOf('let jam = double(fruit)')
        expect(names['let jam = double(fruit)']).toBe('Make a variable and put a value in it')
        expect(names['jam = double(fruit)']).toBe('The name and its first value')

        setLevel('advanced')
        const advanced = namesOf('let jam = double(fruit)')
        expect(advanced['let jam = double(fruit)']).toBe('let declaration')
        expect(advanced['jam = double(fruit)']).toBe('Name and initializer')
    })

    // a call inside a call is the same kind of code, so both have the same name
    it.each(LEVELS)('never gives a part the name of another kind of part right around it (%s)', level => {
        setLevel(level)
        const codes = [...SNIPPETS, ...readExamples().map(example => example.code)]
        for (const code of codes) {
            for (const { type, label, code: own, around } of readNames(code)) {
                expect(label, own).not.toBe('')
                if (around && around.type !== type) expect(label, `${around.type} > ${type}: ${own}`).not.toBe(around.label)
            }
        }
    })
})
