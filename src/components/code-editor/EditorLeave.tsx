import { useEffect, useState } from 'react'
import { StateEffect } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'

type EditorLeaveProps = {
    view: EditorView
}

// true while the last thing the person used was the Tab key, not the mouse or a finger
let isTabbing = false
if (typeof window !== 'undefined') {
    window.addEventListener('keydown', event => { if (event.key === 'Tab') isTabbing = true }, true)
    window.addEventListener('pointerdown', () => { isTabbing = false }, true)
}

// In the editor the Tab key indents the code, so the keyboard alone could not get past the
// editor to the rest of the page. Esc lets go: the next Tab moves on. A note says so when the
// focus came in with Tab.
const EditorLeave = ({ view }: EditorLeaveProps) => {
    const [note, setNote] = useState<'held' | 'free' | null>(null)

    useEffect(() => {
        // Tab indents again, and the note goes: on leaving, on typing, on a click in the code
        const reset = () => {
            view.setTabFocusMode(false)
            setNote(null)
        }
        const handleFocus = () => {
            if (isTabbing) setNote('held')
        }
        view.dispatch({
            effects: StateEffect.appendConfig.of([
                // Added last, so Esc keeps its own jobs first: close a list, drop a selection,
                // close the search.
                keymap.of([{
                    key: 'Escape',
                    run: () => {
                        view.setTabFocusMode(true)
                        setNote('free')
                        return true
                    },
                }]),
                EditorView.updateListener.of(update => {
                    if (update.docChanged) reset()
                }),
            ]),
        })
        view.contentDOM.addEventListener('focus', handleFocus)
        view.contentDOM.addEventListener('blur', reset)
        view.dom.addEventListener('mousedown', reset)
        return () => {
            view.contentDOM.removeEventListener('focus', handleFocus)
            view.contentDOM.removeEventListener('blur', reset)
            view.dom.removeEventListener('mousedown', reset)
        }
    }, [view])

    return (
        <p role='status' className='pointer-events-none absolute bottom-3 right-4 z-10 max-w-[calc(100%-2rem)] rounded-md bg-slate-800 px-2.5 py-1.5 text-xs text-white shadow-sm empty:hidden'>
            {note === 'held' && <>Tab indents the code here. Press <kbd className='font-sans font-semibold'>Esc</kbd>, then <kbd className='font-sans font-semibold'>Tab</kbd>, to move on.</>}
            {note === 'free' && <><kbd className='font-sans font-semibold'>Tab</kbd> now moves on from the editor.</>}
        </p>
    )
}

export default EditorLeave
