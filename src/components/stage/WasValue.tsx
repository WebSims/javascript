import React, { useRef } from 'react'
import { ArrowRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Shown } from '@/core/stepViews'
import { TIMING, useFilmParts } from '@/components/stage/motion'
import Token, { TokenText } from '@/components/stage/Token'

type WasValueProps = {
    value: Shown
    text: string
    // when the new value takes its place, in milliseconds after the start of the film
    at: number
    // The step that showed it is over: it fades away.
    isLeaving?: boolean
}

// What a slot held until this step: small, pale and crossed out, with an arrow to the new value.
// It stays for as long as the step is on the screen, so a change can be read, not only seen.
const WasValue: React.FC<WasValueProps> = ({ value, text, at, isLeaving = false }) => {
    const rootRef = useRef<HTMLSpanElement>(null)

    useFilmParts(film => {
        if (isLeaving) {
            film.add(rootRef.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 160 })
            return
        }
        // The old value steps aside when the new one lands.
        film.add(
            rootRef.current,
            [{ opacity: 0, transform: 'translateX(18px) scale(1.3)' }, { opacity: 1, transform: 'translateX(0) scale(1)' }],
            { at, duration: TIMING.pop, easing: 'ease-out' },
        )
    })

    return (
        <span
            ref={rootRef}
            data-was=''
            aria-hidden='true'
            className={cn('pointer-events-none flex shrink-0 items-center gap-1', isLeaving && 'opacity-0')}
        >
            <span className='relative block opacity-75 saturate-50'>
                <Token value={value} className='block text-xs leading-[1.125rem]'>
                    <TokenText value={value} text={text} />
                </Token>
                <span className='absolute -inset-x-0.5 top-1/2 h-0.5 -translate-y-1/2 -rotate-6 rounded-full bg-slate-600' />
            </span>
            <ArrowRight className='h-3 w-3 shrink-0 text-slate-400' strokeWidth={3} />
        </span>
    )
}

export default WasValue
