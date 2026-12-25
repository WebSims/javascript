import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseCode } from '@/core'
import { getKind } from '@/components/code-view/kinds'
import { isUnder } from '@/components/code-view/marks'
import { collectNodes, RangedNode } from '@/components/code-view/source'
import { LEVELS } from '@/lib/level'
import { SHEET, getKinds, readPattern, splitBands } from '@/components/simulator/cheat-sheet/sheet'

const EXAMPLES = path.resolve(__dirname, '../../../../examples')

const bands = SHEET.flatMap(group => group.bands)
const entries = bands.flatMap(band => band.entries)
const kinds = SHEET.flatMap(getKinds)

const parse = (code: string) => {
    try {
        return collectNodes(parseCode(code) as unknown as RangedNode)
    } catch {
        return []
    }
}

const idsOf = (code: string) => parse(code).map(node => getKind(node).cheatSheetId)

// The entries the parts of a piece of code point at. The code is read as a statement and as a
// value: `{ }` alone is a block, not an object. `return` and `break` only stand inside a
// function and a loop.
const entriesOf = (code: string) => [`function wrap() { for (;;) {\n${code}\n} }`, `value = (${code})`].flatMap(idsOf)

describe('cheat sheet', () => {
    it('has the three groups of the printed sheet, in its order', () => {
        expect(SHEET.map(group => group.id)).toEqual(['data', 'exp', 'st'])
    })

    it('names every entry and band once', () => {
        const ids = [...bands, ...entries].map(entry => entry.id)
        expect(new Set(ids).size).toBe(ids.length)
    })

    it.each(kinds.map(entry => [entry.id, entry] as const))('shows %s with an example of it', (_, { partId, example }) => {
        expect(example).toBeTruthy()
        expect(entriesOf(example as string).some(id => id && isUnder(id, partId))).toBe(true)
    })

    it('has an entry or a band for every part of the example programs', () => {
        const ids = new Set([...bands, ...entries].map(entry => entry.id))
        for (const folder of fs.readdirSync(EXAMPLES)) {
            for (const file of fs.readdirSync(path.join(EXAMPLES, folder))) {
                const code = fs.readFileSync(path.join(EXAMPLES, folder, file), 'utf8')
                for (const id of idsOf(code)) if (id) expect(ids).toContain(id)
            }
        }
    })

    it.each([
        ['"Hi " + name', 'exp-num-join'],
        ['a + 1 + "px"', 'exp-num-join'],
        ['a + b', 'exp-num-math'],
        ['a ?? b', 'exp-logic-andor'],
        ['delete user.age', 'st-exp-write'],
        ['user?.greet()', 'st-exp-call'],
        ['(() => 1)()', 'exp-call-iife'],
        ['this', 'exp-read-var'],
    ])('reads %s as %s', (code, id) => {
        expect(idsOf(code)).toContain(id)
    })
})

describe('cheat sheet wording', () => {
    it.each(LEVELS)('has short names, one sentence and a short shape for every entry: %s', (level) => {
        entries.forEach(entry => {
            expect(entry.label[level].length, entry.id).toBeGreaterThan(0)
            expect(entry.label[level].length, entry.id).toBeLessThanOrEqual(22)
            expect(entry.about[level], entry.id).toMatch(/\S/)
            const shape = readPattern(entry.pattern, level).map(piece => piece.text).join('')
            expect(shape, entry.id).not.toMatch(/undefined«|«|»/)
            expect(shape.length, shape).toBeLessThanOrEqual(30)
        })
    })

    it('has a word for every blank at both levels', () => {
        LEVELS.forEach(level => entries.forEach(entry =>
            readPattern(entry.pattern, level).forEach(piece => expect(piece.text, entry.id).toBeTruthy())))
    })

    it('keeps the words of JavaScript out of the names a beginner reads', () => {
        const names = [...SHEET, ...bands].map(item => item.title.beginner).concat(entries.map(entry => entry.label.beginner))
        expect(names.join(' ')).not.toMatch(/statement|expression|literal|operator|declar|coer|ternary/i)
    })
})

describe('columns of the map', () => {
    const heightOf = (column: typeof bands) => column.reduce((sum, band) => sum + 1 + band.entries.length, 0)

    it.each(SHEET.map(group => [group.id, group] as const))('keeps every band of %s in its order', (_, group) => {
        for (const count of [1, 2, 3]) {
            const columns = splitBands(group.bands, count)
            expect(columns).toHaveLength(count)
            expect(columns.flat()).toEqual(group.bands)
        }
    })

    it('makes the tallest column as short as it can be', () => {
        const [data, exp, st] = SHEET
        expect(splitBands(data.bands, 2).map(heightOf)).toEqual([10, 10])
        expect(splitBands(exp.bands, 3).map(heightOf)).toEqual([11, 12, 12])
        expect(Math.max(...splitBands(st.bands, 2).map(heightOf))).toBe(15)
    })
})
