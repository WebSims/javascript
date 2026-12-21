import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseCode } from '@/core'
import { getKind } from '@/components/code-view/kinds'
import { collectNodes, RangedNode } from '@/components/code-view/source'
import { SHEET, flattenEntries } from '@/components/simulator/cheat-sheet/sheet'

const EXAMPLES = path.resolve(__dirname, '../../../../examples')

const entries = flattenEntries(SHEET)
const leaves = entries.filter(entry => entry.items.length === 0)

const parse = (code: string) => {
    try {
        return collectNodes(parseCode(code) as unknown as RangedNode)
    } catch {
        return []
    }
}

// The entries the parts of a piece of code point at. The code is read as a statement and as a
// value: `{ }` alone is a block, not an object. `return` and `break` only stand inside a
// function and a loop.
const entriesOf = (code: string) =>
    [`function wrap() { for (;;) {\n${code}\n} }`, `value = (${code})`]
        .flatMap(parse)
        .map(node => getKind(node).cheatSheetId)

describe('cheat sheet', () => {
    it('has the three groups, each with entries', () => {
        expect(SHEET.map(group => group.id)).toEqual(['st', 'exp', 'data'])
        SHEET.forEach(group => expect(group.items.length).toBeGreaterThan(0))
    })

    it('names every entry once', () => {
        const ids = entries.map(entry => entry.id)
        expect(new Set(ids).size).toBe(ids.length)
    })

    it.each(leaves)('shows $id with an example of it', ({ id, example }) => {
        expect(example).toBeTruthy()
        expect(entriesOf(example as string)).toContain(id)
    })

    it('has an entry for every part of the example programs', () => {
        const ids = new Set(entries.map(entry => entry.id))
        for (const folder of fs.readdirSync(EXAMPLES)) {
            for (const file of fs.readdirSync(path.join(EXAMPLES, folder))) {
                const code = fs.readFileSync(path.join(EXAMPLES, folder, file), 'utf8')
                for (const node of collectNodes(parseCode(code) as unknown as RangedNode)) {
                    const id = getKind(node).cheatSheetId
                    if (id) expect(ids).toContain(id)
                }
            }
        }
    })
})

describe('cheat sheet wording', () => {
    it('says what each group is', () => {
        SHEET.forEach(group => expect(group.about).toBeTruthy())
    })

    it('keeps every title short enough for one or two lines of a narrow column', () => {
        entries.forEach(entry => expect(entry.title.length, entry.title).toBeLessThanOrEqual(42))
    })

    it('uses the same words as the name of a part for values', () => {
        const titleOf = (id: string) => entries.find(entry => entry.id === id)?.title
        const labelOf = (code: string, id: string) => parse(`value = (${code})`).map(node => getKind(node)).find(kind => kind.cheatSheetId === id)?.label
        expect(titleOf('data-string')).toContain(labelOf('"hi"', 'data-string'))
        expect(titleOf('data-boolean')).toContain(labelOf('true', 'data-boolean'))
        expect(titleOf('data-null')).toBe(labelOf('null', 'data-null'))
        expect(titleOf('data-undefined')).toBe(labelOf('undefined', 'data-undefined'))
        expect(titleOf('data-array')).toBe(labelOf('[1]', 'data-array'))
        expect(titleOf('exp-func')).toBe(labelOf('f()', 'exp-func'))
        expect(titleOf('exp-op-ternary')).toBe(labelOf('a ? 1 : 2', 'exp-op-ternary'))
    })
})
