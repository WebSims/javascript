import React, { useRef } from 'react'
import { cn } from '@/lib/utils'
import { Detour, Point, routeArrowHead, routeCallLine } from '@/components/stage/geometry'
import { EASING, TIMING, useFilmParts } from '@/components/stage/motion'
import { FAR_LOOK } from '@/components/stage/sight'
import type { Trace } from '@/components/stage/usePointedLinks'

// The lines on the canvas that show how things belong together.

export type CallLine = {
    id: number
    // From the lower end of the caller's paper, under the call as it is written, to the top of the
    // new card's paper. `rod` is how tall the lower edge of the caller's paper is, with its rod
    // and trim: no code stands there, and the line runs over it.
    from: Point & { rod: number }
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
    // The first part of the line, on the caller's card: from the call itself, as it is written in
    // the code, down to that rod. null while the caller's card is not drawn.
    stem: {
        // just under the call, on the canvas
        top: number
        // how big the caller's card is drawn
        scale: number
    } | null
    // Given while the step on the screen changes the line: it is new, or the tab came or went.
    was: { isNew: boolean, hadTab: boolean } | null
}

type LinesProps = {
    calls: CallLine[]
}

const OVERLAY = 'pointer-events-none absolute left-0 top-0 overflow-visible'
// A line whose call is over fades, and stays readable.
const getOpacity = (line: CallLine) => line.isOver ? 0.6 : 1
// It gets thin too, all the way from the call to its card: a card that made many calls stays easy to read.
const getWidth = (line: CallLine) => line.isOver ? line.width * 0.7 : line.width
// A line that is not drawn yet: its one dash is wholly before its start.
const DASH = { shown: 0, hidden: 1.02 }

const Line: React.FC<{ line: CallLine }> = ({ line }) => {
    const pathRef = useRef<SVGPathElement>(null)
    const headRef = useRef<SVGPathElement>(null)
    const { from, to, drop, via, hasTab, color, width, was } = line
    const route = routeCallLine(from, to, drop, hasTab, width, via)

    useFilmParts(film => {
        if (!was) return
        // A new call: the line runs from the call to the card while the card opens, and the arrow lands.
        if (was.isNew) {
            film.add(pathRef.current, [{ strokeDashoffset: DASH.hidden }, { strokeDashoffset: DASH.shown }], { duration: TIMING.move, easing: EASING.flight })
            film.add(headRef.current, [{ opacity: 0 }, { opacity: 1 }], { at: TIMING.move - 140, duration: 140 })
            return
        }
        // The tab goes: the arrow drops onto the card itself.
        if (was.hadTab !== hasTab) {
            const shift = was.hadTab ? -drop : drop
            film.add(headRef.current, [{ transform: `translateY(${shift}px)` }, { transform: 'translateY(0px)' }], { duration: TIMING.move, easing: 'ease-out' })
        }
    })

    return (
        <g opacity={getOpacity(line)} className='transition-opacity duration-500'>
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

// One line from every call to the place in its caller's code where it was made, with an arrow
// that points at the call's card. What goes into the call went down this line, and its answer
// comes back up along it.
export const CallLines: React.FC<LinesProps> = ({ calls }) => (
    <svg aria-hidden='true' width={1} height={1} className={OVERLAY}>
        {calls.map(line => <Line key={line.id} line={line} />)}
    </svg>
)

const Stem: React.FC<{ line: CallLine, stem: NonNullable<CallLine['stem']> }> = ({ line, stem }) => {
    const partsRef = useRef<SVGGElement>(null)
    const { from, color, was } = line
    // Under the start of the next part no hairline shows. A faded line would show the overlap.
    const overlap = line.isOver ? 0 : line.width / 2

    useFilmParts(film => {
        if (was?.isNew) film.add(partsRef.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 })
    })

    return (
        // Seen from far away, the far look covers the card, and this with it.
        <g data-call-stem={line.id} style={{ opacity: `calc(1 - (${FAR_LOOK.from} - var(--zoom, 1) * ${stem.scale}) * ${FAR_LOOK.rise})` }}>
            <g ref={partsRef}>
                <g opacity={getOpacity(line)} fill='none' stroke={color} strokeWidth={getWidth(line)}>
                    {/* It runs over the code under the call and lets that darker code show through.
                        It goes on into the line over the rod with no seam: square ends, and on the
                        light paper the very color of the line. */}
                    <path d={`M ${from.x} ${stem.top} L ${from.x} ${from.y - from.rod + overlap}`} strokeLinecap='butt' className='mix-blend-darken transition-[stroke-width] duration-500' />
                </g>
            </g>
        </g>
    )
}

// Where each of those lines starts: right under the call as it is written in the caller's code,
// and from there down to the rod of the caller's paper, where the line goes on without a break.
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
// pointed at. White under each line keeps it sharp over the cards.
export const PointedLinks: React.FC<PointedLinksProps> = ({ trace }) => (
    <svg aria-hidden='true' width={1} height={1} className={cn(OVERLAY, 'duration-150 animate-in fade-in')}>
        {trace.rings.map(({ rect, color, scale }, position) => (
            <rect
                key={position}
                data-ring=''
                x={rect.x - 3 * scale}
                y={rect.y - 3 * scale}
                width={rect.width + 6 * scale}
                height={rect.height + 6 * scale}
                rx={9 * scale}
                fill='none'
                stroke={color}
                strokeWidth={3 * scale}
            />
        ))}
        {trace.wires.map(({ ref, path, end, color, scale }) => (
            <g key={ref} data-wire={ref} fill='none' strokeLinecap='round' strokeLinejoin='round'>
                <path d={path} stroke='#ffffff' strokeWidth={6 * scale} />
                <path d={path} stroke={color} strokeWidth={2.75 * scale} />
                <circle cx={end.x} cy={end.y} r={5 * scale} fill={color} stroke='#ffffff' strokeWidth={1.5 * scale} />
            </g>
        ))}
    </svg>
)
