import React, { useId, useLayoutEffect, useRef } from 'react'
import { Flight } from '@/core/stepViews'
import { Point, fitValue, getTrailLength, routeTrail, toRoundedPath } from '@/components/stage/geometry'
import { TRAIL_COLORS } from '@/components/stage/colors'
import { EASING, TIMING, useStageMotion } from '@/components/stage/motion'
import Token, { TokenText } from '@/components/stage/Token'

// The middle of something on the canvas, with its size there and how big its card is drawn.
export type Spot = Point & { width: number, height: number, scale: number }

export type Route = {
    flight: Flight
    from: Spot
    to: Spot
}

type FlightTokenProps = {
    route: Route
    fontSize: number
    onLand: () => void
}

const MAX_TOKEN_LENGTH = 16
const cancelAll = (animations: (Animation | undefined)[]) => animations.forEach(animation => animation?.cancel())

const getDistance = (from: Point, to: Point) => Math.hypot(to.x - from.x, to.y - from.y)

// A value on the move: it lifts off where it was, flies in an arc, and lands where it is needed.
// Between two cards it also grows or shrinks to the size of the card it lands on.
export const FlightToken: React.FC<FlightTokenProps> = ({ route, fontSize, onLand }) => {
    const pathRef = useRef<HTMLDivElement>(null)
    const arcRef = useRef<HTMLDivElement>(null)
    const { pace } = useStageMotion()
    const { flight, from, to } = route
    // Only what was true at lift-off matters: the flight must not restart when something else redraws.
    const launch = useRef({ from, to, pace, onLand })
    launch.current.onLand = onLand

    useLayoutEffect(() => {
        const path = pathRef.current
        const arc = arcRef.current
        if (!path || !arc) return
        const { from: start, to: end, pace: speed } = launch.current
        const duration = TIMING.flight * speed
        const rise = Math.min(46, 14 + (getDistance(start, end) / Math.max(start.scale, end.scale)) * 0.06)
        const place = (spot: Spot) => `translate(${spot.x}px, ${spot.y}px) scale(${spot.scale})`

        const travel = path.animate(
            [{ transform: place(start) }, { transform: place(end) }],
            { duration, easing: EASING.flight, fill: 'forwards' },
        )
        const lift = arc.animate(
            [
                { transform: 'translateY(0px) scale(1)', easing: 'ease-out' },
                { transform: `translateY(${-rise}px) scale(1.25)`, easing: 'ease-in', offset: 0.45 },
                { transform: 'translateY(0px) scale(1)' },
            ],
            { duration, fill: 'forwards' },
        )
        let isCancelled = false
        travel.finished.then(() => { if (!isCancelled) launch.current.onLand() }).catch(() => undefined)
        return () => {
            isCancelled = true
            cancelAll([travel, lift])
        }
    }, [])

    return (
        <div
            ref={pathRef}
            aria-hidden='true'
            className='pointer-events-none absolute left-0 top-0'
            style={{ transform: `translate(${from.x}px, ${from.y}px) scale(${from.scale})` }}
        >
            <div ref={arcRef}>
                <Token
                    value={flight}
                    isNow
                    className='absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 leading-[1.6] shadow-xl'
                    style={{ fontSize }}
                >
                    <TokenText value={flight} text={fitValue(flight, MAX_TOKEN_LENGTH)} />
                </Token>
            </div>
        </div>
    )
}

type TrailProps = {
    route: Route
    lineHeight: number
    // true while the value is flying: the trail is drawn along with it
    isDrawing: boolean
}

const MIN_TRAIL_LENGTH = 14

// The path a value took on one card: a thin dashed line from where it came from to where it went.
// It stays for the whole step, so the viewer can still see where the value came from.
// Its route is in the card's own pixels.
export const Trail: React.FC<TrailProps> = ({ route, lineHeight, isDrawing }) => {
    const wipeRef = useRef<SVGPathElement>(null)
    const id = useId().replace(/:/g, '')
    const { pace } = useStageMotion()
    const { flight, from, to } = route
    const drawing = useRef({ isDrawing, pace })

    // Next to code, the trail runs in the gap above or below the line, on the side it comes from.
    const codeEnd = flight.to.place === 'code' ? to : flight.from.place === 'code' ? from : null
    const otherEnd = codeEnd === to ? from : to
    const channel = codeEnd ? codeEnd.y + (otherEnd.y <= codeEnd.y ? -1 : 1) * (lineHeight / 2 + 3) : null
    const dots = routeTrail(from, to, channel)
    const path = toRoundedPath(dots)
    const color = TRAIL_COLORS[flight.kind]

    useLayoutEffect(() => {
        const wipe = wipeRef.current
        if (!wipe || !drawing.current.isDrawing) return
        const animation = wipe.animate(
            [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
            { duration: TIMING.flight * drawing.current.pace, easing: EASING.flight },
        )
        return () => animation.cancel()
    }, [])

    if (getTrailLength(dots) < MIN_TRAIL_LENGTH) return null

    const xs = dots.map(dot => dot[0])
    const ys = dots.map(dot => dot[1])
    const bounds = { x: Math.min(...xs) - 20, y: Math.min(...ys) - 20, width: Math.max(...xs) - Math.min(...xs) + 40, height: Math.max(...ys) - Math.min(...ys) + 40 }

    return (
        <svg
            aria-hidden='true'
            width={1}
            height={1}
            className='pointer-events-none absolute left-0 top-0 overflow-visible'
        >
            <defs>
                <marker id={`${id}-head`} viewBox='0 0 10 10' refX={7} refY={5} markerWidth={5} markerHeight={5} orient='auto'>
                    <path d='M 2 1 L 8 5 L 2 9' fill='none' stroke={color} strokeWidth={2} strokeLinecap='round' strokeLinejoin='round' />
                </marker>
                <mask id={`${id}-wipe`} maskUnits='userSpaceOnUse' {...bounds}>
                    <path ref={wipeRef} d={path} fill='none' stroke='white' strokeWidth={16} pathLength={1} strokeDasharray={1} strokeDashoffset={0} />
                </mask>
            </defs>
            <path
                d={path}
                fill='none'
                stroke={color}
                strokeWidth={2}
                strokeLinecap='round'
                strokeDasharray='1 6'
                opacity={0.85}
                markerEnd={`url(#${id}-head)`}
                mask={`url(#${id}-wipe)`}
            />
        </svg>
    )
}
