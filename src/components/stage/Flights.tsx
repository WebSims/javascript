import React, { useId, useLayoutEffect, useRef } from 'react'
import { Flight } from '@/core/stepViews'
import { Point, fitValue } from '@/components/stage/geometry'
import { TRAIL_COLORS } from '@/components/stage/colors'
import { EASING, TIMING, useStageMotion } from '@/components/stage/motion'
import Token, { TokenText } from '@/components/stage/Token'

// The middle of something on the canvas, with its size there and how big its card is drawn.
export type Spot = Point & { width: number, height: number, scale: number }

// The way one value takes in this step, on the canvas.
export type Route = {
    flight: Flight
    from: Spot
    to: Spot
    // the whole way, from the middle of the source to the middle of the target: the packet follows it
    path: string
    // the part of the way that is drawn as a pipe, between the two edges. None when the way is very short.
    pipe: { path: string, start: Point, end: Point } | null
    // how thick the pipe is: as big as the card it runs on
    scale: number
}

type PacketProps = {
    route: Route
    fontSize: number
    onLand: () => void
}

const MAX_TOKEN_LENGTH = 16
// A value waits this share of the flight for its pipe to reach the target, then it leaves.
const LEAD = 0.2
// Echoes of the value follow it, each a little later and fainter, so the eye can tell which way it goes.
const ECHOES = [{ delay: 0.07, opacity: 0.34 }, { delay: 0.14, opacity: 0.16 }]

const cancelAll = (animations: (Animation | undefined)[]) => animations.forEach(animation => animation?.cancel())

// A value on the move, as a packet: a copy of the value leaves the place it was, travels along
// its pipe, and lands where it is needed. What it left behind stays where it was.
// Between two cards it also grows or shrinks to the size of the card it lands on.
export const Packet: React.FC<PacketProps> = ({ route, fontSize, onLand }) => {
    const rootRef = useRef<HTMLDivElement>(null)
    const { pace } = useStageMotion()
    const { flight, from, to, path } = route
    // Only what was true when it left matters: the flight must not restart when something else redraws.
    const launch = useRef({ from, to, pace, onLand })
    launch.current.onLand = onLand

    useLayoutEffect(() => {
        const root = rootRef.current
        if (!root) return
        const { from: start, to: end, pace: speed } = launch.current
        const whole = TIMING.flight * speed
        const delay = whole * LEAD
        const duration = whole - delay
        const peak = Math.max(start.scale, end.scale) * 1.16
        const animations: Animation[] = []
        let travel: Animation | undefined
        root.querySelectorAll<HTMLElement>('[data-carrier]').forEach(carrier => {
            const position = Number(carrier.dataset.carrier)
            const echo = position > 0 ? ECHOES[position - 1] : null
            const late = echo ? echo.delay * duration : 0
            const opacity = echo ? echo.opacity : 1
            const moving = carrier.animate(
                [{ offsetDistance: '0%' }, { offsetDistance: '100%' }],
                { duration, delay: delay + late, easing: EASING.flight, fill: 'both' },
            )
            animations.push(moving)
            if (!echo) travel = moving
            const body = carrier.firstElementChild
            if (!body) return
            animations.push(body.animate(
                [
                    // it pops out of its source, travels a little bigger, and settles into its target
                    { transform: `scale(${start.scale * 0.7})`, opacity: echo ? 0 : 0.4 },
                    { transform: `scale(${start.scale * 1.12})`, opacity, offset: 0.12 },
                    { transform: `scale(${peak})`, opacity, offset: 0.5 },
                    { transform: `scale(${end.scale})`, opacity },
                ],
                { duration, delay: delay + late, easing: 'ease-in-out', fill: 'both' },
            ))
        })

        let isCancelled = false
        travel?.finished.then(() => { if (!isCancelled) launch.current.onLand() }).catch(() => undefined)
        return () => {
            isCancelled = true
            cancelAll(animations)
        }
    }, [])

    const text = fitValue(flight, MAX_TOKEN_LENGTH)

    return (
        <div ref={rootRef} aria-hidden='true' className='pointer-events-none absolute left-0 top-0'>
            {/* echoes first, so the value itself is drawn over them */}
            {[...ECHOES.map((_, position) => position + 1).reverse(), 0].map(position => (
                <div
                    key={position}
                    data-carrier={position}
                    className='absolute left-0 top-0'
                    style={{ offsetPath: `path('${path}')`, offsetRotate: '0deg', offsetDistance: '0%' }}
                >
                    <div style={{ transform: `scale(${from.scale})`, opacity: position === 0 ? 1 : 0 }}>
                        <Token
                            value={flight}
                            isNow={position === 0}
                            className={position === 0
                                ? 'absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 leading-[1.6] shadow-xl'
                                : 'absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 leading-[1.6] blur-[1px]'}
                            style={{ fontSize }}
                        >
                            <TokenText value={flight} text={text} />
                        </Token>
                    </div>
                </div>
            ))}
        </div>
    )
}

type PipeProps = {
    route: Route
    // true while the value travels: the pipe grows toward the target, and marks flow along it
    isFlowing: boolean
}

// The pipe a value travels in. It grows from the source to the target just before the value
// leaves, and stays for the whole step, so the viewer can still see where the value came from.
// Marks inside it flow toward the target. The source ripples when the value leaves, the target
// when it lands.
export const Pipe: React.FC<PipeProps> = ({ route, isFlowing }) => {
    const rootRef = useRef<SVGSVGElement>(null)
    const id = useId().replace(/:/g, '')
    const { pace } = useStageMotion()
    const { flight, pipe, scale } = route
    const color = TRAIL_COLORS[flight.kind]
    const first = useRef({ isFlowing, pace })
    const wasFlowing = useRef(isFlowing)

    useLayoutEffect(() => {
        const root = rootRef.current
        if (!root || !first.current.isFlowing) return
        const whole = TIMING.flight * first.current.pace
        const animations = [
            // the pipe reaches out to the target
            root.querySelector('[data-wipe]')?.animate(
                [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
                { duration: whole * (LEAD + 0.12), easing: 'ease-out', fill: 'backwards' },
            ),
            // the marks inside flow toward the target while the value travels
            root.querySelector('[data-flow]')?.animate(
                [{ strokeDashoffset: 0 }, { strokeDashoffset: -66 * first.current.pace }],
                { duration: whole, easing: 'linear' },
            ),
            // the source lets the value go
            root.querySelector('[data-ripple="start"]')?.animate(
                [{ transform: 'scale(0.6)', opacity: 0.9 }, { transform: 'scale(2.6)', opacity: 0 }],
                { duration: whole * 0.6, delay: whole * LEAD * 0.6, easing: 'ease-out', fill: 'backwards' },
            ),
        ]
        return () => cancelAll(animations)
    }, [])

    // The value has landed: the target takes it in.
    useLayoutEffect(() => {
        const root = rootRef.current
        const hasLanded = wasFlowing.current && !isFlowing
        wasFlowing.current = isFlowing
        if (!root || !hasLanded) return
        const animation = root.querySelector('[data-ripple="end"]')?.animate(
            [{ transform: 'scale(0.6)', opacity: 0.95 }, { transform: 'scale(3)', opacity: 0 }],
            { duration: 420, easing: 'ease-out' },
        )
        return () => animation?.cancel()
    }, [isFlowing])

    if (!pipe) return null
    const { path, start, end } = pipe
    const wall = 9 * scale
    const port = 5.5 * scale

    return (
        <svg
            ref={rootRef}
            aria-hidden='true'
            width={1}
            height={1}
            className='pointer-events-none absolute left-0 top-0 overflow-visible transition-opacity duration-500'
            style={{ opacity: isFlowing ? 1 : 0.45 }}
        >
            <defs>
                <mask id={`${id}-wipe`} maskUnits='userSpaceOnUse' x={-1e6} y={-1e6} width={2e6} height={2e6}>
                    <path data-wipe='' d={path} fill='none' stroke='white' strokeWidth={wall * 3} strokeLinecap='round' pathLength={1} strokeDasharray={1} strokeDashoffset={0} />
                </mask>
            </defs>
            <g mask={`url(#${id}-wipe)`} fill='none' strokeLinecap='round' strokeLinejoin='round'>
                <path d={path} stroke={color} strokeWidth={wall} />
                <path d={path} stroke='white' strokeWidth={wall * 0.62} />
                <path data-flow='' d={path} stroke={color} strokeWidth={wall * 0.24} strokeDasharray={`${3 * scale} ${8 * scale}`} opacity={0.75} />
            </g>
            {[['start', start] as const, ['end', end] as const].map(([name, point]) => (
                <g key={name}>
                    <circle
                        data-ripple={name}
                        cx={point.x}
                        cy={point.y}
                        r={port}
                        fill='none'
                        stroke={color}
                        strokeWidth={2 * scale}
                        opacity={0}
                        style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                    />
                    <circle cx={point.x} cy={point.y} r={port} fill={name === 'end' ? color : 'white'} stroke={color} strokeWidth={2 * scale} />
                </g>
            ))}
        </svg>
    )
}
