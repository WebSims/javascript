import React, { useLayoutEffect, useRef } from 'react'
import { Flight } from '@/core/stepViews'
import { Point, fitValue } from '@/components/stage/geometry'
import { TRAIL_COLORS } from '@/components/stage/colors'
import { EASING, TIMING, useStageMotion } from '@/components/stage/motion'
import { LEAD } from '@/components/stage/sound'
import Token, { TokenText } from '@/components/stage/Token'

// The middle of something on the canvas, with its size there and how big its card is drawn.
export type Spot = Point & { width: number, height: number, scale: number }

// The way one value takes in this step, on the canvas: from where it is, to where it is needed.
export type Route = {
    flight: Flight
    from: Spot
    to: Spot
    // the whole way, from the middle of the source to the middle of the target
    path: string
}

type PacketProps = {
    route: Route
    fontSize: number
    // true when the viewer stepped back: the value then travels the same way backward
    isReversed: boolean
    onLand: () => void
}

const MAX_TOKEN_LENGTH = 16
// Echoes of the value follow it, each a little later and fainter, so the eye can tell which way it goes.
const ECHOES = [{ delay: 0.07, opacity: 0.3 }, { delay: 0.14, opacity: 0.14 }]

const cancelAll = (animations: (Animation | undefined)[]) => animations.forEach(animation => animation?.cancel())

// A value on the move: a copy of it pops out of the place it was, flies over, and drops in where
// it is needed. What it left behind stays where it was. Nothing is drawn between the two places:
// the value itself shows the way. Between two cards it also grows or shrinks to the size of the
// card it lands on.
export const Packet: React.FC<PacketProps> = ({ route, fontSize, isReversed, onLand }) => {
    const rootRef = useRef<HTMLDivElement>(null)
    const { pace } = useStageMotion()
    const { flight, path } = route
    const start = isReversed ? route.to : route.from
    const end = isReversed ? route.from : route.to
    // Only what was true when it left matters: the flight must not restart when something else redraws.
    const launch = useRef({ start, end, pace, isReversed, onLand })
    launch.current.onLand = onLand

    useLayoutEffect(() => {
        const root = rootRef.current
        if (!root) return
        const { start: first, end: last, pace: speed, isReversed: isBack } = launch.current
        const whole = TIMING.flight * speed
        const delay = whole * LEAD
        const duration = whole - delay
        const peak = Math.max(first.scale, last.scale) * 1.22
        const animations: Animation[] = []
        let travel: Animation | undefined

        root.querySelectorAll<HTMLElement>('[data-carrier]').forEach(carrier => {
            const position = Number(carrier.dataset.carrier)
            const echo = position > 0 ? ECHOES[position - 1] : null
            const late = echo ? echo.delay * duration : 0
            const opacity = echo ? echo.opacity : 1
            const moving = carrier.animate(
                [{ offsetDistance: isBack ? '100%' : '0%' }, { offsetDistance: isBack ? '0%' : '100%' }],
                { duration, delay: delay + late, easing: EASING.flight, fill: 'both' },
            )
            animations.push(moving)
            if (!echo) travel = moving
            const body = carrier.firstElementChild
            if (!body) return
            animations.push(body.animate(
                [
                    // it pops out of its source, is biggest when it is highest, and settles into its target
                    { transform: `scale(${first.scale * 0.72})`, opacity: echo ? 0 : 0.5 },
                    { transform: `scale(${first.scale * 1.1})`, opacity, offset: 0.14 },
                    { transform: `scale(${peak})`, opacity, offset: 0.5 },
                    { transform: `scale(${last.scale})`, opacity },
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
                    style={{ offsetPath: `path('${path}')`, offsetRotate: '0deg', offsetDistance: isReversed ? '100%' : '0%' }}
                >
                    <div style={{ transform: `scale(${start.scale})`, opacity: position === 0 ? 1 : 0 }}>
                        <Token
                            value={flight}
                            isNow={position === 0}
                            className={position === 0
                                ? 'absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 leading-[1.6] shadow-[0_10px_24px_-6px_rgb(15_23_42/0.45)]'
                                : 'absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 leading-[1.6] blur-[1.5px]'}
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

type PulsesProps = {
    route: Route
    isReversed: boolean
    // true while the value is in the air
    isFlying: boolean
}

const PULSE_PAD = 5

const toPulseStyle = (spot: Spot, color: string): React.CSSProperties => ({
    left: spot.x - spot.width / 2 - PULSE_PAD * spot.scale,
    top: spot.y - spot.height / 2 - PULSE_PAD * spot.scale,
    width: spot.width + 2 * PULSE_PAD * spot.scale,
    height: spot.height + 2 * PULSE_PAD * spot.scale,
    borderRadius: 10 * spot.scale,
    borderWidth: 2.5 * spot.scale,
    borderColor: color,
})

// The two ends of a flight answer it: a ring leaves the source when it lets the value go, and
// a ring leaves the target when the value drops in. They last a moment and leave nothing behind.
export const Pulses: React.FC<PulsesProps> = ({ route, isReversed, isFlying }) => {
    const sendRef = useRef<HTMLDivElement>(null)
    const catchRef = useRef<HTMLDivElement>(null)
    const { pace } = useStageMotion()
    const source = isReversed ? route.to : route.from
    const target = isReversed ? route.from : route.to
    const color = TRAIL_COLORS[route.flight.kind]
    const first = useRef({ isFlying, pace })
    const wasFlying = useRef(isFlying)

    useLayoutEffect(() => {
        if (!first.current.isFlying) return
        const whole = TIMING.flight * first.current.pace
        const animation = sendRef.current?.animate(
            [{ transform: 'scale(1)', opacity: 0.9 }, { transform: 'scale(1.5)', opacity: 0 }],
            { duration: Math.max(260, whole * 0.6), delay: whole * LEAD * 0.5, easing: 'ease-out', fill: 'backwards' },
        )
        return () => animation?.cancel()
    }, [])

    useLayoutEffect(() => {
        const hasLanded = wasFlying.current && !isFlying
        wasFlying.current = isFlying
        if (!hasLanded) return
        const animation = catchRef.current?.animate(
            [{ transform: 'scale(1.06)', opacity: 0.95 }, { transform: 'scale(1.6)', opacity: 0 }],
            { duration: 460, easing: 'ease-out' },
        )
        return () => animation?.cancel()
    }, [isFlying])

    return (
        <div aria-hidden='true' className='pointer-events-none absolute left-0 top-0'>
            <div ref={sendRef} className='absolute border-solid opacity-0' style={toPulseStyle(source, color)} />
            <div ref={catchRef} className='absolute border-solid opacity-0' style={toPulseStyle(target, color)} />
        </div>
    )
}
