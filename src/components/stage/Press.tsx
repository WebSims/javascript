import React, { useRef } from 'react'
import { EASING, PRESS, pressPlay, useFilmParts } from '@/components/stage/motion'
import { getSigil } from '@/components/stage/sigils'
import Sigil from '@/components/stage/Sigil'

// A call starts with the play button of the function's spirit: the step presses it, and a light
// runs from there to the scroll of the function. At the next step a card comes out of that scroll.

export type Pressed = {
    mark: string
    // the middle of the button, on the canvas, and how big the things around it are drawn
    x: number
    y: number
    scale: number
    // Given when the caller's card does not show the variable that holds the function, like in
    // a call inside another function. The spirit then comes up at the call, this wide.
    size?: number
    // the way to the scroll. null when the scroll is not on the canvas.
    path: string | null
}

const Press: React.FC<{ pressed: Pressed }> = ({ pressed: { mark, x, y, scale, size, path } }) => {
    const spiritRef = useRef<HTMLSpanElement>(null)
    const lightRef = useRef<SVGPathElement>(null)
    const { color } = getSigil(mark)

    useFilmParts(film => {
        film.add(spiritRef.current, [{ opacity: 0, transform: 'translateY(35%) scale(0.5)' }, { opacity: 1, transform: 'none' }], { duration: PRESS.light * 0.6, easing: EASING.pop })
        pressPlay(film, spiritRef.current)
        const duration = PRESS.lands - PRESS.light
        // a short piece of light goes along the way
        film.add(lightRef.current, [{ strokeDashoffset: 0.24 }, { strokeDashoffset: -1.02 }], { at: PRESS.light, duration, easing: EASING.flight })
    })

    return (
        <>
            {size !== undefined && (
                <span
                    ref={spiritRef}
                    className='pointer-events-none absolute left-0 top-0 flex'
                    style={{ left: x - size * 0.86, top: y - size * 0.81, width: size, height: size, fontSize: size / 1.75, '--life': '100%', '--awake': '100%', filter: `drop-shadow(0 ${2 * scale}px ${3 * scale}px rgba(15, 23, 42, 0.3))` } as React.CSSProperties}
                >
                    <Sigil mark={mark} isSpirit />
                </span>
            )}
            {path && (
                <svg aria-hidden='true' width={1} height={1} className='pointer-events-none absolute left-0 top-0 overflow-visible'>
                    {/* It rests past its end, where nothing of it shows. */}
                    <path ref={lightRef} data-press-light='' d={path} fill='none' stroke={color} strokeWidth={5 * scale} strokeLinecap='round' pathLength={1} strokeDasharray='0.22 3' strokeDashoffset={-1.02} style={{ filter: `drop-shadow(0 0 ${5 * scale}px ${color})` }} />
                </svg>
            )}
        </>
    )
}

export default Press
