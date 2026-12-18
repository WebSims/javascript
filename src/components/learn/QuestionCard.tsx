import React, { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { CheckIcon, CircleHelpIcon, XIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Kbd } from '@/components/ui/kbd'
import { isMotionReduced } from '@/components/stage/motion'
import RichText from '@/components/learn/RichText'
import { Question } from '@/lessons/types'

type QuestionCardProps = {
    question: Question
    // what the learner picked. undefined: not answered yet. null: skipped.
    picked: string | null | undefined
    // goes up when the learner tries to go on without an answer
    nudges: number
    // on a narrow screen the card is low: short answers stand side by side, and no keys are shown
    isCompact: boolean
    onChoose: (choice: string) => void
    onSkip: () => void
}

// The learner says what the code will do before the computer does it. One try: then the card
// shows the right answer and why, and the run goes on to prove it.
const QuestionCard: React.FC<QuestionCardProps> = ({ question, picked, nudges, isCompact, onChoose, onSkip }) => {
    const rootRef = useRef<HTMLDivElement>(null)
    const isOpen = picked === undefined
    const isRight = picked === question.answer

    useEffect(() => {
        if (!rootRef.current || isMotionReduced()) return
        gsap.fromTo(rootRef.current, { y: 14, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(1.6)' })
    }, [question])

    // "Answer me first": the card shakes its head when the learner tries to go past it.
    useEffect(() => {
        if (!rootRef.current || nudges === 0 || !isOpen || isMotionReduced()) return
        gsap.fromTo(rootRef.current, { x: 0 }, { x: 7, duration: 0.06, ease: 'sine.inOut', yoyo: true, repeat: 5 })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [nudges])

    // The right answer pops. A wrong pick shakes.
    useEffect(() => {
        if (!rootRef.current || isOpen || isMotionReduced()) return
        const right = rootRef.current.querySelector('[data-choice="right"]')
        const wrong = rootRef.current.querySelector('[data-choice="wrong"]')
        if (right) gsap.fromTo(right, { scale: 1 }, { scale: 1.05, duration: 0.16, ease: 'power2.out', yoyo: true, repeat: 1 })
        if (wrong) gsap.fromTo(wrong, { x: 0 }, { x: 5, duration: 0.06, ease: 'sine.inOut', yoyo: true, repeat: 5 })
         
    }, [isOpen])

    return (
        <div ref={rootRef} className={cn('rounded-2xl border-2 border-blue-200 bg-blue-50/70', isCompact ? 'p-2.5' : 'p-4')}>
            {!isCompact && (
                <p className='mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-700'>
                    <CircleHelpIcon aria-hidden='true' className='size-4' />
                    What do you think?
                </p>
            )}
            <p className={cn('font-semibold text-slate-900', isCompact && 'text-sm')}><RichText text={question.ask} /></p>

            <div role='group' aria-label='Answers' className={cn('grid gap-2', isCompact ? 'mt-2' : 'mt-3', isCompact && !question.inWords && 'auto-cols-fr grid-flow-col')}>
                {question.choices.map((choice, index) => {
                    const isAnswer = choice === question.answer
                    const isPicked = choice === picked
                    return (
                        <button
                            key={choice}
                            type='button'
                            disabled={!isOpen}
                            onClick={() => onChoose(choice)}
                            data-choice={isOpen ? undefined : isAnswer ? 'right' : isPicked ? 'wrong' : undefined}
                            className={cn(
                                'flex min-h-11 items-center gap-3 rounded-xl border-2 bg-white px-3 py-2 text-left text-slate-900 outline-none transition-colors',
                                isCompact && 'text-sm',
                                !question.inWords && 'font-code font-medium',
                                isOpen && 'border-slate-200 hover:border-blue-500 hover:bg-blue-50 focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-300 active:scale-[0.98]',
                                !isOpen && isAnswer && 'border-emerald-500 bg-emerald-50',
                                !isOpen && isPicked && !isAnswer && 'border-rose-400 bg-rose-50',
                                !isOpen && !isPicked && !isAnswer && 'border-slate-200 opacity-50',
                            )}
                        >
                            {!isCompact && isOpen && <Kbd className='border border-slate-200 bg-slate-50 font-sans'>{index + 1}</Kbd>}
                            <span className='flex-1'>{choice}</span>
                            {!isOpen && isAnswer && <CheckIcon aria-label='Right answer' className='size-5 text-emerald-600' />}
                            {!isOpen && isPicked && !isAnswer && <XIcon aria-label='Your answer' className='size-5 text-rose-500' />}
                        </button>
                    )
                })}
            </div>

            {isOpen ? (
                <button type='button' onClick={onSkip} className='mt-2 rounded-sm text-xs text-slate-500 underline underline-offset-2 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'>
                    I don't know, show me
                </button>
            ) : (
                <p role='status' className={cn('text-sm text-slate-700', isCompact ? 'mt-2 leading-normal' : 'mt-3 leading-relaxed')}>
                    <strong className={cn('font-semibold', isRight ? 'text-emerald-700' : 'text-slate-900')}>
                        {isRight ? 'Right! ' : picked === null ? 'Here is the answer. ' : 'Not this time. '}
                    </strong>
                    <RichText text={question.why} />
                </p>
            )}
        </div>
    )
}

export default QuestionCard
