import React, { useEffect, useRef } from 'react'
import { CircleCheckIcon, ZapIcon } from 'lucide-react'
import RichText from '@/components/learn/RichText'
import { throwConfetti } from '@/components/learn/confetti'

type SolvedNoteProps = {
    // the points it gave, or 0 when it was solved before
    xp: number
    // what the exercise taught
    learned: string
}

// What the learner gets back when a reading, a puzzle or a bug hunt is solved: a small party, the points,
// and what it taught.
const SolvedNote: React.FC<SolvedNoteProps> = ({ xp, learned }) => {
    const rootRef = useRef<HTMLDivElement>(null)

    useEffect(() => {
        throwConfetti(rootRef.current)
    }, [])

    return (
        <div ref={rootRef} className='rounded-2xl bg-emerald-100 px-4 py-3 text-emerald-950'>
            <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                <CircleCheckIcon aria-hidden='true' className='size-5 shrink-0 text-emerald-600' />
                <strong className='text-base font-bold'>Solved!</strong>
                {xp > 0 && (
                    <span className='ml-auto inline-flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-xs font-bold text-emerald-800'>
                        <ZapIcon aria-hidden='true' className='size-3.5 fill-amber-400 text-amber-500' />
                        +{xp} XP
                    </span>
                )}
            </div>
            <p className='mt-1 text-sm leading-relaxed'><RichText text={learned} /></p>
        </div>
    )
}

export default SolvedNote
