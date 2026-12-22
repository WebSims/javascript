import React from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { CheckIcon, XIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Kbd } from '@/components/ui/kbd'
import { ChoiceQuestion } from '@/lessons/types'

export type ExerciseProps<Kind, Pick> = {
    question: Kind
    // what the learner has picked so far
    pick: Pick | undefined
    // false once the answer was checked: `pick` is then what they answered, and `truth` shows
    isOpen: boolean
    isCompact: boolean
    onPick: (pick: Pick) => void
}

type ChoiceExerciseProps = ExerciseProps<ChoiceQuestion, string> & {
    // one answer under the other on a narrow screen too: for answers as long as a line of code
    isStacked?: boolean
}

// How many letters an answer may have to stand in a row of 2, 3 or 4 answers on the
// narrowest phone (320 px wide).
const ROW_LETTERS: Record<number, number> = { 2: 11, 3: 6, 4: 3 }

// Pick one answer of a few. A press only picks: the Check button decides.
const ChoiceExercise: React.FC<ChoiceExerciseProps> = ({ question, pick, isOpen, isCompact, isStacked = false, onPick }) => {
    useHotkeys('1, 2, 3, 4', event => {
        const choice = question.choices[Number(event.key) - 1]
        if (choice) onPick(choice)
    }, { enabled: isOpen }, [question, onPick])

    // On a small screen, short answers in code stand side by side. An answer that would not fit
    // on one line in its column sends all of them below each other.
    const longest = Math.max(...question.choices.map(choice => choice.length))
    const isRow = isCompact && !question.inWords && !isStacked && longest <= (ROW_LETTERS[question.choices.length] ?? 0)

    return (
        <div role='group' aria-label='Answers' className={cn('grid', isCompact && !isRow ? 'gap-1.5' : 'gap-2', isRow && 'auto-cols-fr grid-flow-col')}>
            {question.choices.map((choice, index) => {
                const isAnswer = choice === question.answer
                const isPicked = choice === pick
                return (
                    <button
                        key={choice}
                        type='button'
                        aria-pressed={isPicked}
                        disabled={!isOpen}
                        onClick={() => onPick(choice)}
                        data-mark={isOpen ? undefined : isAnswer ? 'right' : isPicked ? 'wrong' : undefined}
                        className={cn(
                            'flex items-center gap-3 rounded-xl border-2 border-b-4 bg-white px-3 py-1.5 text-left text-slate-900 outline-none transition-colors',
                            // answers below each other on a small screen are a little lower, so the links under them stay in view
                            isCompact && !isRow ? 'min-h-10' : 'min-h-11',
                            isCompact && 'text-sm',
                            !question.inWords && 'font-code font-medium',
                            isOpen && !isPicked && 'border-slate-200 hover:border-blue-300 hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-300 active:translate-y-0.5 active:border-b-2',
                            isOpen && isPicked && 'border-blue-500 bg-blue-50 text-blue-900 focus-visible:ring-2 focus-visible:ring-blue-300',
                            !isOpen && isAnswer && 'border-emerald-500 bg-emerald-50',
                            !isOpen && isPicked && !isAnswer && 'border-rose-400 bg-rose-50',
                            !isOpen && !isPicked && !isAnswer && 'border-slate-200 opacity-50',
                        )}
                    >
                        {!isCompact && isOpen && <Kbd className={cn('border font-sans', isPicked ? 'border-blue-300 bg-white text-blue-700' : 'border-slate-200 bg-slate-50')}>{index + 1}</Kbd>}
                        <span className='flex-1'>{choice}</span>
                        {!isOpen && isAnswer && <CheckIcon aria-label='Right answer' className='size-5 shrink-0 text-emerald-600' />}
                        {!isOpen && isPicked && !isAnswer && <XIcon aria-label='Your answer' className='size-5 shrink-0 text-rose-500' />}
                    </button>
                )
            })}
        </div>
    )
}

export default ChoiceExercise
