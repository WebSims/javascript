import { useEffect, useState } from 'react'
import type { editor as MonacoEditor } from 'monaco-editor'
import type * as MonacoType from 'monaco-editor'

type EditorLeaveProps = {
    editor: MonacoEditor.IStandaloneCodeEditor
    monaco: typeof MonacoType
}

// What the screen reader says when the editor gets the focus.
export const EDITOR_LABEL = 'Code editor. Tab indents the code here. To leave the editor, press Escape, then Tab.'

// Esc keeps its own jobs in the editor (close a list, drop a selection) while one of these is true.
const ESCAPE_IS_FREE = '!suggestWidgetVisible && !findWidgetVisible && !parameterHintsVisible && !renameInputVisible && !inSnippetMode && !editorHasSelection && !editorHasMultipleSelections && !markersNavigationVisible'

// true while the last thing the person used was the Tab key, not the mouse or a finger
let isTabbing = false
if (typeof window !== 'undefined') {
    window.addEventListener('keydown', event => { if (event.key === 'Tab') isTabbing = true }, true)
    window.addEventListener('pointerdown', () => { isTabbing = false }, true)
}

// In the editor the Tab key indents the code, so the keyboard alone could not get past the
// editor to the rest of the page. Esc lets go: the next Tab moves on. A note says so when the
// focus came in with Tab.
const EditorLeave = ({ editor, monaco }: EditorLeaveProps) => {
    const [note, setNote] = useState<'held' | 'free' | null>(null)

    useEffect(() => {
        const action = editor.addAction({
            id: 'websims.leave',
            label: 'Let the Tab key leave the editor',
            keybindings: [monaco.KeyCode.Escape],
            precondition: ESCAPE_IS_FREE,
            run: () => {
                editor.updateOptions({ tabFocusMode: true })
                setNote('free')
            },
        })
        const focus = editor.onDidFocusEditorText(() => {
            if (isTabbing) setNote('held')
        })
        // Tab indents again, and the note goes: on leaving, on typing, on a click in the code
        const reset = () => {
            editor.updateOptions({ tabFocusMode: false })
            setNote(null)
        }
        const listeners = [action, focus, editor.onDidBlurEditorText(reset), editor.onDidChangeModelContent(reset), editor.onMouseDown(reset)]
        return () => {
            listeners.forEach(listener => listener.dispose())
            editor.updateOptions({ tabFocusMode: false })
        }
    }, [editor, monaco])

    return (
        <p role='status' className='pointer-events-none absolute bottom-3 right-4 z-10 max-w-[calc(100%-2rem)] rounded-md bg-slate-800 px-2.5 py-1.5 text-xs text-white shadow-sm empty:hidden'>
            {note === 'held' && <>Tab indents the code here. Press <kbd className='font-sans font-semibold'>Esc</kbd>, then <kbd className='font-sans font-semibold'>Tab</kbd>, to move on.</>}
            {note === 'free' && <><kbd className='font-sans font-semibold'>Tab</kbd> now moves on from the editor.</>}
        </p>
    )
}

export default EditorLeave
