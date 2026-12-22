import { useEffect } from 'react'
import type { EditorView } from '@codemirror/view'
import { setDiagnostics } from '@codemirror/lint'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { readCodeError } from '@/lib/codeError'

type EditorMistakeProps = {
    view: EditorView
}

// How long the code must rest before a mistake is marked: half-typed code is not a mistake yet.
const TYPING_REST = 700

// Marks a mistake in the editor, at the place a beginner should look at, with the same plain
// words as the parts beside the editor and the run view. The mark goes as soon as the code
// can be read again. Draws nothing itself.
const EditorMistake = ({ view }: EditorMistakeProps) => {
    const { astError, files, activeFile } = useSimulatorStore()
    const code = files[activeFile] ?? ''

    useEffect(() => {
        if (!astError) {
            view.dispatch(setDiagnostics(view.state, []))
            return
        }
        const timer = setTimeout(() => {
            const mistake = readCodeError(astError, code)
            const { doc } = view.state
            if (mistake.line === null || doc.length === 0) return
            // past the end of the code, the mark stands on its last character
            const line = doc.line(Math.min(mistake.line, doc.lines))
            const last = Math.max(line.from, line.to - 1)
            const from = mistake.line > doc.lines ? last : Math.min(line.from + Math.max(0, (mistake.column ?? 1) - 1), last)
            view.dispatch(setDiagnostics(view.state, [{
                from,
                to: Math.min(from + 1, line.to),
                severity: 'error',
                message: mistake.raw === mistake.message ? mistake.message : `${mistake.message}\nIn JavaScript's own words: ${mistake.raw}`,
            }]))
        }, TYPING_REST)
        return () => clearTimeout(timer)
    }, [view, astError, code])

    return null
}

export default EditorMistake
