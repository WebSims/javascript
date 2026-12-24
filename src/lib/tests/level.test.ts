import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const createStorage = (items = new Map<string, string>()) => ({
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => { items.set(key, value) },
    removeItem: (key: string) => { items.delete(key) },
})

// The level is read once when the file loads, so each test loads it again.
const load = async () => {
    vi.resetModules()
    return import('@/lib/level')
}

describe('level', () => {
    beforeEach(() => {
        vi.stubGlobal('localStorage', createStorage())
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    it('starts at beginner on a first visit', async () => {
        const { getLevel } = await load()
        expect(getLevel()).toBe('beginner')
    })

    it('keeps the level the learner chose for the next visit', async () => {
        const first = await load()
        first.setLevel('advanced')
        const next = await load()
        expect(next.getLevel()).toBe('advanced')
    })

    it('starts at beginner when the kept level is not one it knows', async () => {
        vi.stubGlobal('localStorage', createStorage(new Map([['websims:level', 'expert']])))
        const { getLevel } = await load()
        expect(getLevel()).toBe('beginner')
    })

    it('tells its listeners of a change, once', async () => {
        const { setLevel, subscribeLevel } = await load()
        const listener = vi.fn()
        const stop = subscribeLevel(listener)
        setLevel('advanced')
        setLevel('advanced')
        expect(listener).toHaveBeenCalledTimes(1)
        stop()
        setLevel('beginner')
        expect(listener).toHaveBeenCalledTimes(1)
    })

    it('works when the browser refuses its storage', async () => {
        vi.stubGlobal('localStorage', {
            getItem: () => { throw new Error('refused') },
            setItem: () => { throw new Error('refused') },
        })
        const { getLevel, setLevel } = await load()
        expect(getLevel()).toBe('beginner')
        setLevel('advanced')
        expect(getLevel()).toBe('advanced')
    })
})
