import React, { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { CircleHelpIcon, LayoutGridIcon, ListOrderedIcon, LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { isMotionReduced } from '@/components/stage/motion'
import BoxesExercise from '@/components/learn/BoxesExercise'
import ChoiceExercise from '@/components/learn/ChoiceExercise'
import LineExercise from '@/components/learn/LineExercise'
import RichText from '@/components/learn/RichText'
import { Answer } from '@/containers/learn/useLessonRun'
import { Asked } from '@/lessons/beats'
import { Picked, Question } from '@/lessons/types'

type QuestionCardProps = {
    question: Question
    asked: Asked
    // what the learner has picked so far, before the check
    pick: Picked | undefined
    // undefined until the answer is checked
    answer: Answer | undefined
    // goes up when the learner tries to go on without an answer
    nudges: number
    // on a narrow screen the card is low: no label, and no keys are shown
    isCompact: boolean
    // only the answers, with no frame and no question: for where the question stands elsewhere
    // and every bit of room counts
    isBare?: boolean
    onPick: (pick: Picked) => void
    onSkip: () => void
    // where the coach's words are not on the card with the question: the way back to them
    onBack?: () => void
    backLabel?: string
}

const LINK = 'rounded-sm text-xs text-slate-500 underline underline-offset-2 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'

const KINDS: Record<Question['kind'], { label: string, icon: LucideIcon }> = {
    choice: { label: 'What do you think?', icon: CircleHelpIcon },
    boxes: { label: 'Fill the memory', icon: LayoutGridIcon },
    line: { label: 'Be the computer', icon: ListOrderedIcon },
}

// The learner says what the code will do before the computer does it: they pick, then they
// check. One try. Then the card marks what was right, and the run goes on to prove it.
const QuestionCard: React.FC<QuestionCardProps> = ({ question, asked, pick, answer, nudges, isCompact, isBare = false, onPick, onSkip, onBack, backLabel = 'Read the tip again' }) => {
    const rootRef = useRef<HTMLDivElement>(null)
    const isOpen = answer === undefined
    const shown = isOpen ? pick : answer.picked ?? undefined
    const { label, icon: Icon } = KINDS[question.kind]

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

    // What was right pops. What was wrong shakes.
    useEffect(() => {
        if (!rootRef.current || isOpen || isMotionReduced()) return
        const right = rootRef.current.querySelectorAll('[data-mark="right"]')
        const wrong = rootRef.current.querySelectorAll('[data-mark="wrong"]')
        if (right.length > 0) gsap.fromTo(right, { scale: 1 }, { scale: 1.06, duration: 0.16, ease: 'power2.out', yoyo: true, repeat: 1, stagger: 0.08 })
        if (wrong.length > 0) gsap.fromTo(wrong, { x: 0 }, { x: 5, duration: 0.06, ease: 'sine.inOut', yoyo: true, repeat: 5 })
    }, [isOpen])

    return (
        <div ref={rootRef} className={cn(!isBare && 'rounded-2xl border-2 border-blue-200 bg-blue-50/70', !isBare && (isCompact ? 'p-2.5' : 'p-4'))}>
            {!isCompact && !isBare && (
                <p className='mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-blue-700'>
                    <Icon aria-hidden='true' className='size-4' />
                    {label}
                </p>
            )}
            {!isBare && <p className={cn('font-semibold text-slate-900', isCompact ? 'mb-2 text-sm' : 'mb-3')}><RichText text={question.ask} /></p>}

            <div data-exercise=''>
            {question.kind === 'choice' && (
                <ChoiceExercise question={question} pick={shown as string | undefined} isOpen={isOpen} isCompact={isCompact} onPick={onPick} />
            )}
            {question.kind === 'boxes' && (
                <BoxesExercise
                    question={question}
                    pick={shown as string[] | undefined}
                    isOpen={isOpen}
                    isCompact={isCompact}
                    tiles={asked.tiles}
                    truth={asked.truth as string[]}
                    onPick={onPick}
                />
            )}
            {question.kind === 'line' && (
                <LineExercise
                    question={question}
                    pick={shown as number | undefined}
                    isOpen={isOpen}
                    isCompact={isCompact}
                    isLow={isCompact}
                    lines={asked.lines}
                    nowLine={asked.nowLine}
                    truth={asked.truth as number}
                    onPick={onPick}
                />
            )}

            </div>

            {isOpen && (
                <div className='mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1'>
                    <button type='button' onClick={onSkip} className={LINK}>
                        I don't know, show me
                    </button>
                    {onBack && (
                        <button type='button' onClick={onBack} className={LINK}>
                            {backLabel}
                        </button>
                    )}
                </div>
            )}
        </div>
    )
}

export default QuestionCard
