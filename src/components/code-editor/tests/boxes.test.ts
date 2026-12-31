import { describe, expect, it } from 'vitest'
import { EditorState } from '@codemirror/state'
import { parseCode } from '@/core'
import { readOutline } from '@/components/code-view/outline'
import { boxes, getBoxes, setOutline } from '@/components/code-editor/boxes'
import { toPath } from '@/components/code-editor/frames'

const CODE = 'let a = f(1 + 2)\n'
const outline = readOutline(parseCode(CODE), CODE)
const drawn = () => EditorState.create({ doc: CODE, extensions: boxes }).update({ effects: setOutline.of(outline) }).state

// The text in every box, the deepest first.
const readTexts = (state: EditorState) => {
    const texts: string[] = []
    for (const set of getBoxes(state)?.marks ?? []) {
        set.between(0, state.doc.length, (from, to, mark) => {
            if (mark.spec.attributes['data-part']) texts.push(state.doc.sliceString(from, to))
        })
    }
    return texts
}

describe('the boxes on the text of the editor', () => {
    it('puts the parts of one depth in one set, the deepest first', () => {
        expect(readTexts(drawn())).toEqual(['1', '2', 'f', '1 + 2', 'a', 'f(1 + 2)', 'a = f(1 + 2)', 'let a = f(1 + 2)'])
    })

    it('makes a line as tall as the boxes on it', () => {
        const styles: string[] = []
        getBoxes(drawn())?.rows.between(0, CODE.length, (_from, _to, row) => { styles.push(row.spec.attributes.style) })
        expect(styles).toEqual(['--levels: 2'])
    })

    it('keeps the boxes around their letters while the learner types', () => {
        const typed = drawn().update({ changes: { from: CODE.indexOf(')'), insert: '0 *' } }).state
        expect(typed.doc.toString()).toBe('let a = f(1 + 20 *)\n')
        expect(readTexts(typed)).toContain('f(1 + 20 *)')
        expect(readTexts(typed)).toContain('1 + 20 *')
        expect(getBoxes(typed)?.since).not.toBeNull()
    })

    it('takes no parts of another text', () => {
        const typed = drawn().update({ changes: { from: 0, insert: '\n' } }).state
        const late = typed.update({ effects: setOutline.of(outline) }).state
        expect(getBoxes(late)?.since).not.toBeNull()
    })

    it('leaves out the code beside a box that starts in the middle of a line', () => {
        const frame = { left: 0, top: 0, right: 100, bottom: 60 }
        expect(toPath(frame).match(/Q/g)).toHaveLength(4)
        expect(toPath({ ...frame, start: { left: 40, bottom: 20 } }).match(/Q/g)).toHaveLength(6)
        expect(toPath({ ...frame, start: { left: 40, bottom: 20 }, end: { right: 30, top: 40 } }).match(/Q/g)).toHaveLength(8)
    })
})
