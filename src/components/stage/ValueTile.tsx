import React, { useLayoutEffect, useRef } from 'react'
import { cn } from '@/lib/utils'
import { TONE_CLASSES, Tone, getObjectColor } from '@/components/stage/colors'
import { EASING, TIMING, isMotionReduced, useStageMotion } from '@/components/stage/motion'

// What stood in the code before this value: its text, and how wide it was.
export type Before = { text: string, width: number }

type ValueTileProps = {
    text: string
    tone: Tone
    objectRef?: number
    // Given when the value is new in this step: the tile then grows out of what it replaces.
    before?: Before | null
    isSmall?: boolean
    anchor?: Record<string, string>
}

const cancelAll = (animations: (Animation | undefined)[]) => animations.forEach(animation => animation?.cancel())

// A part of the code that has a value: the value stands in the code as a small tile.
// When it first appears, the code it replaces squeezes into it, so the line reads like an
// equation being solved.
const ValueTile: React.FC<ValueTileProps> = ({ text, tone, objectRef, before = null, isSmall = false, anchor }) => {
    const tileRef = useRef<HTMLSpanElement>(null)
    const ghostRef = useRef<HTMLSpanElement>(null)
    const textRef = useRef<HTMLSpanElement>(null)
    const { pace } = useStageMotion()
    // Only what was true when the tile first appeared matters for its entrance.
    const entrance = useRef({ before, pace })
    const ghostText = entrance.current.before?.text ?? null
    const color = objectRef !== undefined ? getObjectColor(objectRef) : null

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
        <span
            ref={tileRef}
            {...anchor}
            className={cn(
                'relative inline-block overflow-hidden whitespace-nowrap rounded-md px-1.5 text-center align-middle font-bold transition-colors duration-300',
                isSmall ? 'leading-6' : 'leading-[1.55]',
                color ? 'border-2 bg-white' : TONE_CLASSES[tone],
            )}
            style={color ? { borderColor: color, color } : undefined}
        >
            {ghostText !== null && (
                <span ref={ghostRef} aria-hidden='true' className='absolute inset-0 flex items-center justify-center font-medium opacity-0'>
                    {ghostText}
                </span>
            )}
            <span ref={textRef} className='inline-flex items-center gap-1'>
                {color && <span className='h-2.5 w-2.5 rounded-full' style={{ backgroundColor: color }} />}
                {text}
            </span>
        </span>
    )
}

export default ValueTile
