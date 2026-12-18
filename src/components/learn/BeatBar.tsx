import React from 'react'
import { cn } from '@/lib/utils'
import { Answer } from '@/containers/learn/useLessonRun'
import { Beat } from '@/lessons/types'

type BeatBarProps = {
    beats: Beat[]
    beatIndex: number
    answers: Record<number, Answer>
    isDisabled: boolean
    onJump: (beatIndex: number) => void
    className?: string
}

// How far the lesson is: one bar, cut into its parts. A part fills when the learner gets to
// it, green or red where its question was answered. A press goes to the start of that part.
const BeatBar: React.FC<BeatBarProps> = ({ beats, beatIndex, answers, isDisabled, onJump, className }) => (
    <div role='group' aria-label='Parts of this lesson' className={cn('flex w-full items-center gap-1', className)}>
        {beats.map((beat, index) => {
            const answer = answers[index]
            const isReached = index <= beatIndex
            return (
                <button
                    key={index}
                    type='button'
                    disabled={isDisabled}
                    onClick={() => onJump(index)}
                    aria-label={`Part ${index + 1} of ${beats.length}${beat.question ? answer ? answer.isRight ? ', answered right' : ', answered wrong' : ', with a question' : ''}`}
                    aria-current={index === beatIndex ? 'step' : undefined}
                    className='group flex h-6 min-w-0 flex-1 items-center outline-none'
                >
                    <span
                        className={cn(
                            'block w-full rounded-full transition-all duration-300 group-hover:h-3.5 group-focus-visible:ring-2 group-focus-visible:ring-blue-400 group-focus-visible:ring-offset-2',
                            index === beatIndex ? 'h-3.5' : 'h-2.5',
                            !isReached && 'bg-slate-200',
                            isReached && !answer && 'bg-blue-600',
                            isReached && answer?.isRight && 'bg-emerald-500',
                            isReached && answer && !answer.isRight && 'bg-rose-400',
                            !isReached && beat.question && 'shadow-[inset_0_0_0_2px_var(--color-slate-300)] bg-white',
                        )}
                    />
                </button>
            )
        })}
    </div>
)

export default BeatBar
