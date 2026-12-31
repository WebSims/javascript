import React, { useRef } from 'react'
import { cn } from '@/lib/utils'
import { Detour, Point, routeArrowHead, routeCallLine } from '@/components/stage/geometry'
import { COPY, EASING, Film, LEAD, TIMING, useFilmParts, useStageMotion } from '@/components/stage/motion'
import { FAR_LOOK } from '@/components/stage/sight'
import type { Trace } from '@/components/stage/usePointedLinks'

// The lines on the canvas that show how things belong together.

export type CallLine = {
    id: number
    // From the lower end of the caller's card, under the call as it is written, to the top of the
    // new card. `foot` is how tall the lower edge of the caller's card is: no code stands there,
    // and the line runs over it.
    from: Point & { foot: number }
    to: Point
    // the room the tab takes on top of the new card: the line comes in straight there
    drop: number
    // the gaps the line goes through, when rows of other calls stand in between
    via: Detour[]
    // true while the caller's line stands on that tab: the arrow then points at the tab
    hasTab: boolean
    color: string
    width: number
    isOver: boolean
    // true while the call's card is pointed at
    isPointed: boolean
    // The step on the screen ends the call: its line goes once the answer has gone up along it.
    isLeaving: boolean
    // The answer of the call flies in this step, in a tube along this line: until it has landed,
    // the tube stands in the place of the line.
    isAnswering: boolean
    // The first part of the line, on the caller's card: from the call itself, as it is written in
    // the code, down to its lower edge. null while the caller's card is not drawn.
    stem: {
        // just under the call, on the canvas
        top: number
        // how big the caller's card is drawn
        scale: number
    } | null
    // Given while the step on the screen changes the line: it is new, or the tab came or went.
    // `at`: when a new one is drawn, in milliseconds after the start of the film.
    was: { isNew: boolean, hadTab: boolean, at: number } | null
}

type LinesProps = {
    calls: CallLine[]
}

const OVERLAY = 'pointer-events-none absolute left-0 top-0 overflow-visible'
// The line of a call that is over is pale, until its card is pointed at.
const getOpacity = (line: CallLine) => line.isLeaving ? 0 : line.isOver && !line.isPointed ? 0.6 : 1
// It gets thin too, all the way from the call to its card: a card that made many calls stays easy to read.
const getWidth = (line: CallLine) => line.isOver ? line.width * 0.7 : line.width
// How long a line that leaves takes to fade.
const LEAVE = 200
// and its arrow, when an answer comes the other way
const HEAD_LEAVE = 50
// A line that is not drawn yet: its one dash is wholly before its start.
const DASH = { shown: 0, hidden: 1.02 }

// The tube of an answer stands in the place of something until the answer lands. That is `gone`
// after so many milliseconds, and comes back, as pale as it is then, when the tube goes.
const hideForTube = (film: Film, element: Element | null, land: number, gone: number, opacity: number) => {
    const duration = land + LEAVE
    film.add(element, [{ opacity: 1 }, { opacity: 0, offset: gone / duration }, { opacity: 0, offset: land / duration }, { opacity }], { duration })
}

// Fades a line out: at once when the tube of an answer takes its place, else when what flies in
// the step has landed. A line that stays comes back after the tube.
const useLineLeaving = (ref: React.RefObject<SVGGElement | null>, line: CallLine) => {
    const { land } = useStageMotion()
    useFilmParts(film => {
        if (line.isAnswering) hideForTube(film, ref.current, land, land * LEAD, getOpacity(line))
        else if (line.isLeaving) film.add(ref.current, [{ opacity: 1 }, { opacity: 0 }], { at: land, duration: LEAVE })
    })
}

const Line: React.FC<{ line: CallLine }> = ({ line }) => {
    const groupRef = useRef<SVGGElement>(null)
    const pathRef = useRef<SVGPathElement>(null)
    const headRef = useRef<SVGPathElement>(null)
    const { from, to, drop, via, hasTab, color, width, was } = line
    const { land } = useStageMotion()
    const route = routeCallLine(from, to, drop, hasTab, width, via)

    useLineLeaving(groupRef, line)
    useFilmParts(film => {
        // The arrow points down, and the answer goes up: it is gone before the tube is there.
        if (line.isAnswering) hideForTube(film, headRef.current, land, HEAD_LEAVE, 1)
        if (!was) return
        // A new call: the line runs from the call to the card while the card opens, and the arrow
        // lands. A card that comes out of its scroll is in its place first.
        if (was.isNew) {
            const duration = was.at > 0 ? COPY.link : TIMING.move
            film.add(pathRef.current, [{ strokeDashoffset: DASH.hidden }, { strokeDashoffset: DASH.shown }], { at: was.at, duration, easing: EASING.flight })
            film.add(headRef.current, [{ opacity: 0 }, { opacity: 1 }], { at: was.at + duration - 140, duration: 140 })
            return
        }
        // The tab goes: the arrow drops onto the card itself.
        if (was.hadTab !== hasTab) {
            const shift = was.hadTab ? -drop : drop
            film.add(headRef.current, [{ transform: `translateY(${shift}px)` }, { transform: 'translateY(0px)' }], { duration: TIMING.move, easing: 'ease-out' })
        }
    })

    return (
        <g ref={groupRef} opacity={getOpacity(line)}>
            <path
                ref={pathRef}
                data-call-line={line.id}
                d={route.path}
                fill='none'
                stroke={color}
                strokeWidth={getWidth(line)}
                strokeLinecap='butt'
                className='transition-[stroke-width] duration-500'
                pathLength={1}
                strokeDasharray='1 3'
            />
            <path
                ref={headRef}
                data-call-head={line.id}
                d={routeArrowHead(route.tip, width)}
                fill={color}
            />
        </g>
    )
}

// One line from a call to the place in its caller's code where it was made, with an arrow that
// points at the call's card. What goes into the call went down this line, and its answer
// comes back up along it.
export const CallLines: React.FC<LinesProps> = ({ calls }) => (
    <svg aria-hidden='true' width={1} height={1} className={OVERLAY}>
        {calls.map(line => <Line key={line.id} line={line} />)}
    </svg>
)

const Stem: React.FC<{ line: CallLine, stem: NonNullable<CallLine['stem']> }> = ({ line, stem }) => {
    const partsRef = useRef<SVGGElement>(null)
    const groupRef = useRef<SVGGElement>(null)
    const { from, color, was } = line
    // Under the start of the next part no hairline shows. A faded line would show the overlap.
    const overlap = line.isOver ? 0 : line.width / 2

    useLineLeaving(groupRef, line)
    useFilmParts(film => {
        if (was?.isNew) film.add(partsRef.current, [{ opacity: 0 }, { opacity: 1 }], { at: was.at, duration: 160 })
    })

    return (
        // Seen from far away, the far look covers the card, and this with it.
        <g data-call-stem={line.id} style={{ opacity: `calc(1 - (${FAR_LOOK.from} - var(--zoom, 1) * ${stem.scale}) * ${FAR_LOOK.rise})` }}>
            <g ref={partsRef}>
                <g ref={groupRef} opacity={getOpacity(line)} fill='none' stroke={color} strokeWidth={getWidth(line)}>
                    {/* It runs over the code under the call and lets that darker code show through.
                        It goes on into the line over the lower edge with no seam: square ends, and on
                        the white card the very color of the line. */}
                    <path d={`M ${from.x} ${stem.top} L ${from.x} ${from.y - from.foot + overlap}`} strokeLinecap='butt' className='mix-blend-darken transition-[stroke-width] duration-500' />
                </g>
            </g>
        </g>
    )
}

// Where each of those lines starts: right under the call as it is written in the caller's code,
// and from there down to the lower edge of the caller's card, where the line goes on without a break.
// Drawn over the cards.
export const CallStems: React.FC<LinesProps> = ({ calls }) => (
    <svg aria-hidden='true' width={1} height={1} className={OVERLAY}>
        {calls.map(line => line.stem && <Stem key={line.id} line={line} stem={line.stem} />)}
    </svg>
)

type PointedLinksProps = {
    trace: Trace
}

// What the pointer is on, shown until it leaves: a line from a link to the one object it leads
// to, and for a row of an object the whole way there. Nothing of this is drawn while nothing is
// pointed at. What the lines connect lights up by itself: there is no frame around it.
// White under each line keeps it sharp over the cards.
export const PointedLinks: React.FC<PointedLinksProps> = ({ trace }) => (
    <svg aria-hidden='true' width={1} height={1} className={cn(OVERLAY, 'duration-150 animate-in fade-in')}>
        {trace.wires.map(({ ref, path, end, color, scale }) => (
            <g key={ref} data-wire={ref} fill='none' strokeLinecap='round' strokeLinejoin='round'>
                <path d={path} stroke='#ffffff' strokeWidth={6 * scale} />
                <path d={path} stroke={color} strokeWidth={2.75 * scale} />
                <circle cx={end.x} cy={end.y} r={5 * scale} fill={color} stroke='#ffffff' strokeWidth={1.5 * scale} />
            </g>
        ))}
    </svg>
)
