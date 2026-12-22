import type { EditorPlace } from '@/lib/editorJump'

// What the screen reader says when the editor gets the focus.
export const EDITOR_LABEL = 'Code editor. Tab indents the code here. To leave the editor, press Escape, then Tab.'

// What the page around the editor can ask of it. The editor itself is a download of its own.
export type EditorHandle = {
    focus: () => void
    // puts a text from outside into the editor, like another example
    setText: (text: string) => void
    getText: () => string
    // moves the caret to a place that was asked for, like the line of a mistake
    goTo: (place: EditorPlace) => void
}
