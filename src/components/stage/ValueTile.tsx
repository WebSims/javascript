import React, { useRef } from 'react'
import { cn } from '@/lib/utils'
import { Shown } from '@/core/stepViews'
import { EASING, TIMING, useFilmParts } from '@/components/stage/motion'
import Token, { TokenText } from '@/components/stage/Token'

// What stood in the code before this value: its text, and how wide it was.
export type Before = { text: string, width: number }

type ValueTileProps = {
    value: Shown
    // true for the value this step just worked out
    isNow?: boolean
    // Given when the value is new in the step on screen: the tile then grows out of what it replaces.
    before?: Before | null
    // Given when the value arrives by flight: the code as it stood, which stays until the value lands.
    ghost?: React.ReactNode
    // when the value takes its place, in milliseconds after the start of the film
    at?: number
    isSmall?: boolean
    anchor?: Record<string, string>
}

// A part of the code that has a value: the value stands in the code as a small tile.
// When it first appears, the code it replaces squeezes into it, so the line reads like an
// equation being solved.
const ValueTile: React.FC<ValueTileProps> = ({ value, isNow = false, before = null, ghost, at = 0, isSmall = false, anchor }) => {
    const frameRef = useRef<HTMLSpanElement>(null)
    const tileRef = useRef<HTMLSpanElement>(null)
    const ghostRef = useRef<HTMLSpanElement>(null)
    const textRef = useRef<HTMLSpanElement>(null)

    useFilmParts(film => {
        const frame = frameRef.current
        if (!frame || !before) return
        const width = frame.offsetWidth
        film.add(
            frame,
            [{ width: `${Math.max(before.width, 8)}px` }, { width: `${width}px` }],
            { at, duration: TIMING.morph, easing: EASING.move },
        )
        film.add(
            ghostRef.current,
            [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.6)' }],
            { at, duration: TIMING.morph * 0.6, easing: 'ease-in' },
        )
        film.add(
            textRef.current,
            [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 0, transform: 'scale(0.4)', offset: 0.3 }, { opacity: 1, transform: 'scale(1)' }],
            { at, duration: TIMING.morph, easing: EASING.pop },
        )
        // The tile itself is not there before the value has landed.
        if (ghost) film.add(tileRef.current, [{ opacity: 0 }, { opacity: 1 }], { at, duration: 90 })
    })

    return (
        <span ref={frameRef} {...anchor} className='relative inline-block align-middle'>
            <Token ref={tileRef} value={value} isNow={isNow} className={cn('block', isSmall ? 'leading-[1.25rem]' : 'leading-[1.45]')}>
                <span ref={textRef} className='relative inline-flex'>
                    <TokenText value={value} />
                </span>
            </Token>
            {before && (
                <span
                    ref={ghostRef}
                    aria-hidden='true'
                    className='pointer-events-none absolute inset-0 flex items-center justify-center whitespace-pre font-medium text-slate-800 opacity-0'
                >
                    {ghost ?? before.text}
                </span>
            )}
        </span>
    )
}

export default ValueTile
