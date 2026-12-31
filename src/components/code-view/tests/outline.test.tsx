import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { parseCode } from '@/core'
import CodeView from '@/components/code-view/CodeView'
import { findOperands, findPlace, readOutline, toShownPart } from '@/components/code-view/outline'
import { readExamples } from '@/components/code-view/tests/examples'

const unescape = (text: string) => text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, '\'').replace(/&amp;/g, '&')

// Every part the components draw, in the order they are written.
const readDrawn = (code: string) => {
    const html = renderToStaticMarkup(<CodeView code={code} node={parseCode(code)} />)
    return [...html.matchAll(/<span data-node="([^"]*)" data-range="([^"]*)" data-label="([^"]*)"(?: data-cheat-sheet-id="([^"]*)")? data-look="([^"]*)" class="([^"]*)"/g)]
        .map(([, type, range, label, id, look, names]) => ({ type, range, label: unescape(label), id: id ?? null, look, isContents: names.split(' ').includes('contents') }))
}

const readParts = (code: string) => readOutline(parseCode(code), code).parts
    .map(({ type, range, label, id, look, isContents }) => ({ type, range: range.join(':'), label: label.beginner, id, look, isContents }))

const MORE = [
    'switch (a) {\n  // first\n  case 1:\n    b()\n    break\n  default:\n    c()\n}',
    'class A extends B {\n  #n = 1\n  static x = 2\n  static { go() }\n  get n() { return this.#n }\n  async *run(a = 1, ...rest) { yield* a }\n}',
    'const { a, b: [c = 1], ...d } = { a, ["x"]: 2, f() {}, ...e }',
    'try { a() } catch { b() } finally { c() }',
    'for (let i = 0, n = 3; i < n; i++) ;\nfor (const k in o) x: while (1) { continue x }\ndo { a?.b?.[0]?.() } while (!a)',
    'x = `${a}, ${b}!`, y = /a+/g, z = async (a) => await a\n{ let q = undefined }',
]

describe('the outline of a program', () => {
    it.each([...readExamples(), ...MORE.map(code => ({ name: code.slice(0, 20), code }))])('has the parts that the components draw for $name', ({ code }) => {
        expect(readParts(code)).toEqual(readDrawn(code))
    })

    it.each(readExamples())('gives every letter of $name to one part', ({ code }) => {
        const seen = new Array(code.length).fill(0)
        for (const { range } of readOutline(parseCode(code), code).signs) for (let at = range[0]; at < range[1]; at++) seen[at]++
        expect([...code].every((letter, at) => seen[at] === 1 || (seen[at] === 0 && /\s/.test(letter)))).toBe(true)
    })

    const pointAt = (code: string, type: string) => {
        const outline = readOutline(parseCode(code), code)
        const index = outline.parts.findIndex(part => part.type === type)
        const textOf = (range: [number, number]) => code.slice(...range).replace(/\s+/g, '')
        return {
            sharp: outline.signs.filter(sign => sign.owner === index).map(sign => textOf(sign.range)).join(''),
            operands: findOperands(outline, index).map(operand => textOf(typeof operand === 'number' ? outline.parts[operand].range : operand)),
        }
    }

    it.each([
        ['a + b', 'BinaryExpression', '+', ['a', 'b']],
        ['list[0]', 'MemberExpression', '[]', ['list', '0']],
        ['(a + b) * 2', 'BinaryExpression', '*', ['a+b', '2']],
        ['fib(n - 1, 2)', 'CallExpression', '(,)', ['fib', 'n-1', '2']],
        ['x = `hi ${name}`', 'TemplateLiteral', '`${}`', ['hi', 'name']],
        ['if (a) { b() } else { c() }', 'IfStatement', 'if(){}else{}', ['a', 'b()', 'c()']],
        ['switch (a) { case 1: b() }', 'SwitchStatement', 'switch(){}', ['a', 'case1:b()']],
        ['switch (a) { case 1: b() }', 'SwitchCase', 'case:', ['1', 'b()']],
        ['class A { go() {} }', 'ClassDeclaration', 'class{}', ['A', 'go(){}']],
        ['let a = "x + y"', 'Literal', '"x+y"', []],
    ])('tells the signs of %s from what they work on', (code, type, sharp, operands) => {
        expect(pointAt(code, type)).toEqual({ sharp, operands })
    })

    it('finds the part the caret stands in', () => {
        const code = 'if (a) {\n  b(1)\n}\n'
        const outline = readOutline(parseCode(code), code)
        const typeAt = (from: number, to = from) => {
            const index = toShownPart(outline, findPlace(outline, [from, to]))
            return index === null ? null : outline.parts[index].type
        }
        expect(typeAt(4)).toBe('Identifier')
        expect(typeAt(13)).toBe('Literal')
        expect(typeAt(9)).toBe('IfStatement')
        expect(typeAt(code.length)).toBeNull()
    })
})
