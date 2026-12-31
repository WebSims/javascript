import { useEffect, useRef, useState } from 'react'
import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { historyField } from '@codemirror/commands'
import { byProgram, getEditorSetup } from './editorSetup'
import { askNote, mistakeNote } from './mistakeNote'
import type { EditorHandle } from './editorWords'
import EditorBoxes from './EditorBoxes'
import EditorMistake from './EditorMistake'
import EditorLeave from './EditorLeave'
import EditorKeys from './EditorKeys'
import EditorInvite from './EditorInvite'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'

type EditorFieldProps = {
    // the text the editor opens with; later texts from outside come through the handle
    text: string
    // true while the starter program invites a first change
    hasInvite: boolean
    onText: (text: string) => void
    onRun: () => void
    onToggle: () => void
    onSave: () => void
    // gives the page around the editor its handle, and null when the editor closes
    onReady: (handle: EditorHandle | null) => void
}

// The editor as it was when it closed, like on the way to the run view: its text, its caret
// and what can be undone. An editor that opens on the same text goes on from there.
let kept: { text: string, json: unknown } | null = null

const open = (text: string, parent: HTMLElement, extensions: Parameters<typeof EditorState.create>[0]) => {
    const fresh = () => EditorState.create({ doc: text, ...extensions })
    if (kept?.text !== text) return new EditorView({ state: fresh(), parent })
    try {
        return new EditorView({ state: EditorState.fromJSON(kept.json, extensions, { history: historyField }), parent })
    } catch {
        return new EditorView({ state: fresh(), parent })
    }
}

// The code editor itself. It is a download of its own (see CodeEditor), so everything that
// needs the editor's own code lives here or below.
const EditorField = ({ text, hasInvite, onText, onRun, onToggle, onSave, onReady }: EditorFieldProps) => {
    const hostRef = useRef<HTMLDivElement>(null)
    const [view, setView] = useState<EditorView | null>(null)

    // The editor is set up once: its keys and listeners call the newest handlers.
    const handlers = useRef({ onText, onRun, onToggle, onSave, onReady })
    useEffect(() => { handlers.current = { onText, onRun, onToggle, onSave, onReady } })
    const firstText = useRef(text)

    useEffect(() => {
        const host = hostRef.current
        if (!host) return
        const extensions = {
            extensions: [
                getEditorSetup({
                    onRun: () => handlers.current.onRun(),
                    onToggle: () => handlers.current.onToggle(),
                    onSave: () => handlers.current.onSave(),
                }),
                mistakeNote,
                EditorView.updateListener.of(update => {
                    if (!update.docChanged || update.transactions.some(transaction => transaction.annotation(byProgram))) return
                    handlers.current.onText(update.state.doc.toString())
                }),
            ],
        }
        const opened = open(firstText.current, host, extensions)
        // the editor measures the font once; measure again when the code font has loaded
        void document.fonts?.ready.then(() => opened.requestMeasure())

        handlers.current.onReady({
            focus: () => opened.focus(),
            getText: () => opened.state.doc.toString(),
            setText: next => {
                opened.dispatch({
                    changes: { from: 0, to: opened.state.doc.length, insert: next },
                    selection: { anchor: 0 },
                    scrollIntoView: true,
                    annotations: byProgram.of(true),
                })
            },
            goTo: ({ line, column, length = 0 }) => {
                const { doc } = opened.state
                const at = doc.line(Math.min(Math.max(1, line), doc.lines))
                const place = Math.min(at.from + Math.max(0, column - 1), at.to)
                opened.dispatch({
                    selection: { anchor: place, head: Math.min(place + length, at.to) },
                    effects: [EditorView.scrollIntoView(place, { y: 'nearest', yMargin: 66 }), askNote.of(null)],
                    annotations: byProgram.of(true),
                })
                opened.focus()
            },
        })
        setView(opened)

        return () => {
            kept = { text: opened.state.doc.toString(), json: opened.state.toJSON({ history: historyField }) }
            handlers.current.onReady(null)
            opened.destroy()
            setView(null)
        }
    }, [])

    return (
        <>
            {/* 16 px on a touch screen: below that, a phone zooms into the page when the editor gets the focus */}
            <div ref={hostRef} className='h-full text-[14px] pointer-coarse:text-[16px]' />
            {view && <EditorBoxes view={view} />}
            {view && <EditorMistake view={view} />}
            {view && hasInvite && <EditorInvite view={view} />}
            {view && <EditorLeave view={view} />}
            {view && <EditorKeys view={view} />}
        </>
    )
}

export default EditorField
