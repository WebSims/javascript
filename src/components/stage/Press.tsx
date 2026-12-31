import React, { useMemo, useRef } from 'react'
import { cn } from '@/lib/utils'
import { Shown } from '@/core/stepViews'
import { Packet, Pulses, Route, Spot } from '@/components/stage/Flights'
import { routeThrow } from '@/components/stage/geometry'
import { EASING, PRESS, StageMotionContext, TIMING, useFilmParts, useStageMotion } from '@/components/stage/motion'
import { getSigil } from '@/components/stage/sigils'

// A call, as one chain. The spirit of the function flies from memory to the call, like any value
// a name is read for. There its play button is pressed, and a light runs from the button to the
// scroll of the function. At the next step a card comes out of that scroll.

export type Pressed = {
    mark: string
    // where the spirit lands: right before the call in the code
    to: Spot
    // The spirit in memory, or in an object. null when it is not on the canvas: then the spirit
    // comes up at the call.
    from: Spot | null
    // the way from the play button to the scroll. null when the scroll is not on the canvas.
    path: string | null
    // one step later: the card comes out of the scroll, and the way there goes
    isLeaving: boolean
}

const Way: React.FC<{ path: string, color: string, scale: number, isLeaving: boolean }> = ({ path, color, scale, isLeaving }) => {
    const rootRef = useRef<SVGSVGElement>(null)
    const wayRef = useRef<SVGPathElement>(null)
    const lightRef = useRef<SVGPathElement>(null)
    useFilmParts(film => {
        if (isLeaving) {
            film.add(rootRef.current, [{ opacity: 1 }, { opacity: 0 }], { duration: PRESS.glow })
            return
        }
        const timing = { at: PRESS.light, duration: PRESS.lands - PRESS.light, easing: EASING.flight }
        // The way stays for as long as this step is on the screen: it says what the button started.
        film.add(wayRef.current, [{ strokeDashoffset: 1.02 }, { strokeDashoffset: 0 }], timing)
        // a short piece of light goes first
        film.add(lightRef.current, [{ strokeDashoffset: 0.16 }, { strokeDashoffset: -1.02 }], timing)
    })
    return (
        <svg ref={rootRef} aria-hidden='true' width={1} height={1} className={cn('pointer-events-none absolute left-0 top-0 overflow-visible', isLeaving && 'opacity-0')}>
            <g fill='none' stroke={color} strokeLinecap='round'>
                <path ref={wayRef} data-press-way='' d={path} strokeWidth={3 * scale} pathLength={1} strokeDasharray='1 3' />
                {/* It rests past its end, where nothing of it shows. */}
                <path ref={lightRef} data-press-light='' d={path} strokeWidth={6 * scale} pathLength={1} strokeDasharray='0.14 3' strokeDashoffset={-1.02} style={{ filter: `drop-shadow(0 0 ${5 * scale}px ${color})` }} />
            </g>
        </svg>
    )
}

const Press: React.FC<{ pressed: Pressed, fontSize: number }> = ({ pressed: { mark, to, from, path, isLeaving }, fontSize }) => {
    const { film } = useStageMotion()
    const motion = useMemo(() => ({ film, land: film ? TIMING.flight : 0, targets: [] }), [film])
    const route = useMemo((): Route | null => {
        if (!from) return null
        const spirit: Shown = { text: mark, type: 'function', mark }
        const anchor = { layerId: -1, place: 'object', ref: -1, key: '' } as const
        return { flight: { ...spirit, kind: 'read', from: anchor, to: anchor }, from, to, path: routeThrow(from, to, Math.max(from.scale, to.scale)) }
    }, [mark, from, to])

    return (
        <>
            {path && <Way path={path} color={getSigil(mark).color} scale={to.scale} isLeaving={isLeaving} />}
            {film && route && (
                <StageMotionContext.Provider value={motion}>
                    <Pulses route={route} />
                    <Packet route={route} fontSize={fontSize} />
                </StageMotionContext.Provider>
            )}
        </>
    )
}

export default Press
