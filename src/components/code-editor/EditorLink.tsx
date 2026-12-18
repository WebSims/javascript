import { useEffect, useMemo, useRef } from 'react'
import type { editor as MonacoEditor } from 'monaco-editor'
import type * as MonacoType from 'monaco-editor'
import { useCodeLink } from '@/hooks/useCodeLink'
import { isUnder } from '@/components/code-view/marks'
import { Range } from '@/components/code-view/source'
import { getGroup } from '@/components/code-view/tones'

type EditorLinkProps = {
    editor: MonacoEditor.IStandaloneCodeEditor
    monaco: typeof MonacoType
}

// How long the caret must rest before it picks a part, so fast typing does not flicker.
const CARET_REST = 120

// Links the editor to the parts beside it and to the cheat sheet:
// - the code of the part under the mouse, or of every part of a cheat sheet entry, is marked
// - the part the caret stands in is picked
// - a click on a part selects its code
// Draws nothing itself.
const EditorLink = ({ editor, monaco }: EditorLinkProps) => {
    const { hover, spot, pick, parts, partsCode, setCaret } = useCodeLink()
    const partsCodeRef = useRef(partsCode)
    useEffect(() => { partsCodeRef.current = partsCode }, [partsCode])

    const marks = useMemo(() => {
        if (spot?.from === 'sheet') return parts.filter(part => isUnder(part.id, spot.id)).map(part => ({ range: part.range, id: part.id as string | null }))
        if (hover?.from === 'code') return [{ range: hover.range, id: hover.id }]
        return []
    }, [spot, hover, parts])

    useEffect(() => {
        const model = editor.getModel()
        // the parts lag behind while the code has a mistake: their places would be wrong
        if (!model || marks.length === 0 || model.getValue() !== partsCode) return
        const collection = editor.createDecorationsCollection(marks.map(({ range, id }) => ({
            range: monaco.Range.fromPositions(model.getPositionAt(range[0]), model.getPositionAt(range[1])),
            options: { className: `code-link code-link-${getGroup(id) ?? 'plain'}` },
        })))
        return () => collection.clear()
    }, [editor, monaco, marks, partsCode])

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined
        const subscription = editor.onDidChangeCursorSelection(event => {
            const model = editor.getModel()
            // only the learner's own caret picks, not a selection made from here
            if (!model || event.source === 'api' || !editor.hasTextFocus()) return
            const caret: Range = [model.getOffsetAt(event.selection.getStartPosition()), model.getOffsetAt(event.selection.getEndPosition())]
            clearTimeout(timer)
            timer = setTimeout(() => setCaret(caret), CARET_REST)
        })
        return () => {
            clearTimeout(timer)
            subscription.dispose()
        }
    }, [editor, setCaret])

    useEffect(() => {
        const model = editor.getModel()
        if (!model || pick?.from !== 'code' || model.getValue() !== partsCodeRef.current) return
        const range = monaco.Range.fromPositions(model.getPositionAt(pick.range[0]), model.getPositionAt(pick.range[1]))
        editor.setSelection(range)
        editor.revealRangeInCenterIfOutsideViewport(range)
    }, [editor, monaco, pick])

    return null
}

export default EditorLink
