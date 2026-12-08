import fs from 'node:fs'
import path from 'node:path'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import * as ESTree from 'estree'
import { astOf } from '@/utils/ast'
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

const FIBONACCI = `function fib(n) {
  if (n <= 1) {
    return n
  }
  return fib(n - 1) + fib(n - 2)
}

let result = fib(4)
`

describe('code view', () => {
    it.each(readExamples())('draws $name exactly as written', ({ code }) => {
        const ast = astOf(code) as unknown as ESTree.Program
        expect(textOf(<CodeView code={code} node={ast} />)).toBe(code)
    })

    it('draws any part on its own, lined up to the left', () => {
        const ast = astOf(FIBONACCI) as unknown as ESTree.Program
        const nodes = collectNodes(ast as unknown as RangedNode)
        const ifStatement = nodes.find(node => node.type === 'IfStatement') as RangedNode
        expect(textOf(<CodeView code={FIBONACCI} node={ifStatement} />)).toBe('if (n <= 1) {\n  return n\n}')
        const body = nodes.find(node => node.type === 'BlockStatement') as RangedNode
        expect(textOf(<CodeView code={FIBONACCI} node={body} />)).toBe('{\n  if (n <= 1) {\n    return n\n  }\n  return fib(n - 1) + fib(n - 2)\n}')
        const call = nodes.find(node => node.type === 'CallExpression') as RangedNode
        expect(textOf(<CodeView code={FIBONACCI} node={call} />)).toBe('fib(n - 1)')
    })

    it('names each part and links it to the cheat sheet', () => {
        const ast = astOf(FIBONACCI) as unknown as ESTree.Program
        const html = renderToStaticMarkup(<CodeView code={FIBONACCI} node={ast} />)
        expect(html).toContain('data-label="Comparison"')
        expect(html).toContain('data-cheat-sheet-id="st-flow-return"')
        expect(html).not.toContain('UNKNOWN')
    })

    it('shows the values of a step in place of their code', () => {
        const steps = runEngine(FIBONACCI)
        const views = buildStepViews(steps, FIBONACCI)
        const ast = astOf(FIBONACCI) as unknown as ESTree.Program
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
