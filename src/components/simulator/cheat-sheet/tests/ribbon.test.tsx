import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SHEET, flattenEntries, getWords } from '@/components/simulator/cheat-sheet/sheet'
import { getBands, getButtons, getFolds, getMostLevel } from '@/components/simulator/cheat-sheet/ribbon'
import Drawing from '@/components/simulator/cheat-sheet/visuals'

describe('cheat sheet ribbon', () => {
    it.each(SHEET)('puts every kind of $id on one button of its tab', (group) => {
        const leaves = flattenEntries(group.items).filter(entry => entry.items.length === 0).map(entry => entry.id)
        const buttons = getBands(group).flatMap(getButtons).map(entry => entry.id)
        expect(buttons.slice().sort()).toEqual(leaves.slice().sort())
    })

    it('draws every button', () => {
        const buttons = SHEET.flatMap(group => getBands(group).flatMap(getButtons))
        buttons.forEach(entry => {
            const svg = renderToStaticMarkup(<Drawing id={entry.id} />)
            expect(svg, entry.id).toMatch(/<svg[^>]*>.+<\/svg>/)
        })
    })

    it.each(['beginner', 'advanced'] as const)('gives every entry a short name and a sentence for the %s level', (level) => {
        flattenEntries(SHEET).forEach(entry => {
            const words = getWords(entry, level)
            expect(words.label, entry.id).toBeTruthy()
            expect(words.label.length, words.label).toBeLessThanOrEqual(16)
            expect(words.title.length, words.title).toBeLessThanOrEqual(42)
        })
        SHEET.forEach(group => expect(getWords(group, level).about, group.id).toBeTruthy())
    })

    it('keeps the words of JavaScript out of the beginner names of the groups', () => {
        const names = SHEET.map(group => `${getWords(group, 'beginner').label} ${getWords(group, 'beginner').about}`).join(' ')
        expect(names).not.toMatch(/statement|expression|literal/i)
    })

    it('squeezes step by step from the right, until every band is folded', () => {
        const bands = getBands(SHEET[0])
        const last = bands.length - 1
        expect(getFolds(bands, 0).every(fold => fold === 'large')).toBe(true)
        expect(getFolds(bands, 1)[last]).toBe('small')
        expect(getFolds(bands, 1)[0]).toBe('large')
        expect(getFolds(bands, bands.length).every(fold => fold === 'small')).toBe(true)
        expect(getFolds(bands, bands.length + 1)[last]).toBe('folded')
        expect(getFolds(bands, bands.length + 1)[0]).toBe('small')
        expect(getFolds(bands, getMostLevel(bands)).every(fold => fold === 'folded')).toBe(true)
    })
})
