import React, { useRef } from 'react'
import { Shown } from '@/core/stepViews'
import { EASING, TIMING, useFilmParts } from '@/components/stage/motion'
import Token, { TokenText } from '@/components/stage/Token'

// How tall a tile is with its border, in the code's own font size. It fits inside the mark on
// the part in focus (see CodeRow). A value in the air has the same size, so it lands as it is.
// The text keeps the line height of the row and stands in the middle, on the same line as the
// code beside it.
export const TILE = 'flex h-[1.34em] items-center justify-center'

// The code never gets narrower than this while it makes room for a value.
const MIN_WIDTH = 8

type ValueTileProps = {
    value: Shown
    // true for the value this step just worked out
    isNow?: boolean
    // Given when the value is new in the step on screen: the code it replaces, as it stood one
    // step ago. The tile then takes its place while that code goes.
    ghost?: React.ReactNode
    // Given when the value arrives by flight: when it lands, in milliseconds after the start of the film.
    at?: number
    anchor?: Record<string, string>
}

// A part of the code that has a value: the value stands in the code as a small tile, so the line
// reads like an equation being solved. It stands in a row of code (see CodeRow).
const ValueTile: React.FC<ValueTileProps> = ({ value, isNow = false, ghost, at = 0, anchor }) => {
    const frameRef = useRef<HTMLSpanElement>(null)
    const tileRef = useRef<HTMLSpanElement>(null)
    const ghostRef = useRef<HTMLSpanElement>(null)
    const textRef = useRef<HTMLSpanElement>(null)

    useFilmParts(film => {
        const frame = frameRef.current
        const old = ghostRef.current
        if (!frame || !old) return
        const width = frame.offsetWidth
        const oldWidth = Math.max((old.firstElementChild as HTMLElement | null)?.offsetWidth ?? 0, MIN_WIDTH)
        // A value that arrives by flight: the code makes room while the value is on its way, so it
        // lands in a place of its own size. A value worked out on the spot: the code squeezes into it.
        const start = Math.max(0, at - TIMING.morph)
        const duration = at > 0 ? at - start : TIMING.morph
        film.add(frame, [{ width: `${oldWidth}px` }, { width: `${width}px` }], { at: start, duration, easing: EASING.move })
        // The old code shrinks as fast as its place does, so it never hangs over the code beside it.
        film.add(
            old,
            [{ transform: 'scale(1)' }, { transform: `scale(${Math.min(width / oldWidth, 0.6)})` }],
            { at: start, duration, easing: EASING.move },
        )
        film.add(old, [{ opacity: 1 }, { opacity: 0 }], { at: start, duration: duration * 0.6, easing: 'ease-in' })

        // The tile is there when the value lands. One that is worked out on the spot comes up
        // while the old code goes, and its text pops.
        if (at > 0) {
            film.add(tileRef.current, [{ opacity: 0 }, { opacity: 1 }], { at: at - 30, duration: 60 })
            return
        }
        film.add(tileRef.current, [{ opacity: 0 }, { opacity: 1 }], { at: duration * 0.25, duration: duration * 0.35 })
        film.add(
            textRef.current,
            [{ transform: 'scale(0.4)' }, { transform: 'scale(0.4)', offset: 0.3 }, { transform: 'scale(1)' }],
            { duration, easing: EASING.pop },
        )
    })

    return (
        <span ref={frameRef} {...anchor} className='relative inline-block shrink-0 px-[0.12em] align-middle'>
            <Token ref={tileRef} value={value} isNow={isNow} className={TILE}>
                <span ref={textRef} className='relative inline-flex'>
                    <TokenText value={value} />
                </span>
            </Token>
            {ghost && (
                <span ref={ghostRef} aria-hidden='true' className='pointer-events-none absolute inset-0 flex items-center justify-center opacity-0'>
                    <span className='flex shrink-0 items-center whitespace-pre font-medium text-slate-800'>{ghost}</span>
                </span>
            )}
        </span>
    )
}

export default ValueTile
