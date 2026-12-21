import { describe, expect, it } from 'vitest'
import { getRunKeys, getRunKeysForAria } from '@/lib/keyboard'

describe('the keys that run the code', () => {
    it('are Ctrl + Enter on Windows and Linux', () => {
        expect(getRunKeys('Win32')).toBe('Ctrl + Enter')
        expect(getRunKeys('Linux x86_64')).toBe('Ctrl + Enter')
        expect(getRunKeysForAria('Win32')).toBe('Control+Enter')
    })

    it('are Command Enter on Apple devices', () => {
        expect(getRunKeys('MacIntel')).toBe('⌘ Enter')
        expect(getRunKeys('iPad')).toBe('⌘ Enter')
        expect(getRunKeysForAria('MacIntel')).toBe('Meta+Enter')
    })
})
