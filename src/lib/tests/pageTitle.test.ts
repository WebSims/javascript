import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { HOME_TITLE, SITE_TITLE, getPageTitle } from '@/lib/pageTitle'

describe('getPageTitle', () => {
    it('names the page first and the site last', () => {
        expect(getPageTitle(['For Loop', 'Example'])).toBe('For Loop · Example · WebSims JS')
        expect(getPageTitle(['Playground'])).toBe('Playground · WebSims JS')
    })

    it('leaves out parts that are empty', () => {
        expect(getPageTitle(['Playground', false, null, undefined, '', ' '])).toBe('Playground · WebSims JS')
    })

    it('is the title of the site when the page has no name', () => {
        expect(getPageTitle([])).toBe(HOME_TITLE)
        expect(HOME_TITLE.startsWith(SITE_TITLE)).toBe(true)
    })

    it('starts from the title that index.html carries', () => {
        const html = fs.readFileSync(path.resolve(__dirname, '../../../index.html'), 'utf8')
        expect(html).toContain(`<title>${HOME_TITLE}</title>`)
    })
})
