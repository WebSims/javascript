// A place in the code the editor should go to the next time it opens, like the line of a
// mistake that the run view pointed at. It is asked for in one view and taken in another.

export type EditorPlace = {
    line: number
    column: number
}

let pending: EditorPlace | null = null

export const askEditorJump = (place: EditorPlace) => {
    pending = place
}

export const hasEditorJump = () => pending !== null

// Gives the place once: the next opening of the editor starts where it was left.
export const takeEditorJump = (): EditorPlace | null => {
    const place = pending
    pending = null
    return place
}
