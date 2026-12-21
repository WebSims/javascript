// A page of the app is a download of its own (App.tsx). The download fails when the network is
// gone, and also after a new release: the tab still asks for the files of the release it
// started with, and those are gone. A fresh load of the page gets the new release.

// What each browser says when the files of a page do not arrive.
const LOAD_ERRORS = [
    /dynamically imported module/i, // Chrome ("Failed to fetch …") and Firefox ("error loading …")
    /importing a module script failed/i, // Safari
    /unable to preload css/i, // the build's own loader
]

export const isLoadError = (error: unknown): boolean => {
    const message = error instanceof Error ? error.message : String(error)
    return LOAD_ERRORS.some(words => words.test(message))
}

// One fresh load is enough to get a new release. A second one right after would mean the
// fresh load did not help, so the page then says what is wrong instead of loading in circles.
const RELOAD_KEY = 'reloadedAt'
const RELOAD_REST = 60_000

type ReloadCheck = {
    now: number
    // when the page last loaded itself afresh, or null when it never did or cannot say
    reloadedAt: number | null
    isOnline: boolean
}

export const canReload = ({ now, reloadedAt, isOnline }: ReloadCheck): boolean =>
    isOnline && (reloadedAt === null || now - reloadedAt > RELOAD_REST)

const readReloadedAt = (): number | null => {
    try {
        const saved = sessionStorage.getItem(RELOAD_KEY)
        return saved === null ? null : Number(saved)
    } catch {
        return null
    }
}

// Loads the page afresh when that can help, and says whether it did. Without a place to note
// the time, a failing page would load in circles, so it then stays as it is.
export const reloadForNewRelease = (): boolean => {
    const now = Date.now()
    if (!canReload({ now, reloadedAt: readReloadedAt(), isOnline: navigator.onLine })) return false
    try {
        sessionStorage.setItem(RELOAD_KEY, String(now))
    } catch {
        return false
    }
    window.location.reload()
    return true
}
