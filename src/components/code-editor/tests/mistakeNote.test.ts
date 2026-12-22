import { describe, expect, it } from 'vitest'
import { EditorState, type TransactionSpec } from '@codemirror/state'
import { showTooltip } from '@codemirror/view'
import { askNote, mistakeNote, setMistake } from '../mistakeNote'

const CODE = 'let total = (1 + 2\nlet next = 3\n'
// the mark stands under the ( of line 1
const MARK = { from: 12, to: 13, message: 'This ( is missing its ).' }

const open = (...steps: TransactionSpec[]) => {
    let state = EditorState.create({ doc: CODE, extensions: mistakeNote })
    for (const step of steps) state = state.update(step).state
    return state
}
// the notes that show at the caret
const notes = (state: EditorState) => state.facet(showTooltip).filter(note => note !== null)

const mark = { effects: setMistake.of(MARK) }
const caretTo = (place: number) => ({ selection: { anchor: place }, userEvent: 'select.pointer' })

describe('the note of a mistake in the editor', () => {
    it('does not open by itself when a mistake is marked', () => {
        expect(notes(open({ selection: { anchor: 13 } }, mark))).toHaveLength(0)
    })

    it('opens when the caret is put on the mark, at either end of it', () => {
        for (const place of [12, 13]) {
            const shown = notes(open(mark, caretTo(place)))
            expect(shown).toHaveLength(1)
            expect(shown[0]).toMatchObject({ pos: 12, end: 13 })
        }
    })

    it('stays shut when the caret is put elsewhere, or when code is selected', () => {
        expect(notes(open(mark, caretTo(11)))).toHaveLength(0)
        expect(notes(open(mark, caretTo(14)))).toHaveLength(0)
        expect(notes(open(mark, { selection: { anchor: 5, head: 13 }, userEvent: 'select.pointer' }))).toHaveLength(0)
    })

    it('opens when the page puts the caret there, also before the mark is set', () => {
        const asked = { selection: { anchor: 12 }, effects: askNote.of(null) }
        expect(notes(open(mark, asked))).toHaveLength(1)
        expect(notes(open(asked, mark))).toHaveLength(1)
    })

    it('shuts when the learner types, and does not come back at the next mark', () => {
        const typed = { changes: { from: 13, insert: 'x' }, selection: { anchor: 14 }, userEvent: 'input.type' }
        expect(notes(open(mark, caretTo(13), typed))).toHaveLength(0)
        expect(notes(open(mark, caretTo(13), typed, { effects: setMistake.of({ ...MARK, to: 14 }) }))).toHaveLength(0)
    })

    it('keeps the mark on its code when a line is typed above it', () => {
        const above = { changes: { from: 0, insert: 'let a = 1\n' } }
        const shown = notes(open(mark, above, caretTo(22)))
        expect(shown).toHaveLength(1)
        expect(shown[0]).toMatchObject({ pos: 22, end: 23 })
    })

    it('is gone with the mistake', () => {
        expect(notes(open(mark, caretTo(12), { effects: setMistake.of(null) }))).toHaveLength(0)
    })
})
