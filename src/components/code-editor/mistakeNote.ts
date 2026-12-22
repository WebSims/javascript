// The mark under a mistake in the editor, and its note: the plain words, with JavaScript's own
// below. The note shows when the pointer rests on the mark, and when the caret is put on it: by
// a tap, by the arrow keys, or by the page ("Show me where"). A phone has no pointer to rest,
// and a keyboard has none either. The note does not show while the learner types: code that is
// half typed is marked, but a note at every pause would be in the way.
import { StateEffect, StateField, type EditorState, type Extension } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, hoverTooltip, keymap, showTooltip, type Tooltip } from '@codemirror/view'

export type Mistake = {
    from: number
    to: number
    message: string
}

// Puts the mark of a mistake into the editor, or takes it away.
export const setMistake = StateEffect.define<Mistake | null>()
// The page put the caret on a place of the code: a note there may show.
export const askNote = StateEffect.define<null>()
// The learner has read the note: it lies over the next lines of the code.
const shutNote = StateEffect.define<null>()

// A mistake with nothing to stand under, like at the end of an empty line, is a small mark of
// its own.
class PointMark extends WidgetType {
    toDOM() {
        const mark = document.createElement('span')
        mark.className = 'cm-mistake-point'
        return mark
    }
}
const rangeMark = Decoration.mark({ class: 'cm-mistake' })
const pointMark = Decoration.widget({ widget: new PointMark(), side: 1 })

// The mistake stays with its code while the learner types around it.
const mistakeField = StateField.define<Mistake | null>({
    create: () => null,
    update: (value, transaction) => {
        for (const effect of transaction.effects) if (effect.is(setMistake)) return effect.value
        if (!value || !transaction.docChanged) return value
        const from = transaction.changes.mapPos(value.from, 1)
        return { ...value, from, to: Math.max(from, transaction.changes.mapPos(value.to, -1)) }
    },
    provide: field => EditorView.decorations.from(field, mistake => {
        if (!mistake) return Decoration.none
        return Decoration.set(mistake.from === mistake.to ? pointMark.range(mistake.from) : rangeMark.range(mistake.from, mistake.to))
    }),
})

const findMistake = (state: EditorState, place: number) => {
    const mistake = state.field(mistakeField)
    return mistake && place >= mistake.from && place <= mistake.to ? mistake : null
}

// A tap or a click on the note shuts it.
const draw = ({ from, to, message }: Mistake): Tooltip => ({
    pos: from,
    end: to,
    create: view => {
        const dom = document.createElement('div')
        dom.className = 'cm-mistake-note'
        dom.textContent = message
        dom.addEventListener('click', () => view.dispatch({ effects: shutNote.of(null) }))
        return { dom }
    },
})

// true from the moment the caret is moved without typing, until the next typing
const isAsked = StateField.define<boolean>({
    create: () => false,
    update: (value, transaction) => {
        if (transaction.docChanged || transaction.effects.some(effect => effect.is(shutNote))) return false
        if (transaction.effects.some(effect => effect.is(askNote))) return true
        return transaction.selection ? transaction.isUserEvent('select') : value
    },
})

const caretNote = StateField.define<Tooltip | null>({
    create: () => null,
    update: (_value, { state }) => {
        const { main } = state.selection
        const mistake = state.field(isAsked) && main.empty ? findMistake(state, main.head) : null
        return mistake && draw(mistake)
    },
    provide: field => showTooltip.from(field),
})

// One note at a time: the pointer shows none where the caret shows it, and the pointer's note
// goes when the caret's comes.
const pointerNote = hoverTooltip((view, place) => {
    const mistake = findMistake(view.state, place)
    return mistake && !view.state.field(caretNote) ? draw(mistake) : null
}, { hideOn: transaction => !!transaction.state.field(caretNote) })

const look = EditorView.baseTheme({
    '.cm-mistake': { textDecoration: 'underline wavy #dc2626', textDecorationSkipInk: 'none', textUnderlineOffset: '3px' },
    '.cm-mistake-point': { position: 'relative' },
    '.cm-mistake-point::after': {
        content: '""',
        position: 'absolute',
        bottom: '-2px',
        left: '-3px',
        borderLeft: '4px solid transparent',
        borderRight: '4px solid transparent',
        borderBottom: '5px solid #dc2626',
    },
    '.cm-tooltip.cm-mistake-note, .cm-tooltip-hover .cm-mistake-note': {
        padding: '6px 10px',
        borderLeft: '4px solid #dc2626',
        maxWidth: 'min(22rem, calc(100vw - 16px))',
        whiteSpace: 'pre-wrap',
        fontFamily: 'ui-sans-serif, system-ui, sans-serif',
        fontSize: '13px',
        lineHeight: '1.4',
        color: '#1e293b',
        cursor: 'default',
    },
})

export const mistakeNote: Extension = [
    mistakeField,
    isAsked,
    caretNote,
    pointerNote,
    look,
    // Esc shuts the note of the caret before it does anything else
    keymap.of([{
        key: 'Escape',
        run: view => {
            if (!view.state.field(caretNote)) return false
            view.dispatch({ effects: shutNote.of(null) })
            return true
        },
    }]),
]
