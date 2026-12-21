import { useEffect } from 'react'
import type { editor as MonacoEditor } from 'monaco-editor'
import type * as MonacoType from 'monaco-editor'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { readCodeError } from '@/lib/codeError'

type EditorMistakeProps = {
    editor: MonacoEditor.IStandaloneCodeEditor
    monaco: typeof MonacoType
}

// How long the code must rest before a mistake is marked: half-typed code is not a mistake yet.
const TYPING_REST = 700

const OWNER = 'websims'

// Marks a mistake in the editor, at the place a beginner should look at, with the same plain
// words as the parts beside the editor and the run view. The mark goes as soon as the code
// can be read again. Draws nothing itself.
const EditorMistake = ({ editor, monaco }: EditorMistakeProps) => {
    const { astError, files, activeFile } = useSimulatorStore()
    const code = files[activeFile] ?? ''

    useEffect(() => {
        const model = editor.getModel()
        if (!model) return
        if (!astError) {
            monaco.editor.setModelMarkers(model, OWNER, [])
            return
        }
        const timer = setTimeout(() => {
            const mistake = readCodeError(astError, code)
            if (mistake.line === null || model.isDisposed()) return
            // past the end of the code, the mark stands on its last character
            const line = Math.min(mistake.line, model.getLineCount())
            const end = model.getLineMaxColumn(line)
            const column = mistake.line > line ? Math.max(1, end - 1) : Math.min(Math.max(1, mistake.column ?? 1), Math.max(1, end - 1))
            monaco.editor.setModelMarkers(model, OWNER, [{
                severity: monaco.MarkerSeverity.Error,
                message: mistake.raw === mistake.message ? mistake.message : `${mistake.message}\nIn JavaScript's own words: ${mistake.raw}`,
                startLineNumber: line,
                startColumn: column,
                endLineNumber: line,
                endColumn: Math.min(column + 1, end),
            }])
        }, TYPING_REST)
        return () => clearTimeout(timer)
    }, [editor, monaco, astError, code])

    useEffect(() => () => {
        const model = editor.getModel()
        if (model && !model.isDisposed()) monaco.editor.setModelMarkers(model, OWNER, [])
    }, [editor, monaco])

    return null
}

export default EditorMistake
