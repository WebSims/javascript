// A place in the code the editor should go to, like the line of a mistake that the run view
// pointed at. It is asked for in one view and taken in another.

export type EditorPlace = {
    line: number
    column: number
    // how many characters from there are selected, so that typing replaces them
    length?: number
}

let pending: EditorPlace | null = null
let listener: (() => void) | null = null

// An editor that is open goes to the place at once; otherwise the place waits for the next one.
export const askEditorJump = (place: EditorPlace) => {
    pending = place
    listener?.()
}

// The open editor says how it is told about a place. Gives back how to stop.
export const onEditorJump = (tell: () => void) => {
    listener = tell
    return () => {
        if (listener === tell) listener = null
    }
}

// Gives the place once: the next opening of the editor starts where it was left.
export const takeEditorJump = (): EditorPlace | null => {
    const place = pending
    pending = null
    return place
}
