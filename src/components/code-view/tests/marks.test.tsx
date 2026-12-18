import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import * as ESTree from 'estree'
import { astOf } from '@/utils/ast'
import CodeView from '@/components/code-view/CodeView'
import { dropEchoes, isSamePart, isUnder } from '@/components/code-view/marks'
import { getGroup } from '@/components/code-view/tones'

type Raw = Parameters<typeof dropEchoes>[0][number]

// The parts of the drawn code that have a cheat sheet entry, each with the place of the closest
// such part around it: what the page reads from the DOM, read here from the markup.
const readParts = (code: string): Raw[] => {
    const html = renderToStaticMarkup(<CodeView code={code} node={astOf(code) as unknown as ESTree.Program} />)
    const parts: Raw[] = []
    const open: (number | null)[] = []
    for (const [, closing, attributes] of html.matchAll(/<(\/?)\w+([^>]*)>/g)) {
        if (closing) {
            open.pop()
            continue
        }
        const id = attributes.match(/data-cheat-sheet-id="([^"]+)"/)?.[1]
        const type = attributes.match(/data-node="([^"]+)"/)?.[1]
        if (id && type) {
            parts.push({ id, type, parent: open.filter(place => place !== null).pop() ?? null })
            open.push(parts.length - 1)
        } else {
            open.push(null)
        }
    }
    return parts
}

const countEntries = (code: string) => {
    const parts = readParts(code)
    const counted = dropEchoes(parts)
    const counts: Record<string, number> = {}
    parts.forEach((part, index) => {
        if (counted[index]) counts[part.id] = (counts[part.id] ?? 0) + 1
    })
    return counts
}

describe('parts that count for a cheat sheet entry', () => {
    it('counts each part of the Fibonacci example once', () => {
        const code = 'function fib(n) {\n  if (n <= 1) {\n    return n\n  }\n  return fib(n - 1) + fib(n - 2)\n}\n\nlet result = fib(4)\n'
        expect(countEntries(code)).toEqual({
            'st-dec-func': 1,
            'st-cond-if': 1,
            'st-flow-return': 2,
            'st-dec-assign': 1,
            'exp-op-binary': 4,
            'exp-func': 3,
            'exp-read-var': 7,
            'data-number': 4,
        })
    })

    it('counts a declaration once, whatever stands inside it', () => {
        expect(countEntries('let a = 1, b = 2')).toEqual({ 'st-dec-assign': 1, 'data-number': 2 })
        expect(countEntries('let a')).toEqual({ 'st-dec-var': 1 })
    })

    it('counts an object once and not its properties', () => {
        expect(countEntries('let user = { name: "Ada", pet: { name: "Tom" } }')).toEqual({
            'st-dec-assign': 1,
            'data-object': 2,
            'data-string': 2,
        })
    })

    it('counts a call inside a call, and math inside math', () => {
        const counts = countEntries('add(add(1, 2), 3 * (4 + 5))')
        expect(counts['exp-func']).toBe(2)
        expect(counts['exp-op-binary']).toBe(2)
    })

    it('counts a change of a variable once, and reading a property once', () => {
        const counts = countEntries('count = user.age')
        expect(counts['exp-write-var']).toBe(1)
        expect(counts['exp-read-prop-static']).toBe(1)
        expect(counts['exp-read-var']).toBe(1)
    })

    it('leaves out the names of a function and of its inputs', () => {
        expect(countEntries('let double = function (a) { return a * 2 }')['st-dec-func']).toBeUndefined()
    })
})

describe('helpers', () => {
    it('knows which entries are below another', () => {
        expect(isUnder('exp-op-binary', 'exp-op')).toBe(true)
        expect(isUnder('exp-op', 'exp-op')).toBe(true)
        expect(isUnder('exp-operation', 'exp-op')).toBe(false)
        expect(isUnder('exp', 'exp-op')).toBe(false)
    })

    it('tells parts apart that cover the same code', () => {
        expect(isSamePart({ range: [0, 6], type: 'CallExpression' }, { range: [0, 6], type: 'ExpressionStatement' })).toBe(false)
        expect(isSamePart({ range: [0, 6], type: 'CallExpression' }, { range: [0, 6] })).toBe(true)
        expect(isSamePart({ range: [0, 6] }, null)).toBe(false)
    })

    it('finds the group of an entry', () => {
        expect(getGroup('st-loop-for-of')).toBe('st')
        expect(getGroup('data')).toBe('data')
        expect(getGroup(null)).toBeNull()
        expect(getGroup('other-thing')).toBeNull()
    })
})
