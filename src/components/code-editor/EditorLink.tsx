import { useEffect, useMemo, useRef } from 'react'
import { StateEffect, StateField } from '@codemirror/state'
import { Decoration, EditorView, type DecorationSet } from '@codemirror/view'
import { useCodeLink } from '@/hooks/useCodeLink'
import { isUnder } from '@/components/code-view/marks'
import { Range } from '@/components/code-view/source'
import { getGroup } from '@/components/code-view/tones'
import { byProgram } from './editorSetup'

type EditorLinkProps = {
    view: EditorView
}

// How long the caret must rest before it picks a part, so fast typing does not flicker.
const CARET_REST = 120

type Mark = { range: Range, id: string | null }

// The marked code. It moves along while the learner types, until the next marks come.
const setMarks = StateEffect.define<Mark[]>()
const marksField = StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update: (marks, transaction) => {
        const next = transaction.effects.find(effect => effect.is(setMarks))
        if (!next) return marks.map(transaction.changes)
        const end = transaction.newDoc.length
        return Decoration.set(next.value
            .filter(({ range }) => range[0] < range[1] && range[1] <= end)
            .map(({ range, id }) => Decoration.mark({ class: `code-link code-link-${getGroup(id) ?? 'plain'}` }).range(range[0], range[1])), true)
    },
    provide: field => EditorView.decorations.from(field),
})

// Links the editor to the parts beside it and to the cheat sheet:
// - the code of the part under the mouse, or of every part of a cheat sheet entry, is marked
// - the part the caret stands in is picked
// - a click on a part selects its code
// Draws nothing itself.
const EditorLink = ({ view }: EditorLinkProps) => {
    const { hover, spot, pick, parts, partsCode, setCaret } = useCodeLink()
    const partsCodeRef = useRef(partsCode)
    useEffect(() => { partsCodeRef.current = partsCode }, [partsCode])
    const setCaretRef = useRef(setCaret)
    useEffect(() => { setCaretRef.current = setCaret }, [setCaret])

    const marks = useMemo<Mark[]>(() => {
        if (spot?.from === 'sheet') return parts.filter(part => isUnder(part.id, spot.id)).map(part => ({ range: part.range, id: part.id as string | null }))
        if (hover?.from === 'code') return [{ range: hover.range, id: hover.id }]
        return []
    }, [spot, hover, parts])

    // What the editor needs for the link, added once.
    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined
        view.dispatch({
            effects: StateEffect.appendConfig.of([
                marksField,
                EditorView.updateListener.of(update => {
                    // only the learner's own caret picks, not a selection made from here
                    if (!update.selectionSet || !update.view.hasFocus) return
                    if (update.transactions.some(transaction => transaction.annotation(byProgram))) return
                    const { from, to } = update.state.selection.main
                    clearTimeout(timer)
                    timer = setTimeout(() => setCaretRef.current([from, to]), CARET_REST)
                }),
            ]),
        })
        return () => clearTimeout(timer)
    }, [view])

    useEffect(() => {
        // the parts lag behind while the code has a mistake: their places would be wrong
        if (marks.length === 0 || view.state.doc.toString() !== partsCode) return
        view.dispatch({ effects: setMarks.of(marks) })
        return () => view.dispatch({ effects: setMarks.of([]) })
    }, [view, marks, partsCode])

    useEffect(() => {
        if (pick?.from !== 'code' || view.state.doc.toString() !== partsCodeRef.current) return
        view.dispatch({
            selection: { anchor: pick.range[0], head: pick.range[1] },
            effects: EditorView.scrollIntoView(pick.range[0], { y: 'nearest', yMargin: 66 }),
            annotations: byProgram.of(true),
        })
    }, [view, pick])

    return null
}

export default EditorLink
