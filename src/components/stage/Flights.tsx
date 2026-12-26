import React, { useRef } from 'react'
import { cn } from '@/lib/utils'
import { Flight } from '@/core/stepViews'
import { Point, clamp, fitValue } from '@/components/stage/geometry'
import { TRAIL_COLORS, TYPE_LOOKS } from '@/components/stage/colors'
import { EASING, Film, LEAD, TIMING, useFilmParts, useStageMotion } from '@/components/stage/motion'
import { isGhost } from '@/components/stage/faces'
import Token, { TokenText } from '@/components/stage/Token'
import { TILE } from '@/components/stage/ValueTile'

// The middle of something on the canvas, with its size there and how big its card is drawn.
export type Spot = Point & { width: number, height: number, scale: number }

// The way one value takes in this step, on the canvas: from where it is, to where it is needed.
export type Route = {
    flight: Flight
    from: Spot
    to: Spot
    // the whole way, from the middle of the source to the middle of the target
    path: string
    // For an answer that goes back to its caller: the way up the line of the call. The tube it
    // goes through is exactly this.
    tube?: string
}

// Every effect here is a part of the step's film: its keyframes go from how the canvas looks
// before the step to how it looks after, and nothing moves by itself. So any moment of a step
// can be shown, and a step played backward undoes every effect, in order.

const MAX_TOKEN_LENGTH = 16
// how long the tube on the line of a call takes to go
const TUBE_FADE = 220

// When the value leaves and how long it flies, in milliseconds of the film.
const getFlightTimes = (land: number) => {
    const lead = land * LEAD
    return { lead, duration: land - lead }
}

const getRouteScale = (route: Route) => (route.from.scale + route.to.scale) / 2

// The line a value takes, drawn for a moment: what it looks like says what kind of move it is.
//   read      a laser beam goes from the memory to the code first, and the value rides it back
//   write     a short sharp streak follows the value
//   argument  the same streak: the value flies in an envelope (see Packet)
//   answer    a glass tube opens from the answer to where it is given back (along the call's
//             line, from another card), the answer goes through it, and the tube fades
const Trail: React.FC<{ route: Route }> = ({ route }) => {
    const rootRef = useRef<SVGSVGElement>(null)
    const { land } = useStageMotion()
    const { flight, path, tube } = route
    const color = TRAIL_COLORS[flight.kind]
    const scale = getRouteScale(route)

    useFilmParts(film => {
        const root = rootRef.current
        if (!root) return
        const { lead, duration } = getFlightTimes(land)
        const strokes = [...root.querySelectorAll<SVGPathElement>('path')]
        // The line runs from the edge of the value to the edge of its place, never over them.
        const trimmed = tube ? null : trimPath(strokes[0], route.from, route.to, 3 * scale)
        if (trimmed) strokes.forEach(stroke => stroke.setAttribute('d', trimmed))
        if (flight.kind === 'answer') {
            // The tube is there before the answer leaves, and goes once the answer is in. One that ends
            // at a call goes as the answer comes out of it: the call makes way for its answer then.
            strokes.forEach(stroke => film.add(stroke, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: lead, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' }))
            film.add(root, [{ opacity: 0 }, { opacity: 1, offset: 0.02 }, { opacity: 1 }], { duration: lead })
            film.add(root, [{ opacity: 1 }, { opacity: 0 }], tube ? { at: land - TUBE_FADE / 2, duration: TUBE_FADE } : { at: land, duration: TIMING.ring, easing: 'ease-in' })
            return
        }
        if (flight.kind === 'read') {
            // It opens from the source to the target before the value leaves.
            const opens = lead * 1.1
            strokes.forEach(stroke => {
                film.add(stroke, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: opens, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' })
                // Then it is taken back behind the value as the value rides it.
                film.add(stroke, [{ strokeDashoffset: 0 }, { strokeDashoffset: -1 }], { at: lead, duration, easing: EASING.flight })
            })
            film.add(root, [{ opacity: 0 }, { opacity: 1, offset: 0.02 }, { opacity: 1 }], { duration: opens })
            return
        }
        // A streak as long as a fifth of the way: its head is where the value is.
        strokes.forEach(stroke => {
            film.add(stroke, [{ strokeDashoffset: STREAK }, { strokeDashoffset: STREAK - 1 }], { at: lead, duration, easing: EASING.flight })
        })
        film.add(root, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { at: lead, duration })
    })

    const isTube = flight.kind === 'answer'
    const isBeam = flight.kind === 'read'
    const dash = isTube || isBeam ? '1 1' : `${STREAK} 3`
    // the layers of the line, from below to on top
    const strokes = isTube
        ? [
            { width: 9, color, opacity: 0.6 },
            { width: 7.4, color: '#ffffff', opacity: 0.92 },
            { width: 7.4, color, opacity: 0.13 },
            { width: 1, color: '#ffffff', opacity: 1 },
        ]
        : isBeam
            ? [
                { width: 6, color, opacity: 0.18 },
                { width: 1.6, color, opacity: 1 },
                { width: 0.6, color: '#ffffff', opacity: 0.95 },
            ]
            : [
                { width: 4, color, opacity: 0.2 },
                { width: 1.4, color, opacity: 0.95 },
            ]

    return (
        <svg ref={rootRef} aria-hidden='true' className='pointer-events-none absolute left-0 top-0 overflow-visible opacity-0' width='1' height='1'>
            {strokes.map((stroke, position) => (
                <path
                    key={position}
                    d={tube ?? path}
                    pathLength={1}
                    fill='none'
                    stroke={stroke.color}
                    strokeOpacity={stroke.opacity}
                    strokeWidth={stroke.width * scale}
                    strokeLinecap={isTube ? 'round' : 'butt'}
                    strokeDasharray={dash}
                    strokeDashoffset={isTube || isBeam ? 1 : STREAK}
                    // the line keeps its width as the canvas zooms, so it stays sharp
                    shapeRendering='geometricPrecision'
                />
            ))}
        </svg>
    )
}

const isInside = (point: Point, spot: Spot, pad: number) =>
    Math.abs(point.x - spot.x) < spot.width / 2 + pad && Math.abs(point.y - spot.y) < spot.height / 2 + pad

// how many points a trimmed line is drawn through
const TRIM_POINTS = 48

// The part of a path between where it leaves `from` and where it reaches `to`, as a new path.
// null when the two overlap and nothing would be left.
const trimPath = (path: SVGPathElement | undefined, from: Spot, to: Spot, pad: number) => {
    if (!path || typeof path.getTotalLength !== 'function') return null
    const length = path.getTotalLength()
    if (!(length > 0)) return null
    const at = (distance: number) => path.getPointAtLength(distance)
    // the first distance that is out of `from`, and the last that is out of `to`
    let [low, high] = [0, length]
    for (let round = 0; round < 18; round++) {
        const middle = (low + high) / 2
        if (isInside(at(middle), from, pad)) low = middle
        else high = middle
    }
    const start = high
    ;[low, high] = [start, length]
    for (let round = 0; round < 18; round++) {
        const middle = (low + high) / 2
        if (isInside(at(middle), to, pad)) high = middle
        else low = middle
    }
    const end = low
    if (end - start < 2 * pad) return null
    const points = Array.from({ length: TRIM_POINTS + 1 }, (_, index) => at(start + ((end - start) * index) / TRIM_POINTS))
    return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' ')
}

// how much of the way the streak behind a value covers
const STREAK = 0.2

// The paper an argument flies in. It is a window envelope: the value shows through it.
const Envelope: React.FC = () => (
    <svg aria-hidden='true' className='absolute -left-[0.45em] -top-[0.38em] h-[calc(100%+0.76em)] w-[calc(100%+0.9em)] overflow-visible' viewBox='0 0 100 60' preserveAspectRatio='none'>
        <rect x='0.5' y='0.5' width='99' height='59' rx='4' fill='#fffdf7' stroke='#94a3b8' strokeWidth='1' vectorEffect='non-scaling-stroke' />
        <path data-flap='' d='M 1 1 L 50 26 L 99 1' fill='#f8f4ea' stroke='#94a3b8' strokeWidth='1' strokeLinejoin='round' vectorEffect='non-scaling-stroke' style={{ transformOrigin: '50% 0%', transformBox: 'view-box' }} />
    </svg>
)

type PacketProps = {
    route: Route
    fontSize: number
}

// A value on the move: a copy of it pops out of the place it was, flies over, and drops in where
// it is needed. What it left behind stays where it was. It moves like a small object: it leans
// into its flight, stretches as it leaves and squashes as it lands. Between two cards it also
// grows or shrinks to the size of the card it lands on.
export const Packet: React.FC<PacketProps> = ({ route, fontSize }) => {
    const rootRef = useRef<HTMLDivElement>(null)
    const carrierRef = useRef<HTMLDivElement>(null)
    const bodyRef = useRef<HTMLDivElement>(null)
    const envelopeRef = useRef<HTMLDivElement>(null)
    const { land } = useStageMotion()
    const { flight, path, from, to } = route
    const isSent = flight.kind === 'argument'

    useFilmParts(film => {
        const { lead, duration } = getFlightTimes(land)
        const peak = Math.max(from.scale, to.scale) * 1.2
        // it leans the way it goes, a little
        const lean = clamp((to.x - from.x) / (120 * Math.max(from.scale, to.scale)), -1, 1) * 9
        const look = (scale: number, x: number, y: number, turn = 0) => `rotate(${turn}deg) scale(${scale * x}, ${scale * y})`

        film.add(carrierRef.current, [{ offsetDistance: '0%' }, { offsetDistance: '100%' }], { at: lead, duration, easing: EASING.flight })
        film.add(
            bodyRef.current,
            [
                { transform: look(from.scale * 0.7, 1, 1), opacity: 0 },
                // it jumps out: stretched upward, already leaning
                { transform: look(from.scale * 1.08, 0.9, 1.12, lean), opacity: 1, offset: 0.14 },
                { transform: look(peak, 1, 1, lean * 0.6), opacity: 1, offset: 0.5 },
                // it falls in: stretched again, upright
                { transform: look(to.scale * 1.04, 0.92, 1.1), opacity: 1, offset: 0.9 },
                { transform: look(to.scale, 1, 1), opacity: 1 },
            ],
            { at: lead, duration, easing: 'ease-in-out' },
        )
        // It hits its place: squashed flat for a moment, then itself again, and gone. The place shows the value.
        film.add(
            bodyRef.current?.firstElementChild,
            [{ transform: 'scale(1, 1)' }, { transform: 'scale(1.16, 0.84)', offset: 0.35 }, { transform: 'scale(0.97, 1.03)', offset: 0.75 }, { transform: 'scale(1, 1)' }],
            { at: land, duration: TIMING.impact, easing: 'ease-out' },
        )
        film.add(rootRef.current, [{ opacity: 1 }, { opacity: 0 }], { at: land + TIMING.impact * 0.5, duration: TIMING.impact * 0.5 })
        if (isSent) addEnvelope(film, envelopeRef.current, land)
    })

    const text = fitValue(flight, MAX_TOKEN_LENGTH)

    return (
        <>
            <Trail route={route} />
            <div ref={rootRef} aria-hidden='true' className='pointer-events-none absolute left-0 top-0'>
            <div ref={carrierRef} className='absolute left-0 top-0' style={{ offsetPath: `path('${path}')`, offsetRotate: '0deg', offsetDistance: '0%' }}>
                <div ref={bodyRef} className='opacity-0'>
                    <div className='absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2' style={{ fontSize }}>
                        {isSent && (
                            <div ref={envelopeRef} className='absolute inset-0 drop-shadow-[0_4px_6px_rgb(15_23_42/0.25)]'>
                                <Envelope />
                            </div>
                        )}
                        <Token value={flight} isNow className={cn('relative', TILE, !isSent && !isGhost(flight) && flight.mark === undefined && 'shadow-[0_6px_12px_-4px_rgb(15_23_42/0.45)]')}>
                            <TokenText value={flight} text={text} />
                        </Token>
                    </div>
                </div>
            </div>
            </div>
        </>
    )
}

// The envelope opens just before it arrives: its flap folds up, and the paper falls away from
// the value, which drops in on its own.
const addEnvelope = (film: Film, envelope: HTMLDivElement | null, land: number) => {
    if (!envelope) return
    const opens = land - TIMING.open
    film.add(envelope.querySelector('[data-flap]'), [{ transform: 'scaleY(1)' }, { transform: 'scaleY(-1)' }], { at: opens, duration: TIMING.open * 0.7, easing: 'ease-in-out' })
    film.add(
        envelope,
        [{ transform: 'translateY(0) scale(1)', opacity: 1 }, { transform: 'translateY(0.25em) scale(0.92)', opacity: 1, offset: 0.4 }, { transform: 'translateY(0.9em) scale(0.8)', opacity: 0 }],
        { at: opens + TIMING.open * 0.5, duration: TIMING.open, easing: 'ease-in' },
    )
}

const PULSE_PAD = 4

// A ring has the shape of the value it answers: round ends around a pill.
const toRingStyle = (spot: Spot, color: string, isRound: boolean, width: number): React.CSSProperties => ({
    left: spot.x - spot.width / 2 - PULSE_PAD * spot.scale,
    top: spot.y - spot.height / 2 - PULSE_PAD * spot.scale,
    width: spot.width + 2 * PULSE_PAD * spot.scale,
    height: spot.height + 2 * PULSE_PAD * spot.scale,
    borderRadius: isRound ? spot.height / 2 + PULSE_PAD * spot.scale : 8 * spot.scale,
    borderWidth: width * spot.scale,
    borderColor: color,
})

// Short lines that fly out of a landing, all around it.
const SPARKS = 8

// The two ends of a flight answer it. The source gives a small ring when it lets the value go.
// The target takes the hit: a sharp shockwave goes out from it, a fainter one after it, and
// sparks fly out all around. They last a moment and leave nothing behind.
export const Pulses: React.FC<{ route: Route }> = ({ route }) => {
    const sendRef = useRef<HTMLDivElement>(null)
    const waveRef = useRef<HTMLDivElement>(null)
    const echoRef = useRef<HTMLDivElement>(null)
    const sparksRef = useRef<HTMLDivElement>(null)
    const { land } = useStageMotion()
    const { to } = route
    const color = TRAIL_COLORS[route.flight.kind]
    const isRound = TYPE_LOOKS[route.flight.type].shape === 'pill'
    // how far the sparks start from the middle, and how far they get
    const reach = Math.max(to.width, to.height) / 2 + 3 * to.scale
    const spread = 16 * to.scale

    useFilmParts(film => {
        const { lead } = getFlightTimes(land)
        film.add(
            sendRef.current,
            [{ transform: 'scale(1)', opacity: 0 }, { transform: 'scale(1)', opacity: 0.8, offset: 0.15 }, { transform: 'scale(1.35)', opacity: 0 }],
            { at: Math.max(0, lead - 40), duration: TIMING.ring * 0.8, easing: 'ease-out' },
        )
        const wave = (element: HTMLElement | null, delay: number, grow: number, opacity: number) => film.add(
            element,
            [{ transform: 'scale(1)', opacity: 0 }, { transform: 'scale(1.02)', opacity, offset: 0.06 }, { transform: `scale(${grow})`, opacity: 0 }],
            { at: land + delay, duration: TIMING.shock, easing: 'cubic-bezier(0.1, 0.7, 0.3, 1)' },
        )
        wave(waveRef.current, 0, 1.75, 1)
        wave(echoRef.current, 50, 2.2, 0.45)
        sparksRef.current?.querySelectorAll<HTMLElement>('[data-spark]').forEach(spark => {
            const turn = Number(spark.dataset.spark)
            film.add(
                spark,
                [
                    { transform: `rotate(${turn}deg) translateX(${reach}px) scaleX(1)`, opacity: 0 },
                    { transform: `rotate(${turn}deg) translateX(${reach + spread * 0.2}px) scaleX(1)`, opacity: 1, offset: 0.1 },
                    { transform: `rotate(${turn}deg) translateX(${reach + spread}px) scaleX(0.1)`, opacity: 0 },
                ],
                { at: land, duration: TIMING.shock * 0.8, easing: 'cubic-bezier(0.15, 0.8, 0.3, 1)' },
            )
        })
    })

    // the sparks go out at even turns, starting a little off the straight lines
    const turns = Array.from({ length: SPARKS }, (_, position) => 360 / SPARKS * position + 22.5)

    return (
        <div aria-hidden='true' className='pointer-events-none absolute left-0 top-0'>
            <div ref={sendRef} className='absolute border-solid opacity-0' style={toRingStyle(route.from, color, isRound, 1.5)} />
            <div ref={waveRef} className='absolute border-solid opacity-0' style={toRingStyle(to, color, isRound, 1.5)} />
            <div ref={echoRef} className='absolute border-solid opacity-0' style={toRingStyle(to, color, isRound, 1)} />
            <div ref={sparksRef} className='absolute' style={{ left: to.x, top: to.y }}>
                {turns.map(turn => (
                    <div
                        key={turn}
                        data-spark={turn}
                        className='absolute left-0 top-0 origin-left opacity-0'
                        style={{ width: 7 * to.scale, height: 1.5 * to.scale, marginTop: -0.75 * to.scale, background: color, borderRadius: 1 }}
                    />
                ))}
            </div>
        </div>
    )
}
