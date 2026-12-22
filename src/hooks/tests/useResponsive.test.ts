import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isPhoneWidth } from '@/hooks/useResponsive'

// The code and the styles each decide where the phone layout ends. The styles' `lg:` starts at
// 1024 px. When the code said phone at 1024 itself, a tablet on its side had no menu button
// (hidden by `lg:hidden`) and no links in its header (not drawn by the code).
describe('where the phone layout ends', () => {
    it('is the desktop layout from 1024 px on, as the lg: styles are', () => {
        expect(isPhoneWidth(320)).toBe(true)
        expect(isPhoneWidth(1023)).toBe(true)
        expect(isPhoneWidth(1023.5)).toBe(true)
        expect(isPhoneWidth(1024)).toBe(false)
        expect(isPhoneWidth(1280)).toBe(false)
    })

    it('is the same line in the styles that name a width', () => {
        // the first view in index.html, and the `short:` styles of a phone on its side
        expect(readFileSync('index.html', 'utf8')).toContain('@media (min-width: 1024px)')
        expect(readFileSync('src/index.css', 'utf8')).toContain('max-width: 1023.98px')
    })
})
