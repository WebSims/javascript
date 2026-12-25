import { describe, expect, it } from 'vitest'
import { PRINTER, countFedRows, countShownRows, getPaperHeight, getPaperRows, getPrinterRoom } from '@/components/stage/printer'

const TABLE = Array.from({ length: 6 }, (_, row) => `row ${row}`).join('\n')

describe('the printer', () => {
    it('shows the last lines, and no more than there are', () => {
        expect(countShownRows(['a'], false)).toBe(1)
        expect(countShownRows(['a', 'b', 'c', 'd', 'e'], false)).toBe(PRINTER.rows.least)
    })

    it('shows a whole table that was printed last, up to a limit', () => {
        expect(countShownRows(['a', TABLE], false)).toBe(6)
        expect(countShownRows([TABLE, 'a'], false)).toBe(PRINTER.rows.least)
        expect(countShownRows([`${TABLE}\n${TABLE}`], false)).toBe(PRINTER.rows.most)
    })

    it('shows one line on a narrow screen', () => {
        expect(countShownRows(['a', TABLE], true)).toBe(1)
    })

    it('feeds the paper by the lines of the step', () => {
        expect(countFedRows(['a', TABLE], ['a'])).toBe(6)
        expect(countFedRows(['a'], ['a'])).toBe(0)
    })

    it('marks every line of the newest text, and counts what is gone from the paper', () => {
        const { rows, earlier } = getPaperRows([...Array.from({ length: 34 }, (_, index) => `${index}`), 'x\ny'])
        expect(earlier).toBe(5)
        expect(rows).toHaveLength(31)
        expect(rows.filter(row => row.isNewest).map(row => row.text)).toEqual(['x', 'y'])
        expect(new Set(rows.map(row => row.key)).size).toBe(31)
    })

    it('takes room from the camera only once something is printed', () => {
        expect(getPrinterRoom([], 24)).toBe(24)
        expect(getPrinterRoom(['a'], 24)).toBeGreaterThan(PRINTER.body + getPaperHeight(1))
    })
})
