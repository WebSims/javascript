import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { StateEffect } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { useCodeLink } from '@/hooks/useCodeLink'
import { useLevel } from '@/hooks/useLevel'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import GlideBox from '@/components/motion/GlideBox'
import Tag from '@/components/code-view/Tag'
import { getTone } from '@/components/code-view/tones'
import { isUnder } from '@/components/code-view/marks'
import type { Range } from '@/components/code-view/source'
import { findOperands, findPlace, readOutline, toShownPart, type Outline } from '@/components/code-view/outline'
import { cn } from '@/lib/utils'
import { boxes, getBoxes, setOutline } from './boxes'
import { byProgram } from './editorSetup'
import { holds, readFrames, toBox, toPath, type Frame } from './frames'
import { SLIDE, slideTo } from './slide'

type EditorBoxesProps = {
    view: EditorView
}

// How long the typing must rest before the boxes are drawn anew. Until then they move along with
// their letters, so nothing jumps under the learner's hands.
const TYPING_REST = 450
// How long the caret must rest before the cheat sheet follows it, so fast typing does not flicker.
const CARET_REST = 120
// How long the mouse stays on the code before a part lights up, so crossing it changes nothing.
const POINT_REST = 90
// How long a part stays lit after the mouse has left it, so the code does not flash while the
// mouse goes on to the next one.
const LET_GO = 160
// How far the mouse moves, after a key or a press, before it points again.
const WAKE = 12
// The room that the name below a part needs.
const TAG_ROOM = 16
const BODY_ROOM = 6

type Lit = {
    frame: Frame
    operands: Frame[]
    // how far the name moves up to stay in view
    lift: number
}

type Layout = {
    // the boxes of more than one line
    long: { index: number, isCall: boolean, frame: Frame }[]
    // every part of the kind that is pointed at in the cheat sheet
    washes: Frame[]
    lit: Lit | null
}

const EMPTY: Layout = { long: [], washes: [], lit: null }

const Shape = ({ frame, className, ...rest }: { frame: Frame, className: string }) => {
    const { left, top, width, height } = toBox(frame)
    return (
        <svg {...rest} width={width} height={height} className={cn('pointer-events-none absolute', className)} style={{ left, top }}>
            <path d={toPath(frame)} />
        </svg>
    )
}

// Makes the editor show the parts of the code right on the text. The part under the mouse lights
// up with its name below it, and the cheat sheet goes to its entry. Around the signs of a part
// that has others in it, like an operator, the code goes soft. Pointing at an entry there lights every part of that kind here. A key or a press
// ends the light, so the code is sharp while the learner works on it.
const EditorBoxes = ({ view }: EditorBoxesProps) => {
    const { astOfCode, astError, files, activeFile } = useSimulatorStore()
    const { spot, pick, setHover, endHover, pickByCaret, setParts } = useCodeLink()
    const { level } = useLevel()
    const code = files[activeFile] ?? ''

    // The parts of the last code without a mistake.
    const fresh = useMemo(() => (astOfCode ? readOutline(astOfCode, code) : null), [astOfCode, code])
    const [outline, setLastOutline] = useState<Outline | null>(null)
    if (fresh && fresh !== outline) setLastOutline(fresh)
    useEffect(() => {
        if (!outline) return
        setParts(outline.parts.filter(part => part.isCounted).map(({ id, type, range }) => ({ id: id as string, type, range })))
    }, [outline, setParts])

    // the part under the mouse, as its place in the outline that is drawn
    const [pointed, setPointed] = useState<number | null>(null)
    const pointedRef = useRef(pointed)
    const [layout, setLayout] = useState<Layout>(EMPTY)
    const layoutRef = useRef(layout)
    const [layer] = useState(() => {
        const element = document.createElement('div')
        element.className = 'absolute left-0 top-0 h-0 w-0'
        element.setAttribute('aria-hidden', 'true')
        return element
    })

    // What the listeners of the editor, added once, need of the newest render.
    const now = useRef({ outline, hasMistake: !!astError })
    useEffect(() => { now.current = { outline, hasMistake: !!astError } })
    const lastTyped = useRef(0)
    // true after a change by the learner's own hand: its boxes slide in. A program that is opened
    // is there at once.
    const isTyped = useRef(false)
    const slideEnd = useRef(0)
    const stopSlide = useRef<(() => void) | null>(null)
    // the boxes of more than one line, on their way to a new place
    const [sliding, setSliding] = useState<Map<number, Frame> | null>(null)

    const point = useCallback((index: number | null) => {
        if (pointedRef.current === index) return
        pointedRef.current = index
        setPointed(index)
    }, [])

    // The part the caret stands in, for the cheat sheet. With a mistake in the code it is none.
    const readCaret = useCallback(() => {
        const drawn = getBoxes(view.state)
        if (!drawn || drawn.since || !view.hasFocus) return
        const { from, to } = view.state.selection.main
        const index = toShownPart(drawn.outline, findPlace(drawn.outline, [from, to]))
        const part = index === null ? null : drawn.outline.parts[index]
        pickByCaret(part && { range: part.range, type: part.type, id: part.entry, label: '' })
    }, [view, pickByCaret])

    // Draws the newest parts, if they are of the text that is there.
    const drawNow = useCallback(() => {
        const { outline } = now.current
        const drawn = getBoxes(view.state)
        if (!outline || (drawn?.outline === outline && !drawn.since) || view.state.doc.toString() !== outline.code) return
        point(null)
        const draw = () => view.dispatch({ effects: setOutline.of(outline) })
        if (isTyped.current) {
            const stopLast = stopSlide.current
            stopSlide.current = slideTo(view, {
                outline,
                layer,
                draw: () => {
                    // one that is still under way goes on from where it is
                    stopLast?.()
                    draw()
                },
                readLong: () => {
                    const frames = readFrames(view)
                    return frames.readLong().map(index => ({ index, frame: frames.read(index) as Frame }))
                },
                onLong: setSliding,
            })
            if (stopSlide.current) slideEnd.current = performance.now() + SLIDE
        } else draw()
        readCaret()
    }, [view, layer, point, readCaret])

    // What stands where. It is read after the editor has laid out its lines.
    const spotId = spot?.from === 'sheet' ? spot.id : null
    // a finger can't point, so there the part the caret was put on lights up
    const [isTouch] = useState(() => !window.matchMedia('(hover: hover)').matches)
    const tapped = isTouch && pick?.from === 'editor' && !astError ? pick : null
    const asked = useRef({ spotId, tapped })
    const measure = useCallback(() => {
        view.requestMeasure({
            key: layer,
            read: (): Layout => {
                const drawn = getBoxes(view.state)
                if (!drawn) return EMPTY
                const { outline } = drawn
                const frames = readFrames(view)
                const { spotId, tapped } = asked.current
                const at = pointedRef.current ?? (tapped ? toShownPart(outline, findPlace(outline, tapped.range)) : null)
                const frame = at === null || drawn.since ? null : frames.readLight(at)
                // the statements of a { } stop short of the edge of the part around them
                const readBody = (body: Range) => {
                    const inside = frame && frames.readBody(body)
                    return inside && { ...inside, right: Math.min(inside.right, frame.right - BODY_ROOM) }
                }
                const inView = view.scrollDOM.scrollTop + view.scrollDOM.clientHeight - TAG_ROOM
                return {
                    long: frames.readLong().map(index => ({ index, isCall: outline.parts[index].look === 'call', frame: frames.read(index) as Frame })),
                    washes: spotId === null || drawn.since ? [] : outline.parts
                        .map((part, index) => (part.isCounted && isUnder(part.id as string, spotId) ? frames.readLight(index) : null))
                        .filter(frame => frame !== null),
                    lit: at !== null && frame ? {
                        frame,
                        operands: findOperands(outline, at).map(operand => (typeof operand === 'number' ? frames.read(operand) : readBody(operand))).filter(frame => frame !== null),
                        lift: Math.min(frame.bottom - frame.top, Math.max(0, frame.bottom - inView)),
                    } : null,
                }
            },
            write: next => {
                if (JSON.stringify(next) === JSON.stringify(layoutRef.current)) return
                layoutRef.current = next
                setLayout(next)
            },
        })
    }, [view, layer])

    useEffect(() => {
        asked.current = { spotId, tapped }
        measure()
    }, [measure, spotId, tapped, pointed])
    // what was read while the text was on its way is read again where it stays
    useEffect(() => {
        if (!sliding) measure()
    }, [sliding, measure])

    // Set up once: the boxes, their layer behind the text, and what the learner does.
    useEffect(() => {
        const { scrollDOM } = view
        scrollDOM.append(layer)
        let caretTimer: ReturnType<typeof setTimeout> | undefined
        let pointTimer: ReturnType<typeof setTimeout> | undefined
        let drawTimer: ReturnType<typeof setTimeout> | undefined
        // where the mouse was at the last key or press: it points again once it has left there
        let resting: { x: number, y: number } | null = null
        let mouse = { x: 0, y: 0 }

        const rest = () => {
            clearTimeout(pointTimer)
            resting = mouse
            point(null)
        }
        const findPointed = (event: PointerEvent) => {
            const drawn = getBoxes(view.state)
            if (!drawn) return null
            const piece = (event.target as HTMLElement).closest?.<HTMLElement>('[data-part]')
            if (piece) return toShownPart(drawn.outline, Number(piece.dataset.part))
            // beside the text of a line: the smallest long box that goes on there
            const origin = scrollDOM.getBoundingClientRect()
            const x = event.clientX - origin.left + scrollDOM.scrollLeft
            const y = event.clientY - origin.top + scrollDOM.scrollTop
            return layoutRef.current.long.filter(({ frame }) => holds(frame, x, y)).map(({ index }) => index).sort((a, b) => b - a)[0] ?? null
        }
        const handleMove = (event: PointerEvent) => {
            if (event.pointerType === 'touch') return
            mouse = { x: event.clientX, y: event.clientY }
            if (event.buttons !== 0) return rest()
            if (resting && Math.hypot(mouse.x - resting.x, mouse.y - resting.y) < WAKE) return
            resting = null
            clearTimeout(pointTimer)
            // half-written code has no parts to point at
            if (now.current.hasMistake) return point(null)
            // pointing is a wish to see the parts: they are drawn without waiting any longer
            drawNow()
            if (getBoxes(view.state)?.since) return point(null)
            const index = findPointed(event)
            if (index === pointedRef.current) return
            if (index === null) pointTimer = setTimeout(() => point(null), LET_GO)
            else if (pointedRef.current !== null) point(index)
            else pointTimer = setTimeout(() => point(index), Math.max(POINT_REST, slideEnd.current - performance.now() + 30))
        }
        const handleLeave = () => {
            clearTimeout(pointTimer)
            point(null)
        }
        scrollDOM.addEventListener('pointermove', handleMove)
        scrollDOM.addEventListener('pointerdown', rest)
        scrollDOM.addEventListener('pointerleave', handleLeave)
        scrollDOM.addEventListener('scroll', measure, { passive: true })

        view.dispatch({
            effects: StateEffect.appendConfig.of([
                boxes,
                EditorView.updateListener.of(update => {
                    if (update.docChanged || update.geometryChanged || update.viewportChanged || update.transactions.some(transaction => transaction.effects.some(effect => effect.is(setOutline)))) measure()
                    const isByProgram = update.transactions.some(transaction => transaction.annotation(byProgram))
                    if (update.docChanged) {
                        rest()
                        isTyped.current = !isByProgram
                        if (!isByProgram) lastTyped.current = performance.now()
                        // The parts of this text can be known already: they were read before it was
                        // put here, or a change was undone.
                        clearTimeout(drawTimer)
                        drawTimer = setTimeout(drawNow, isByProgram ? 0 : TYPING_REST)
                    }
                    if (update.focusChanged && !update.view.hasFocus) {
                        clearTimeout(caretTimer)
                        pickByCaret(null)
                        return
                    }
                    if (!update.view.hasFocus || isByProgram || !(update.selectionSet || update.focusChanged)) return
                    clearTimeout(caretTimer)
                    caretTimer = setTimeout(readCaret, CARET_REST)
                }),
            ]),
        })
        return () => {
            clearTimeout(caretTimer)
            clearTimeout(pointTimer)
            clearTimeout(drawTimer)
            stopSlide.current?.()
            scrollDOM.removeEventListener('pointermove', handleMove)
            scrollDOM.removeEventListener('pointerdown', rest)
            scrollDOM.removeEventListener('pointerleave', handleLeave)
            scrollDOM.removeEventListener('scroll', measure)
            layer.remove()
        }
    }, [view, layer, measure, point, drawNow, readCaret, pickByCaret])

    // New parts are drawn at once for a program that was opened, and when the typing rests for
    // one that is being written.
    useEffect(() => {
        if (!outline) return
        const wait = lastTyped.current + TYPING_REST - performance.now()
        if (wait <= 0 || lastTyped.current === 0) {
            drawNow()
            return
        }
        const timer = setTimeout(drawNow, wait)
        return () => clearTimeout(timer)
    }, [outline, drawNow])

    // With a mistake in the code there is no part for the caret to stand in.
    useEffect(() => {
        if (!astError) return
        point(null)
        pickByCaret(null)
    }, [astError, point, pickByCaret])

    // Tell the cheat sheet which part is under the mouse.
    const part = pointed === null ? null : getBoxes(view.state)?.outline.parts[pointed] ?? null
    useEffect(() => {
        if (!part) return
        setHover({ range: part.range, type: part.type, id: part.entry, label: part.label[level], from: 'code' })
        return () => endHover('code')
    }, [part, level, setHover, endHover])

    const { long, washes, lit } = layout
    const [lastLit, setLastLit] = useState<{ id: string | null, label: string } | null>(null)
    const litPart = part ?? (tapped && getBoxes(view.state)?.outline.parts.find(({ type, range }) => type === tapped.type && range[0] === tapped.range[0] && range[1] === tapped.range[1])) ?? null
    const litName = litPart && { id: litPart.entry, label: litPart.label[level] }
    if (litName && (litName.id !== lastLit?.id || litName.label !== lastLit.label)) setLastLit(litName)
    const name = litName ?? lastLit
    const shown = litName && lit

    return createPortal(
        <>
            {/* Only the signs of the part under the mouse stay sharp. A name or a value has nothing
                in it to tell apart, so there the code stays as it is. As a rule of its own, it never
                touches the elements of the text, which belong to the editor. */}
            {part && part.look !== 'leaf' && <style>{`.cm-content [data-sign]:not([data-sign="${pointed}"]) { filter: var(--code-soft); }`}</style>}
            {long.map(({ index, isCall, frame }, place) => (
                <Shape key={place} data-long='' frame={sliding?.get(index) ?? frame} className={cn('-z-20 animate-in fade-in duration-250 motion-reduce:animate-none', isCall ? 'fill-teal-500/12' : 'fill-slate-500/8')} />
            ))}
            {washes.map(frame => (
                <Shape key={toPath(frame) + frame.left + frame.top} data-wash='' frame={frame} className={cn('-z-10 animate-in fade-in duration-150 motion-reduce:animate-none', getTone(spotId).washFill)} />
            ))}
            {shown && shown.operands.map(frame => (
                <Shape key={toPath(frame) + frame.left + frame.top} data-operand='' frame={frame} className={cn('-z-10 animate-in fade-in duration-150 motion-reduce:animate-none', getTone(name?.id).washFill)} />
            ))}
            <GlideBox box={shown ? toBox(shown.frame) : null} className={cn('-z-10 rounded-lg transition-colors duration-200', !(lit?.frame.start || lit?.frame.end) && getTone(name?.id).wash)}>
                {(lit?.frame.start || lit?.frame.end) && (
                    <svg width='100%' height='100%' className={cn('absolute inset-0', getTone(name?.id).washFill)}><path d={toPath(lit.frame)} /></svg>
                )}
            </GlideBox>
            <GlideBox box={shown ? toBox(shown.frame) : null} className='z-10'>
                {name && <Tag label={name.label} id={name.id} lift={lit?.lift} />}
            </GlideBox>
        </>,
        layer,
    )
}

export default EditorBoxes
