import React, { useRef } from 'react'
import { cn } from '@/lib/utils'
import { Shown } from '@/core/stepViews'
import { TIMING, useFilmParts } from '@/components/stage/motion'
import { INKS } from '@/components/stage/boxLooks'
import Token, { TokenText } from '@/components/stage/Token'
import { isPrinted } from '@/components/stage/tray'

type WasValueProps = {
    value: Shown
    text: string
    // when the new value takes its place, in milliseconds after the start of the film
    at: number
    // The step that showed it is over: it fades away.
    isLeaving?: boolean
}

// What a box held until this step: the old sheet of paper, small, pale and crossed out, beside the box.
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
            [{ opacity: 0, transform: 'translateX(-30px) scale(1.3)' }, { opacity: 1, transform: 'translateX(0) scale(1)' }],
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
            <span className='relative block opacity-70'>
                {isPrinted(value)
                    ? <span className='block rounded-[2px] bg-[#fffefa] px-1.5 font-code text-xs font-bold leading-[1.125rem] shadow-[0_1px_3px_rgba(30,18,4,0.4)]' style={{ color: INKS[value.type] }}>{text}</span>
                    : <Token value={value} className='block text-sm leading-none'><TokenText value={value} text={text} /></Token>}
                <span className='absolute -inset-x-0.5 top-1/2 h-0.5 -translate-y-1/2 -rotate-6 rounded-full bg-slate-600' />
            </span>
        </span>
    )
}

export default WasValue
