import React, { useLayoutEffect, useRef } from 'react'
import { Shown } from '@/core/stepViews'
import { EASING, TIMING, isMotionReduced, useStageMotion } from '@/components/stage/motion'
import Token, { TokenText } from '@/components/stage/Token'

// What stood in the code before this value: its text, and how wide it was.
export type Before = { text: string, width: number }

type ValueTileProps = {
    value: Shown
    // true for the value this step just worked out
    isNow?: boolean
    // Given when the value is new in this step: the tile then grows out of what it replaces.
    before?: Before | null
    isSmall?: boolean
    anchor?: Record<string, string>
}

const cancelAll = (animations: (Animation | undefined)[]) => animations.forEach(animation => animation?.cancel())

// A part of the code that has a value: the value stands in the code as a small tile.
// When it first appears, the code it replaces squeezes into it, so the line reads like an
// equation being solved.
const ValueTile: React.FC<ValueTileProps> = ({ value, isNow = false, before = null, isSmall = false, anchor }) => {
    const tileRef = useRef<HTMLSpanElement>(null)
    const ghostRef = useRef<HTMLSpanElement>(null)
    const textRef = useRef<HTMLSpanElement>(null)
    const { pace } = useStageMotion()
    // Only what was true when the tile first appeared matters for its entrance.
    const entrance = useRef({ before, pace })
    const ghostText = entrance.current.before?.text ?? null

    useLayoutEffect(() => {
        const tile = tileRef.current
        const { before: start, pace: speed } = entrance.current
        if (!tile || !start || isMotionReduced()) return
        const duration = TIMING.morph * speed
        const width = tile.offsetWidth
        const animations = [
            tile.animate(
                [{ width: `${Math.max(start.width, 8)}px` }, { width: `${width}px` }],
                { duration, easing: EASING.move },
            ),
            ghostRef.current?.animate(
                [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.6)' }],
                { duration: duration * 0.6, easing: 'ease-in', fill: 'forwards' },
            ),
            textRef.current?.animate(
                [{ opacity: 0, transform: 'scale(0.4)' }, { opacity: 0, transform: 'scale(0.4)', offset: 0.3 }, { opacity: 1, transform: 'scale(1)' }],
                { duration, easing: EASING.pop },
            ),
        ]
        return () => cancelAll(animations)
    }, [])

    return (
        <Token ref={tileRef} value={value} isNow={isNow} {...anchor} className={isSmall ? 'leading-[1.25rem]' : 'leading-[1.45]'}>
            {ghostText !== null && (
                <span ref={ghostRef} aria-hidden='true' className='absolute inset-0 flex items-center justify-center font-medium text-slate-800 opacity-0'>
                    {ghostText}
                </span>
            )}
            <span ref={textRef} className='relative inline-flex'>
                <TokenText value={value} />
            </span>
        </Token>
    )
}

export default ValueTile
