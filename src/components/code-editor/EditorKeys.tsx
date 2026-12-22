import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRightToLineIcon, Redo2Icon, Undo2Icon } from 'lucide-react'
import { StateEffect } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { insertBracket } from '@codemirror/autocomplete'
import { indentMore, redo, undo } from '@codemirror/commands'

type EditorKeysProps = {
    view: EditorView
}

// The signs of code, most used first. A phone keyboard keeps most of them two or three layers
// down: a { is four taps away.
const SIGNS = ['(', ')', '{', '}', '[', ']', '=', '"', "'", ';', '.', ',', '+', '-', '*', '/', '<', '>', '!', '&', '|', '`', '$', ':', '?', '%']

// the height of the row, in px
const ROW = 44
// how long the row stays after the caret left the editor, in ms
const LEAVE_WAIT = 250

// A screen that is used with a finger.
const TOUCH = '(pointer: coarse)'
const onTouchChange = (tell: () => void) => {
    const query = window.matchMedia(TOUCH)
    query.addEventListener('change', tell)
    return () => query.removeEventListener('change', tell)
}
const isTouch = () => window.matchMedia(TOUCH).matches

// The bottom of what the learner sees, in the page: the top of the keyboard while a phone shows
// one. The keyboard of most phones lies over the page; the page is not told to make room.
const readBottom = () => {
    const seen = window.visualViewport
    return seen ? seen.offsetTop + seen.height : window.innerHeight
}

// How much of the window a keyboard on the screen takes, in px. Some browsers make the window
// itself shorter for it, so the tallest window seen at this width is the measure.
let tallest = { width: 0, height: 0 }
const readKeyboard = () => {
    const { innerWidth: width, innerHeight: height } = window
    if (width !== tallest.width) tallest = { width, height }
    else if (height > tallest.height) tallest.height = height
    return tallest.height - readBottom()
}
// less than this is the browser's own bar sliding in or out, not a keyboard
const KEYBOARD_MIN = 120

const BUTTON = 'flex h-9 min-w-9 flex-none items-center justify-center rounded-md bg-white px-2 font-code text-base text-slate-900 shadow-xs active:bg-slate-300 disabled:opacity-40'

// A row of keys over the keyboard of a phone, while the caret is in the editor: undo, redo,
// indent, and the signs of code. It shows on touch screens only, and only while a keyboard is
// on the screen: without one it would lie over the foot of the page.
const EditorKeys = ({ view }: EditorKeysProps) => {
    const hasTouch = useSyncExternalStore(onTouchChange, isTouch, () => false)
    const [isFocused, setIsFocused] = useState(view.hasFocus)
    // where the row's foot goes, while a keyboard is on the screen
    const [bottom, setBottom] = useState<number | null>(null)
    const isShown = hasTouch && isFocused && bottom !== null
    // how much of the editor's foot lies under the row and the keyboard, in px
    const coveredRef = useRef(0)
    const leaveRef = useRef(0)

    useEffect(() => {
        view.dispatch({
            effects: StateEffect.appendConfig.of([
                EditorView.updateListener.of(update => {
                    if (!update.focusChanged) return
                    window.clearTimeout(leaveRef.current)
                    if (update.view.hasFocus) setIsFocused(true)
                    // The row waits a moment before it goes: where a press on a key takes the
                    // caret out of the editor, the key still gets its press and puts it back.
                    else leaveRef.current = window.setTimeout(() => setIsFocused(false), LEAVE_WAIT)
                }),
                // The caret stays above the row, and the last lines can be scrolled up to there.
                EditorView.scrollMargins.of(() => ({ bottom: coveredRef.current })),
                EditorView.contentAttributes.of(() => coveredRef.current > 0 ? { style: `padding-bottom: ${coveredRef.current + 12}px` } : null),
            ]),
        })
        return () => window.clearTimeout(leaveRef.current)
    }, [view])

    // The row follows the keyboard: it comes with it, sits on top of it, and goes with it.
    const isWatching = hasTouch && isFocused
    useEffect(() => {
        const cover = (covered: number) => {
            if (covered === coveredRef.current) return
            coveredRef.current = covered
            // the editor reads the new room, and brings the caret back into view
            view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: 'nearest' }) })
        }
        const place = () => {
            const next = isWatching && readKeyboard() >= KEYBOARD_MIN ? readBottom() : null
            setBottom(next)
            cover(next === null ? 0 : Math.max(0, Math.round(view.scrollDOM.getBoundingClientRect().bottom - (next - ROW))))
        }
        place()
        if (!isWatching) return
        const seen = window.visualViewport
        seen?.addEventListener('resize', place)
        seen?.addEventListener('scroll', place)
        window.addEventListener('resize', place)
        return () => {
            seen?.removeEventListener('resize', place)
            seen?.removeEventListener('scroll', place)
            window.removeEventListener('resize', place)
        }
    }, [view, isWatching])

    if (!isShown) return null

    // A sign goes in as if it was typed: a bracket brings its partner, and the list of names
    // opens after a dot.
    const type = (sign: string) => {
        const paired = insertBracket(view.state, sign)
        if (paired) view.dispatch(paired)
        else view.dispatch(view.state.replaceSelection(sign), { userEvent: 'input.type', scrollIntoView: true })
        view.focus()
    }
    const press = (act: (view: EditorView) => boolean) => () => {
        act(view)
        view.focus()
    }

    // A press on the row leaves the caret in the editor: the keyboard stays open.
    const keepFocus = (event: React.SyntheticEvent) => event.preventDefault()

    return createPortal(
        <div
            role='toolbar'
            aria-label='Keys for code'
            onPointerDown={keepFocus}
            onMouseDown={keepFocus}
            style={{ top: bottom - ROW, height: ROW }}
            className='fixed left-0 z-50 flex w-full touch-pan-x select-none items-center gap-1 overflow-x-auto border-t border-slate-300 bg-slate-200 px-1.5 [scrollbar-width:none]'
        >
            <button type='button' tabIndex={-1} aria-label='Undo' className={BUTTON} onClick={press(undo)}>
                <Undo2Icon aria-hidden='true' className='h-4 w-4' />
            </button>
            <button type='button' tabIndex={-1} aria-label='Redo' className={BUTTON} onClick={press(redo)}>
                <Redo2Icon aria-hidden='true' className='h-4 w-4' />
            </button>
            <button type='button' tabIndex={-1} aria-label='Indent' className={BUTTON} onClick={press(indentMore)}>
                <ArrowRightToLineIcon aria-hidden='true' className='h-4 w-4' />
            </button>
            {SIGNS.map(sign => (
                <button key={sign} type='button' tabIndex={-1} aria-label={`Type ${sign}`} className={BUTTON} onClick={() => type(sign)}>
                    {sign}
                </button>
            ))}
        </div>,
        document.body,
    )
}

export default EditorKeys
