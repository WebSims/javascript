import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isPlayerUsed, isWelcomeSeen, markPlayerUsed, markWelcomeSeen, readSavedFiles, saveFiles } from '@/lib/storage'

const createStorage = () => {
    const items = new Map<string, string>()
    return {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => { items.set(key, value) },
    }
}

describe('storage', () => {
    beforeEach(() => {
        vi.stubGlobal('localStorage', createStorage())
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('has no saved code on a first visit', () => {
        expect(readSavedFiles()).toBeNull()
    })

    it('gives back the code it saved', () => {
        saveFiles({ 'src/main.js': 'let a = 1' })
        expect(readSavedFiles()).toEqual({ 'src/main.js': 'let a = 1' })
    })

    it('keeps an editor the learner emptied empty', () => {
        saveFiles({ 'src/main.js': '' })
        expect(readSavedFiles()).toEqual({ 'src/main.js': '' })
    })

    it.each([
        ['broken text', '{"src/main.js": '],
        ['no files', '{}'],
        ['a list', '["let a = 1"]'],
        ['null', 'null'],
        ['a file that is not text', '{"src/main.js": 5}'],
    ])('reads %s as no saved code', (_name, saved) => {
        localStorage.setItem('simulatorFiles', saved)
        expect(readSavedFiles()).toBeNull()
    })

    it('remembers that the welcome note was seen', () => {
        expect(isWelcomeSeen()).toBe(false)
        markWelcomeSeen()
        expect(isWelcomeSeen()).toBe(true)
    })

    it('remembers that the player was used, apart from the welcome note', () => {
        expect(isPlayerUsed()).toBe(false)
        markPlayerUsed()
        expect(isPlayerUsed()).toBe(true)
        expect(isWelcomeSeen()).toBe(false)
    })

    it('works when the browser refuses its storage', () => {
        vi.stubGlobal('localStorage', {
            getItem: () => { throw new Error('refused') },
            setItem: () => { throw new Error('refused') },
        })
        expect(readSavedFiles()).toBeNull()
        expect(isWelcomeSeen()).toBe(false)
        expect(() => saveFiles({ 'src/main.js': 'let a = 1' })).not.toThrow()
        expect(() => markWelcomeSeen()).not.toThrow()
    })
})
