// Whether the keyboard is on something that takes Enter and Space itself.
export const isOnControl = () => {
    const element = document.activeElement
    return !!element && element.matches('button:not(:disabled), a, input, textarea, select, [role="slider"]')
}
