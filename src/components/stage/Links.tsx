import React, { useRef } from 'react'
import { Detour, Point, Wire, routeArrowHead, routeCallLine } from '@/components/stage/geometry'
import { EASING, TIMING, useFilmParts } from '@/components/stage/motion'
import { FAR_LOOK } from '@/components/stage/sight'
import { getWireOpacity } from '@/components/stage/wires'

// The lines on the canvas that show how things belong together.

export type CallLine = {
    id: number
    // from the edge of the caller's card, under the call as it is written, to the top of the new card
    from: Point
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
    // the code, down to `from`. null while the caller's card is not drawn.
    stem: {
        // just under the call, on the canvas
        top: number
        // how wide the call is written
        span: number
        // how big the caller's card is drawn
        scale: number
    } | null
    // Given while the step on the screen changes the line: it is new, or the tab came or went.
    was: { isNew: boolean, hadTab: boolean } | null
}

export type ObjectWire = Wire & {
    key: string
    color: string
    width: number
    // the object it leads to
    ref: number
    // the object it starts on, when it starts on a row of an object and not on a variable
    fromRef?: number
    // The step uses this link: it reads or changes the variable or the row the wire starts on.
    isLit: boolean
}

type LinesProps = {
    calls: CallLine[]
}

const OVERLAY = 'pointer-events-none absolute left-0 top-0 overflow-visible'
// A line whose call is over fades, and stays readable.
const getOpacity = (line: CallLine) => line.isOver ? 0.45 : 1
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
                strokeWidth={width}
                strokeLinecap='round'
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
    // Once the call is over this part gets thin: a card that made many calls stays easy to read.
    const width = line.isOver ? line.width * 0.5 : line.width

    useFilmParts(film => {
        if (was?.isNew) film.add(partsRef.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 })
    })

    return (
        // Seen from far away, the far look covers the card, and this with it.
        <g data-call-stem={line.id} style={{ opacity: `calc(1 - (${FAR_LOOK.from} - var(--zoom, 1) * ${stem.scale}) * ${FAR_LOOK.rise})` }}>
            <g ref={partsRef}>
                <g opacity={getOpacity(line)} fill='none' stroke={color} strokeWidth={width} strokeLinecap='round'>
                    {/* It runs over the code under the call, and lets that code show through. */}
                    <path d={`M ${from.x} ${stem.top} L ${from.x} ${from.y}`} opacity={0.6} className='mix-blend-multiply' />
                    <path
                        data-call-foot=''
                        d={`M ${from.x - stem.span / 2} ${stem.top} L ${from.x + stem.span / 2} ${stem.top}`}
                        className='origin-center [transform-box:fill-box]'
                    />
                    <circle cx={from.x} cy={from.y} r={line.width * 1.4} fill='white' strokeWidth={line.width * 0.8} />
                </g>
            </g>
        </g>
    )
}

// Where each of those lines starts: a bar under the call as it is written in the caller's code,
// and from there down to the edge of the caller's card, where the line leaves it. Drawn over the
// cards.
export const CallStems: React.FC<LinesProps> = ({ calls }) => (
    <svg aria-hidden='true' width={1} height={1} className={OVERLAY}>
        {calls.map(line => line.stem && <Stem key={line.id} line={line} stem={line.stem} />)}
    </svg>
)

type WiresProps = {
    wires: ObjectWire[]
    // the object the pointer is on, or on a link to
    pointed: number | null
}

// A wire in use: fully drawn and a little thicker.
const LIT_WIRE = { opacity: 1, widen: 1.3 }

// One wire from every value that links to an object, to that object. Two names that share one
// object show as two wires that end on the same card. How a wire runs: see routeWire.
// The wires of the link the step uses are drawn strong, and so are the wires of the object the
// pointer is on. They lie on top of the others.
export const ObjectWires: React.FC<WiresProps> = ({ wires, pointed }) => {
    const calm = getWireOpacity(wires.length)
    const drawn = wires.map(wire => ({ ...wire, isLit: wire.isLit || (pointed !== null && (wire.ref === pointed || wire.fromRef === pointed)) }))
    return (
        <svg aria-hidden='true' width={1} height={1} className={OVERLAY}>
            {[...drawn.filter(wire => !wire.isLit), ...drawn.filter(wire => wire.isLit)].map(wire => {
                const width = wire.isLit ? wire.width * LIT_WIRE.widen : wire.width
                return (
                    <g key={wire.key} data-wire={wire.ref} {...(wire.isLit ? { 'data-lit': '' } : {})} opacity={wire.isLit ? LIT_WIRE.opacity : calm} className='transition-opacity duration-200'>
                        <path d={wire.path} fill='none' stroke={wire.color} strokeWidth={width} strokeLinecap='round' strokeLinejoin='round' />
                        <circle cx={wire.end.x} cy={wire.end.y} r={width * 2} fill={wire.color} />
                    </g>
                )
            })}
        </svg>
    )
}
