import { describe, expect, it } from 'vitest'
import { dedent, getLeftColumn, getScreenColumn, indentOf, splitByMark, tokenizeGap } from '@/components/code-view/source'

const CODE = `function fib(n) {
  if (n <= 1) {
    return n
  }
}`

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

    it('moves later lines left without touching the first one', () => {
        expect(dedent('{\n    return n\n  }', 2)).toBe('{\n  return n\n}')
        expect(dedent('a\n b', 4)).toBe('a\nb')
        expect(dedent('a\n  b', 0)).toBe('a\n  b')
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

    it('knows where a part shows on screen when it stands on its own', () => {
        const block = CODE.indexOf('{')
        const ifStart = CODE.indexOf('if')
        expect(indentOf(CODE, block)).toBe(0)
        expect(indentOf(CODE, ifStart)).toBe(2)
        // the body of fib, cut out on its own: { starts at the left edge, if two characters in
        expect(getScreenColumn(CODE, block, block, 0)).toBe(0)
        expect(getScreenColumn(CODE, ifStart, block, 0)).toBe(2)
        expect(getLeftColumn(CODE, [block, CODE.length], block, 0)).toBe(0)
        // the if, cut out on its own
        expect(getScreenColumn(CODE, ifStart, ifStart, 2)).toBe(0)
        expect(getLeftColumn(CODE, [ifStart, CODE.lastIndexOf('}', CODE.length - 2) + 1], ifStart, 2)).toBe(0)
    })
})
