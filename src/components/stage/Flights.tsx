import React, { useRef } from 'react'
import { cn } from '@/lib/utils'
import { Flight } from '@/core/stepViews'
import { Point, fitValue } from '@/components/stage/geometry'
import { TRAIL_COLORS, TYPE_LOOKS } from '@/components/stage/colors'
import { EASING, LEAD, TIMING, useFilmParts, useStageMotion } from '@/components/stage/motion'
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
}

type PacketProps = {
    route: Route
    fontSize: number
}

const MAX_TOKEN_LENGTH = 16
// Echoes of the value follow it, each a little later and fainter, so the eye can tell which way it goes.
const ECHOES = [{ delay: 0.07, opacity: 0.3 }, { delay: 0.14, opacity: 0.14 }]

// A value on the move: a copy of it pops out of the place it was, flies over, and drops in where
// it is needed. What it left behind stays where it was. Nothing is drawn between the two places:
// the value itself shows the way. Between two cards it also grows or shrinks to the size of the
// card it lands on.
export const Packet: React.FC<PacketProps> = ({ route, fontSize }) => {
    const rootRef = useRef<HTMLDivElement>(null)
    const { land } = useStageMotion()
    const { flight, path, from, to } = route

    useFilmParts(film => {
        const root = rootRef.current
        if (!root) return
        const lead = land * LEAD
        const duration = land - lead
        const peak = Math.max(from.scale, to.scale) * 1.22

        root.querySelectorAll<HTMLElement>('[data-carrier]').forEach(carrier => {
            const echo = ECHOES[Number(carrier.dataset.carrier) - 1]
            const at = lead + (echo ? echo.delay * duration : 0)
            const opacity = echo ? echo.opacity : 1
            film.add(carrier, [{ offsetDistance: '0%' }, { offsetDistance: '100%' }], { at, duration, easing: EASING.flight })
            film.add(
                carrier.firstElementChild,
                [
                    // it pops out of its source, is biggest when it is highest, and settles into its target
                    { transform: `scale(${from.scale * 0.72})`, opacity: 0 },
                    { transform: `scale(${from.scale * 1.1})`, opacity, offset: 0.14 },
                    { transform: `scale(${peak})`, opacity, offset: 0.5 },
                    { transform: `scale(${to.scale})`, opacity },
                ],
                { at, duration, easing: 'ease-in-out' },
            )
        })
        // Once it has dropped in, the target shows the value and the copy is gone.
        film.add(root, [{ opacity: 1 }, { opacity: 0 }], { at: land, duration: 80 })
    })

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
                    <div className='opacity-0'>
                        <Token
                            value={flight}
                            isNow={position === 0}
                            className={cn(
                                'absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2',
                                TILE,
                                position === 0 ? 'shadow-[0_10px_24px_-6px_rgb(15_23_42/0.45)]' : 'blur-[1.5px]',
                            )}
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

const PULSE_PAD = 5

// A ring has the shape of the value it answers: round ends around a pill.
const toPulseStyle = (spot: Spot, color: string, isRound: boolean): React.CSSProperties => ({
    left: spot.x - spot.width / 2 - PULSE_PAD * spot.scale,
    top: spot.y - spot.height / 2 - PULSE_PAD * spot.scale,
    width: spot.width + 2 * PULSE_PAD * spot.scale,
    height: spot.height + 2 * PULSE_PAD * spot.scale,
    borderRadius: isRound ? spot.height / 2 + PULSE_PAD * spot.scale : 10 * spot.scale,
    borderWidth: 2.5 * spot.scale,
    borderColor: color,
})

// The two ends of a flight answer it: a ring leaves the source when it lets the value go, and
// a ring leaves the target when the value drops in. They last a moment and leave nothing behind.
export const Pulses: React.FC<{ route: Route }> = ({ route }) => {
    const sendRef = useRef<HTMLDivElement>(null)
    const catchRef = useRef<HTMLDivElement>(null)
    const { land } = useStageMotion()
    const color = TRAIL_COLORS[route.flight.kind]
    const isRound = TYPE_LOOKS[route.flight.type].shape === 'pill'

    useFilmParts(film => {
        film.add(
            sendRef.current,
            [{ transform: 'scale(1)', opacity: 0 }, { transform: 'scale(1)', opacity: 0.9, offset: 0.2 }, { transform: 'scale(1.5)', opacity: 0 }],
            { duration: Math.max(260, land * 0.7), easing: 'ease-out' },
        )
        film.add(
            catchRef.current,
            [{ transform: 'scale(1.06)', opacity: 0 }, { transform: 'scale(1.06)', opacity: 0.95, offset: 0.08 }, { transform: 'scale(1.6)', opacity: 0 }],
            { at: land, duration: TIMING.ring, easing: 'ease-out' },
        )
    })

    return (
        <div aria-hidden='true' className='pointer-events-none absolute left-0 top-0'>
            <div ref={sendRef} className='absolute border-solid opacity-0' style={toPulseStyle(route.from, color, isRound)} />
            <div ref={catchRef} className='absolute border-solid opacity-0' style={toPulseStyle(route.to, color, isRound)} />
        </div>
    )
}
