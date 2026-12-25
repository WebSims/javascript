import { describe, expect, it } from 'vitest'
import { canReload, isLoadError } from '@/lib/loadError'

describe('a page whose files did not arrive', () => {
    it('is known by what each browser says', () => {
        expect(isLoadError(new TypeError('Failed to fetch dynamically imported module: https://example.org/assets/SimulatorPage-abc.js'))).toBe(true)
        expect(isLoadError(new TypeError('error loading dynamically imported module: https://example.org/assets/SimulatorPage-abc.js'))).toBe(true)
        expect(isLoadError(new TypeError('Importing a module script failed.'))).toBe(true)
        expect(isLoadError(new Error('Unable to preload CSS for /assets/SimulatorPage-abc.css'))).toBe(true)
    })

    it('is not mixed up with a mistake inside the page', () => {
        expect(isLoadError(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe(false)
        expect(isLoadError(new Error('Maximum update depth exceeded'))).toBe(false)
        expect(isLoadError('a text, not an error')).toBe(false)
        expect(isLoadError(undefined)).toBe(false)
    })
})

describe('a fresh load of the page', () => {
    const now = 1_000_000

    it('happens the first time', () => {
        expect(canReload({ now, reloadedAt: null, isOnline: true })).toBe(true)
    })

    it('does not happen twice in a minute, so the page never loads in circles', () => {
        expect(canReload({ now, reloadedAt: now - 5_000, isOnline: true })).toBe(false)
        expect(canReload({ now, reloadedAt: now - 59_000, isOnline: true })).toBe(false)
        expect(canReload({ now, reloadedAt: now - 61_000, isOnline: true })).toBe(true)
    })

    it('does not happen without a network: it would show the browser\'s own error page', () => {
        expect(canReload({ now, reloadedAt: null, isOnline: false })).toBe(false)
    })
})
