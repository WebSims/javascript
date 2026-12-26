import { useEffect } from 'react'
import { EditorSelection, StateEffect, StateField, type EditorState } from '@codemirror/state'
import { Decoration, EditorView, WidgetType, type DecorationSet } from '@codemirror/view'
import { STARTER_CHANGE } from '@/configs/starter'
import { byProgram } from './editorSetup'

type EditorInviteProps = {
    view: EditorView
}

const element = (tag: string, className: string, text = '') => {
    const made = document.createElement(tag)
    made.className = className
    made.textContent = text
    return made
}

// The words that the smallest phones have no room for beside the number.
const ROOMY = 'max-[379px]:hidden'

const findPlace = (state: EditorState) => {
    const from = state.doc.line(STARTER_CHANGE.line).from + STARTER_CHANGE.column - 1
    return { from, to: from + STARTER_CHANGE.from.length }
}

// The words beside the number, in the look of the bubble that says how to start the player. They
// stand on the first two lines of the code, to the right of them. A press selects the number, so
// that typing replaces it.
class InviteBubble extends WidgetType {
    eq() {
        return true
    }

    toDOM(view: EditorView) {
        const place = element('span', 'relative')
        const bubble = element('button', 'absolute -top-1.5 left-4 z-10 w-max rounded-lg bg-slate-900 px-3 py-1.5 text-left font-sans text-[13px] leading-[18px] text-white shadow-lg animate-in fade-in slide-in-from-left-2 duration-300 motion-reduce:animate-none') as HTMLButtonElement
        bubble.type = 'button'
        const change = element('strong', 'block font-semibold')
        change.append(element('span', ROOMY, 'Your turn. '), `Make it ${STARTER_CHANGE.to}.`)
        bubble.append(
            element('span', 'absolute right-full top-2.5 h-0 w-0 border-y-[6px] border-r-[7px] border-y-transparent border-r-slate-900'),
            change,
            element('span', `block ${ROOMY}`, `What will ${STARTER_CHANGE.name} hold then?`),
        )
        bubble.addEventListener('mousedown', event => event.preventDefault())
        bubble.addEventListener('click', () => {
            const { from, to } = findPlace(view.state)
            view.dispatch({ selection: EditorSelection.single(from, to), annotations: byProgram.of(true) })
            view.focus()
        })
        place.append(bubble)
        return place
    }

    // the editor leaves a press on the bubble alone
    ignoreEvent() {
        return true
    }
}

const numberMark = Decoration.mark({ class: 'rounded-sm bg-amber-200 animate-call [--call:var(--color-amber-500)] motion-reduce:animate-none' })
const bubble = Decoration.widget({ widget: new InviteBubble(), side: 1 })

const setInvite = StateEffect.define<boolean>()
const inviteField = StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update: (shown, { state, docChanged, effects }) => {
        const next = effects.find(effect => effect.is(setInvite))
        if (next?.value) {
            const { from, to } = findPlace(state)
            return Decoration.set([numberMark.range(from, to), bubble.range(to)])
        }
        // the first change is the answer to it
        return next || docChanged ? Decoration.none : shown
    },
    provide: field => EditorView.decorations.from(field),
})

// What a newcomer finds when they come back to the starter program after their first run: one
// small change to make, right at the number, and a guess to take along. Watching is the start; a
// learner who changes the code and sees their guess come true, or not, has begun to write.
// Draws nothing itself.
const EditorInvite = ({ view }: EditorInviteProps) => {
    useEffect(() => {
        if (!view.state.field(inviteField, false)) view.dispatch({ effects: StateEffect.appendConfig.of(inviteField) })
        view.dispatch({ effects: setInvite.of(true) })
        return () => view.dispatch({ effects: setInvite.of(false) })
    }, [view])

    return null
}

export default EditorInvite
