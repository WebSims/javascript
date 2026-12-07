import React, { useId, useLayoutEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { Flight } from '@/core/stepViews'
import { Point, getTrailLength, routeTrail, shorten, toRoundedPath } from '@/components/stage/geometry'
import { FLIGHT_TONES, TONE_CLASSES, TRAIL_COLORS, getObjectColor } from '@/components/stage/colors'
import { EASING, TIMING, useStageMotion } from '@/components/stage/motion'

// A place in the scene, with the size of what stands there.
export type Spot = Point & { width: number, height: number }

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
// Tokens and trails stay just in front of the surface they travel over.
const CLEARANCE = 4

const cancelAll = (animations: (Animation | undefined)[]) => animations.forEach(animation => animation?.cancel())

const getDistance = (from: Point, to: Point) => Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)

// A value on the move: it lifts off where it was, flies in an arc toward the viewer,
// and lands where it is needed.
export const FlightToken: React.FC<FlightTokenProps> = ({ route, fontSize, onLand }) => {
    const pathRef = useRef<HTMLDivElement>(null)
    const arcRef = useRef<HTMLDivElement>(null)
    const { pace } = useStageMotion()
    const { flight, from, to } = route
    const color = flight.ref !== undefined ? getObjectColor(flight.ref) : null
    // Only what was true at lift-off matters: the flight must not restart when something else redraws.
    const launch = useRef({ from, to, pace, onLand })
    launch.current.onLand = onLand

    useLayoutEffect(() => {
        const path = pathRef.current
        const arc = arcRef.current
        if (!path || !arc) return
        const { from: start, to: end, pace: speed } = launch.current
        const duration = TIMING.flight * speed
        const height = 50 + getDistance(start, end) * 0.12
        const place = (spot: Point) => `translate3d(${spot.x}px, ${spot.y}px, ${spot.z + CLEARANCE}px)`

        const travel = path.animate(
            [{ transform: place(start) }, { transform: place(end) }],
            { duration, easing: EASING.flight, fill: 'forwards' },
        )
        const lift = arc.animate(
            [
                { transform: 'translateZ(0px) scale(1)', easing: 'ease-out' },
                { transform: `translateZ(${height}px) scale(1.25)`, easing: 'ease-in', offset: 0.45 },
                { transform: 'translateZ(0px) scale(1)' },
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
            className='pointer-events-none absolute left-0 top-0 [transform-style:preserve-3d]'
            style={{ transform: `translate3d(${from.x}px, ${from.y}px, ${from.z + CLEARANCE}px)` }}
        >
            <div ref={arcRef} className='[transform-style:preserve-3d]'>
                <span
                    className={cn(
                        'absolute left-0 top-0 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-1 whitespace-nowrap rounded-md px-2 font-code font-bold leading-[1.7] shadow-xl ring-2 ring-white/70',
                        color ? 'border-2 bg-white' : TONE_CLASSES[FLIGHT_TONES[flight.kind]],
                    )}
                    style={{ fontSize, ...(color ? { borderColor: color, color } : {}) }}
                >
                    {color && <span className='h-2.5 w-2.5 rounded-full' style={{ backgroundColor: color }} />}
                    {shorten(flight.text, MAX_TOKEN_LENGTH)}
                </span>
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

// The path a value took: a thin dashed line from where it came from to where it went.
// It stays for the whole step, so the viewer can still see where the value came from.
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
    const color = TRAIL_COLORS[FLIGHT_TONES[flight.kind]]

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
            style={{ transform: `translateZ(${Math.min(from.z, to.z) + CLEARANCE - 1}px)` }}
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
