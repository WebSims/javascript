// What the playground keeps on this device: the learner's code, which first-visit notes are
// done, and how fast Play goes.
const FILES_KEY = 'simulatorFiles'
const WELCOME_KEY = 'welcomeSeen'
const PLAYER_KEY = 'playerUsed'
const TRY_KEY = 'tryChange'
const SPEED_KEY = 'playSpeed'
const EARLIER_KEY = 'simulatorFilesEarlier'

// The browser can refuse its storage, in a private window for one. The page then works
// without it.
const read = (key: string): string | null => {
    try {
        return localStorage.getItem(key)
    } catch {
        return null
    }
}

const write = (key: string, value: string) => {
    try {
        localStorage.setItem(key, value)
    } catch {
        // nothing is kept
    }
}

const remove = (key: string) => {
    try {
        localStorage.removeItem(key)
    } catch {
        // nothing was kept
    }
}

const parseFiles = (saved: string | null): Record<string, string> | null => {
    if (saved === null) return null
    try {
        const files: unknown = JSON.parse(saved)
        if (!files || typeof files !== 'object' || Array.isArray(files)) return null
        const names = Object.keys(files)
        if (names.length === 0 || names.some(name => typeof (files as Record<string, unknown>)[name] !== 'string')) return null
        return files as Record<string, string>
    } catch {
        return null
    }
}

// The code kept on this device, or null when nothing was ever kept or it can't be read.
export const readSavedFiles = (): Record<string, string> | null => parseFiles(read(FILES_KEY))

export const saveFiles = (files: Record<string, string>) => write(FILES_KEY, JSON.stringify(files))

// The welcome note shows until it is closed or the program was run once.
export const isWelcomeSeen = () => read(WELCOME_KEY) !== null

export const markWelcomeSeen = () => write(WELCOME_KEY, '1')

// The "Your turn" note of the playground: 'ready' once the starter program was run as it
// came, 'done' once the learner ran a change of their own or closed the note. null before.
export type TryChange = 'ready' | 'done'

export const readTryChange = (): TryChange | null => {
    const saved = read(TRY_KEY)
    return saved === 'ready' || saved === 'done' ? saved : null
}

export const markTryChange = (state: TryChange) => write(TRY_KEY, state)

// The player says how to start until the learner has played or stepped once.
export const isPlayerUsed = () => read(PLAYER_KEY) !== null

export const markPlayerUsed = () => write(PLAYER_KEY, '1')

// The speed of Play that the learner chose, in steps a second, or null when none was chosen.
export const readPlaySpeed = (): number | null => {
    const saved = read(SPEED_KEY)
    return saved === null ? null : Number(saved)
}

export const savePlaySpeed = (stepsASecond: number) => write(SPEED_KEY, String(stepsASecond))

// The learner's own code is set aside when other code takes its place: an example or a shared
// program that was changed. One earlier program is kept, so a change to an example never
// costs the program the learner wrote.
const isBlank = (files: Record<string, string>) => Object.values(files).every(code => code.trim() === '')

const earlierListeners = new Set<() => void>()

const tellEarlier = () => earlierListeners.forEach(listener => listener())

// For useSyncExternalStore: tells when the earlier code is set aside, brought back or gone.
export const subscribeEarlier = (listener: () => void) => {
    earlierListeners.add(listener)
    return () => {
        earlierListeners.delete(listener)
    }
}

export const hasEarlierFiles = () => read(EARLIER_KEY) !== null

// Call before `next` is saved in the place of the own code.
export const keepEarlierFiles = (next: Record<string, string>) => {
    const own = readSavedFiles()
    if (!own || isBlank(own) || JSON.stringify(own) === JSON.stringify(next)) return
    write(EARLIER_KEY, JSON.stringify(own))
    tellEarlier()
}

// Makes the earlier code the own code again and gives it back. The code it takes the place of
// is set aside in turn, so bringing back can be undone the same way.
export const restoreEarlierFiles = (): Record<string, string> | null => {
    const earlier = parseFiles(read(EARLIER_KEY))
    if (!earlier) return null
    const own = readSavedFiles()
    write(FILES_KEY, JSON.stringify(earlier))
    if (own && !isBlank(own)) write(EARLIER_KEY, JSON.stringify(own))
    else remove(EARLIER_KEY)
    tellEarlier()
    return earlier
}
