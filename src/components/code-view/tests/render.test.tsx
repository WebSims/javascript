import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { parseCode } from '@/core'
import CodeView from '@/components/code-view/CodeView'
import { collectNodes, RangedNode } from '@/components/code-view/source'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import { getStepCut, toCodeState } from '@/components/code-view/state'

const EXAMPLES = path.resolve(__dirname, '../../../examples')

const readExamples = () => fs.readdirSync(EXAMPLES).flatMap(folder =>
    fs.readdirSync(path.join(EXAMPLES, folder)).map(file => ({ name: `${folder}/${file}`, code: fs.readFileSync(path.join(EXAMPLES, folder, file), 'utf8') })))

const decode = (html: string) => html
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')

const textOf = (element: React.ReactElement) => decode(renderToStaticMarkup(element))

// The parts lay the code out themselves, so only the spaces may differ from the source.
const withoutSpaces = (text: string) => text.replace(/\s+/g, '')

const FIBONACCI = `function fib(n) {
  if (n <= 1) {
    return n
  }
  return fib(n - 1) + fib(n - 2)
}

let result = fib(4)
`

describe('code view', () => {
    it.each(readExamples())('draws every character of $name, in order', ({ code }) => {
        const ast = parseCode(code)
        expect(withoutSpaces(textOf(<CodeView code={code} node={ast} />))).toBe(withoutSpaces(code))
    })

    it('draws any part on its own', () => {
        const ast = parseCode(FIBONACCI)
        const nodes = collectNodes(ast as unknown as RangedNode)
        const ifStatement = nodes.find(node => node.type === 'IfStatement') as RangedNode
        expect(textOf(<CodeView code={FIBONACCI} node={ifStatement} />)).toBe('if (n <= 1) {return n}')
        const call = nodes.find(node => node.type === 'CallExpression') as RangedNode
        expect(textOf(<CodeView code={FIBONACCI} node={call} />)).toBe('fib(n - 1)')
    })

    it('puts each statement on its own row and keeps comments', () => {
        const code = 'let a = 1 // first\n\n// then\na = a + 1\n'
        const html = renderToStaticMarkup(<CodeView code={code} node={parseCode(code)} />)
        expect(html.match(/data-node="(VariableDeclaration|ExpressionStatement)"/g)).toHaveLength(2)
        expect(decode(html)).toContain('// first')
        expect(decode(html)).toContain('// then')
    })

    it('gives a { } block that is a row itself one box, so its pieces stay together', () => {
        const code = '{\n  let a = 1\n}\nlet b = 2\n'
        const html = renderToStaticMarkup(<CodeView code={code} node={parseCode(code)} />)
        expect(html).toContain('<span><span data-node="BlockStatement"')
        expect(html.match(/<span><span data-node=/g)).toHaveLength(1)
    })

    it.each(readExamples())('tells the look of every part of $name, for the room its ring keeps', ({ code }) => {
        const html = renderToStaticMarkup(<CodeView code={code} node={parseCode(code)} />)
        const parts = html.match(/<span data-node="[^>]*>/g) ?? []
        expect(parts.length).toBeGreaterThan(0)
        for (const part of parts) expect(part).toMatch(/data-look="(statement|expression|call|leaf|none)"/)
    })

    it('names each part and links it to the cheat sheet', () => {
        const ast = parseCode(FIBONACCI)
        const html = renderToStaticMarkup(<CodeView code={FIBONACCI} node={ast} />)
        expect(html).toContain('data-label="Comparison"')
        expect(html).toContain('data-cheat-sheet-id="st-flow-return"')
        expect(html).not.toContain('UNKNOWN')
    })

    it('shows the values of a step in place of their code', () => {
        const steps = runEngine(FIBONACCI)
        const views = buildStepViews(steps, FIBONACCI)
        const ast = parseCode(FIBONACCI)
        const statement = collectNodes(ast as unknown as RangedNode).find(node => node.type === 'ReturnStatement' && FIBONACCI.slice(...node.range).includes('+')) as RangedNode
        const rows = getStepCut(steps, views, statement.range)
        const lines = rows.map(row => textOf(<CodeView code={FIBONACCI} node={statement} state={row.state} />))
        expect(lines[0]).toBe('return fib(n - 1) + fib(n - 2)')
        expect(lines).toContain('return fib(4 - 1) + fib(n - 2)')
        expect(lines).toContain('return fib(3) + fib(n - 2)')
        expect(lines).toContain('return 2 + fib(n - 2)')
        expect(lines).toContain('return 2 + 1')
        expect(lines[lines.length - 1]).toBe('return 3')
        expect(rows[0].from).toBeLessThan(rows[rows.length - 1].to)
        // the layer is still the same call at the end
        expect(toCodeState(views[rows[0].from].layers[1]).values).toEqual({})
    })
})
