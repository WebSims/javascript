import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hasEarlierFiles, isPlayerUsed, isWelcomeSeen, keepEarlierFiles, markPlayerUsed, markTryChange, markWelcomeSeen, readSavedFiles, readTryChange, restoreEarlierFiles, saveFiles, subscribeEarlier } from '@/lib/storage'

const createStorage = () => {
    const items = new Map<string, string>()
    return {
        getItem: (key: string) => items.get(key) ?? null,
        setItem: (key: string, value: string) => { items.set(key, value) },
        removeItem: (key: string) => { items.delete(key) },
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

    it('remembers where the "Your turn" note stands', () => {
        expect(readTryChange()).toBe(null)
        markTryChange('ready')
        expect(readTryChange()).toBe('ready')
        markTryChange('done')
        expect(readTryChange()).toBe('done')
        // anything else that is kept there reads as nothing
        localStorage.setItem('tryChange', 'later')
        expect(readTryChange()).toBe(null)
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
        expect(() => keepEarlierFiles({ 'src/main.js': 'let a = 1' })).not.toThrow()
        expect(restoreEarlierFiles()).toBeNull()
        expect(hasEarlierFiles()).toBe(false)
    })
})

describe('the earlier code', () => {
    const OWN = { 'src/main.js': 'let mine = 1' }
    const EXAMPLE = { 'src/main.js': 'let example = 2' }

    beforeEach(() => {
        vi.stubGlobal('localStorage', createStorage())
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('is the own code that other code took the place of', () => {
        saveFiles(OWN)
        expect(hasEarlierFiles()).toBe(false)
        keepEarlierFiles(EXAMPLE)
        saveFiles(EXAMPLE)
        expect(hasEarlierFiles()).toBe(true)
        expect(readSavedFiles()).toEqual(EXAMPLE)
    })

    it('comes back as the own code, and the code it replaces is set aside in turn', () => {
        saveFiles(OWN)
        keepEarlierFiles(EXAMPLE)
        saveFiles(EXAMPLE)
        expect(restoreEarlierFiles()).toEqual(OWN)
        expect(readSavedFiles()).toEqual(OWN)
        expect(restoreEarlierFiles()).toEqual(EXAMPLE)
        expect(readSavedFiles()).toEqual(EXAMPLE)
        expect(hasEarlierFiles()).toBe(true)
    })

    it('is not kept when there was no own code, only blanks, or the same code', () => {
        keepEarlierFiles(EXAMPLE)
        expect(hasEarlierFiles()).toBe(false)
        saveFiles({ 'src/main.js': '  \n' })
        keepEarlierFiles(EXAMPLE)
        expect(hasEarlierFiles()).toBe(false)
        saveFiles(EXAMPLE)
        keepEarlierFiles(EXAMPLE)
        expect(hasEarlierFiles()).toBe(false)
    })

    it('is gone after it came back over blank code', () => {
        saveFiles(OWN)
        keepEarlierFiles(EXAMPLE)
        saveFiles({ 'src/main.js': '' })
        expect(restoreEarlierFiles()).toEqual(OWN)
        expect(hasEarlierFiles()).toBe(false)
        expect(restoreEarlierFiles()).toBeNull()
    })

    it('tells its listeners when it changes', () => {
        const listener = vi.fn()
        const stop = subscribeEarlier(listener)
        saveFiles(OWN)
        keepEarlierFiles(EXAMPLE)
        expect(listener).toHaveBeenCalledTimes(1)
        restoreEarlierFiles()
        expect(listener).toHaveBeenCalledTimes(2)
        stop()
        restoreEarlierFiles()
        expect(listener).toHaveBeenCalledTimes(2)
    })
})
