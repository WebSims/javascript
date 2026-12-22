import { useEffect } from 'react'
import type { EditorView } from '@codemirror/view'
import { setMistake } from './mistakeNote'
import { useMistake } from './useMistake'

type EditorMistakeProps = {
    view: EditorView
}

// Marks a mistake in the editor, at the place a beginner should look at, with the same plain
// words as the parts beside the editor and the run view (see mistakeNote for when the words
// show). The mark goes as soon as the code can be read again. Draws nothing itself.
const EditorMistake = ({ view }: EditorMistakeProps) => {
    const mistake = useMistake()

    useEffect(() => {
        const { doc } = view.state
        if (!mistake || mistake.line === null || doc.length === 0) {
            view.dispatch({ effects: setMistake.of(null) })
            return
        }
        // past the end of the code, the mark stands on its last character
        const line = doc.line(Math.min(mistake.line, doc.lines))
        const last = Math.max(line.from, line.to - 1)
        const from = mistake.line > doc.lines ? last : Math.min(line.from + Math.max(0, (mistake.column ?? 1) - 1), last)
        view.dispatch({
            effects: setMistake.of({
                from,
                to: Math.min(from + 1, line.to),
                message: mistake.raw === mistake.message ? mistake.message : `${mistake.message}\nIn JavaScript's own words: ${mistake.raw}`,
            }),
        })
    }, [view, mistake])

    return null
}

export default EditorMistake
