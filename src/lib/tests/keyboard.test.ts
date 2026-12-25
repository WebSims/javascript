import { describe, expect, it } from 'vitest'
import { getRunKeysForAria } from '@/lib/keyboard'

describe('the keys that run the code', () => {
    it('are Ctrl + Enter on Windows and Linux', () => {
        expect(getRunKeysForAria('Win32')).toBe('Control+Enter')
    })

    it('are Command Enter on Apple devices', () => {
        expect(getRunKeysForAria('MacIntel')).toBe('Meta+Enter')
    })
})
