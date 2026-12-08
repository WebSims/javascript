import { describe, expect, it } from 'vitest'
import { RangedNode, collapseSpaces, splitByMark, toBodyRows, tokenizeGap } from '@/components/code-view/source'

describe('source helpers', () => {
    it('colors keywords and comments between parts, and nothing else', () => {
        expect(tokenizeGap(') { // done\n  return ')).toEqual([
            { text: ') { ', kind: 'plain' },
            { text: '// done', kind: 'comment' },
            { text: '\n  ', kind: 'plain' },
            { text: 'return', kind: 'keyword' },
            { text: ' ', kind: 'plain' },
        ])
    })

    it('shrinks spaces and line breaks to one space', () => {
        expect(collapseSpaces(') {\n    ')).toBe(') { ')
    })

    it('cuts a range where a mark starts and ends', () => {
        expect(splitByMark([0, 10], [3, 6])).toEqual([
            { range: [0, 3], isMarked: false },
            { range: [3, 6], isMarked: true },
            { range: [6, 10], isMarked: false },
        ])
        expect(splitByMark([0, 10], [12, 14])).toEqual([{ range: [0, 10], isMarked: false }])
        expect(splitByMark([4, 8], [0, 20])).toEqual([{ range: [4, 8], isMarked: true }])
    })

    it('gives each statement a row and keeps comments and empty lines', () => {
        const code = 'a() // one\n\n\n// two\nb()\n'
        const a = { type: 'ExpressionStatement', range: [0, 3] } as unknown as RangedNode
        const b = { type: 'ExpressionStatement', range: [20, 23] } as unknown as RangedNode
        expect(toBodyRows(code, [0, code.length], [a, b])).toEqual([
            { kind: 'statement', node: a, trailing: '// one' },
            { kind: 'blank' },
            { kind: 'comment', text: '// two' },
            { kind: 'statement', node: b, trailing: '' },
        ])
    })

    it('starts and ends a block without empty rows', () => {
        const code = '{\n  a()\n}'
        const a = { type: 'ExpressionStatement', range: [4, 7] } as unknown as RangedNode
        expect(toBodyRows(code, [1, code.length - 1], [a])).toEqual([{ kind: 'statement', node: a, trailing: '' }])
    })
})
