import React, { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { CircleCheckIcon, CircleXIcon, FlameIcon, LightbulbIcon, ZapIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { isMotionReduced } from '@/components/stage/motion'
import RichText from '@/components/learn/RichText'
import { getVerdict } from '@/components/learn/verdict'
import { Answer } from '@/containers/learn/useLessonRun'
import { XP } from '@/lessons/progress'

type FeedbackProps = {
    answer: Answer
    // the right answer in words, and why it is right
    truthText: string
    // the right answer is a plain sentence, not code
    isInWords?: boolean
    why: string
    // right answers in a row, this one counted
    combo: number
    isCompact: boolean
    // the points a right answer gave: a lesson's own when not said, and no chip for 0
    xp?: number
}

// What the learner hears back after a check: right or not, the right answer when they missed
// it, and why. It slides up from the bottom, above the button that goes on.
const Feedback: React.FC<FeedbackProps> = ({ answer, truthText, isInWords = false, why, combo, isCompact, xp = XP.answer }) => {
    const rootRef = useRef<HTMLDivElement>(null)
    const wasSkipped = answer.picked === null
    const { isRight } = answer

    useEffect(() => {
        if (!rootRef.current || isMotionReduced()) return
        gsap.fromTo(rootRef.current, { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.3, ease: 'power3.out' })
        const chips = rootRef.current.querySelectorAll('[data-chip]')
        if (chips.length > 0) gsap.fromTo(chips, { scale: 0 }, { scale: 1, duration: 0.4, ease: 'back.out(2.5)', stagger: 0.1, delay: 0.15 })
    }, [])

    const Icon = isRight ? CircleCheckIcon : wasSkipped ? LightbulbIcon : CircleXIcon

    return (
        <div
            ref={rootRef}
            role='status'
            className={cn(
                'rounded-2xl',
                isCompact ? 'px-3 py-2' : 'px-4 py-3',
                isRight ? 'bg-emerald-100 text-emerald-950' : wasSkipped ? 'bg-amber-100 text-amber-950' : 'bg-rose-100 text-rose-950',
            )}
        >
            <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                <Icon aria-hidden='true' className={cn('size-5 shrink-0', isRight ? 'text-emerald-600' : wasSkipped ? 'text-amber-600' : 'text-rose-600')} />
                <strong className='text-base font-bold'>
                    {getVerdict(answer, combo)}
                </strong>
                {isRight && xp > 0 && (
                    <span data-chip='' className='ml-auto inline-flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-xs font-bold text-emerald-800'>
                        <ZapIcon aria-hidden='true' className='size-3.5 fill-amber-400 text-amber-500' />
                        +{xp} XP
                    </span>
                )}
                {isRight && combo >= 2 && (
                    <span data-chip='' className={cn('inline-flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-xs font-bold text-orange-700', xp === 0 && 'ml-auto')}>
                        <FlameIcon aria-hidden='true' className='size-3.5 fill-orange-400 text-orange-500' />
                        {combo} in a row
                    </span>
                )}
            </div>
            {!isRight && (
                <p className='mt-1 text-sm font-semibold'>
                    Right answer: {isInWords ? <span className='font-bold'>{truthText}</span> : <code className='rounded-md bg-white/70 px-1.5 py-0.5 font-code text-[0.92em]'>{truthText}</code>}
                </p>
            )}
            <p className={cn('mt-1 text-sm', isCompact ? 'leading-normal' : 'leading-relaxed')}><RichText text={why} /></p>
        </div>
    )
}

export default Feedback
