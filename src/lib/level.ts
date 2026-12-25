// The level of the words the app uses. A beginner reads plain words ("memory", "a box that
// holds a value"). An advanced learner reads the words of JavaScript ("heap", "call stack",
// "closure", "hoisting"). The player shows other buttons for each level too.
//
// The level is kept on this device. Every part of the page reads it with useLevel, and the
// page marks it on <html data-level="…"> for styles.
export type Level = 'beginner' | 'advanced'

export const LEVELS: readonly Level[] = ['beginner', 'advanced']

// The same thing in the words of each level.
export type Words = Record<Level, string>

export const say = (beginner: string, advanced: string = beginner): Words => ({ beginner, advanced })

const SETTING = 'websims:level'
const FIRST: Level = 'beginner'

const isLevel = (value: unknown): value is Level => value === 'beginner' || value === 'advanced'

// The browser can refuse its storage, in a private window for one. The level then lasts for
// this visit only.
const readSaved = (): Level => {
    try {
        const saved = localStorage.getItem(SETTING)
        return isLevel(saved) ? saved : FIRST
    } catch {
        return FIRST
    }
}

let level: Level = readSaved()

const listeners = new Set<() => void>()

const mark = () => {
    if (typeof document !== 'undefined') document.documentElement.dataset.level = level
}

const change = (next: Level) => {
    if (next === level) return
    level = next
    mark()
    listeners.forEach(listener => listener())
}

mark()

export const getLevel = (): Level => level

export const setLevel = (next: Level) => {
    try {
        localStorage.setItem(SETTING, next)
    } catch {
        // kept for this visit only
    }
    change(next)
}

// For useSyncExternalStore. A change in another tab of the same site reaches this one too.
export const subscribeLevel = (listener: () => void) => {
    listeners.add(listener)
    return () => {
        listeners.delete(listener)
    }
}

if (typeof window !== 'undefined') {
    window.addEventListener('storage', event => {
        if (event.key === SETTING) change(readSaved())
    })
}
