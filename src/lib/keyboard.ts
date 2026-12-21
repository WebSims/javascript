// Whether the keyboard is on something that takes Enter and Space itself.
export const isOnControl = () => {
    const element = document.activeElement
    return !!element && element.matches('button:not(:disabled), a, input, textarea, select, [role="slider"]')
}

const isApple = (platform: string) => /Mac|iPhone|iPad/.test(platform)

// The keys that run the code, as a person reads them on the keyboard: "⌘ Enter" on a Mac,
// "Ctrl + Enter" elsewhere.
export const getRunKeys = (platform = navigator.platform) => (isApple(platform) ? '⌘ Enter' : 'Ctrl + Enter')

// The same keys the way `aria-keyshortcuts` wants them.
export const getRunKeysForAria = (platform = navigator.platform) => (isApple(platform) ? 'Meta+Enter' : 'Control+Enter')
