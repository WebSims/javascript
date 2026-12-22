import React, { useLayoutEffect, useRef } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { CheckIcon, PlayIcon, XIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ExerciseProps } from '@/components/learn/ChoiceExercise'
import { isCodeLine } from '@/lessons/beats'
import { LineQuestion } from '@/lessons/types'

type LineExerciseProps = ExerciseProps<LineQuestion, number> & {
    lines: string[]
    // the line the computer is on now, and the one it goes to next
    nowLine: number
    truth: number
    // the list is low and scrolls by itself, around the line the computer is on: for a question
    // in the low card of a small phone
    isLow?: boolean
}

// Tap the line the computer runs next: the learner is the computer for one step.
const LineExercise: React.FC<LineExerciseProps> = ({ pick, isOpen, isCompact, isLow = false, lines, nowLine, truth, onPick }) => {
    const listRef = useRef<HTMLDivElement>(null)
    const canPick = (line: number) => isOpen && line !== nowLine && isCodeLine(lines[line] ?? '')

    // A low list opens with the line the computer is on in its middle: the next line is mostly
    // close by, above or below.
    useLayoutEffect(() => {
        const list = listRef.current
        const now = list?.children[nowLine] as HTMLElement | undefined
        if (!list || !now || !isLow) return
        list.scrollTop = now.offsetTop - list.offsetTop - (list.clientHeight - now.offsetHeight) / 2
    }, [isLow, nowLine, lines])

    useHotkeys('1, 2, 3, 4, 5, 6, 7, 8, 9', event => {
        const line = Number(event.key) - 1
        if (canPick(line)) onPick(line)
    }, { enabled: isOpen }, [lines, nowLine, isOpen, onPick])

    return (
        <div
            ref={listRef}
            role='group'
            aria-label='The lines of the code'
            className={cn(
                'overflow-x-auto rounded-xl bg-slate-900 py-1.5 font-code text-[13px] text-slate-100 [font-variant-ligatures:none]',
                // what the low card of a small phone leaves for the list, so the card itself does not scroll
                isLow && 'max-h-[calc(56dvh-11.5rem)] min-h-28 overflow-y-auto',
            )}
        >
            {lines.map((line, index) => {
                const isNow = index === nowLine
                const isPicked = index === pick
                const isAnswer = !isOpen && index === truth
                const isWrong = !isOpen && isPicked && index !== truth
                // The marks stand in front of the line, so a long line can't push them out of sight.
                const row = (
                    <>
                        <span className='sticky left-0 flex w-7 shrink-0 items-center justify-end self-stretch pr-2 text-xs text-slate-500'>
                            {isNow && <PlayIcon aria-label='The computer is here' className='size-3 fill-amber-400 text-amber-400' />}
                            {isAnswer && <CheckIcon aria-label='Right answer' className='size-4 text-emerald-400' strokeWidth={3} />}
                            {isWrong && <XIcon aria-label='Your answer' className='size-4 text-rose-400' strokeWidth={3} />}
                            {!isNow && !isAnswer && !isWrong && <span aria-hidden='true'>{index + 1}</span>}
                        </span>
                        <span className='flex-1 whitespace-pre pr-3'>{line || ' '}</span>
                    </>
                )
                const height = isCompact ? 'min-h-7' : 'min-h-8'
                if (!canPick(index) && !isAnswer && !isWrong) {
                    return <div key={index} className={cn('flex w-max min-w-full items-center', height, isNow ? 'bg-amber-400/10' : !isOpen && 'opacity-60')}>{row}</div>
                }
                return (
                    <button
                        key={index}
                        type='button'
                        aria-pressed={isPicked}
                        aria-label={`Line ${index + 1}: ${line.trim()}`}
                        disabled={!isOpen}
                        onClick={() => onPick(index)}
                        data-mark={isAnswer ? 'right' : isWrong ? 'wrong' : undefined}
                        className={cn(
                            'flex w-max min-w-full items-center text-left outline-none transition-colors',
                            height,
                            isOpen && !isPicked && 'hover:bg-white/10 focus-visible:bg-white/10',
                            isOpen && isPicked && 'bg-blue-500/45 shadow-[inset_3px_0_0_var(--color-blue-400)]',
                            isAnswer && 'bg-emerald-500/30 shadow-[inset_3px_0_0_var(--color-emerald-400)]',
                            isWrong && 'bg-rose-500/30 shadow-[inset_3px_0_0_var(--color-rose-400)]',
                        )}
                    >
                        {row}
                    </button>
                )
            })}
        </div>
    )
}

export default LineExercise
