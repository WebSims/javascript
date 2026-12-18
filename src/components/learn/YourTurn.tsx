import React, { useId, useState } from 'react'
import { CircleCheckIcon, LightbulbIcon, RotateCcwIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Spinner } from '@/components/ui/spinner'
import RichText from '@/components/learn/RichText'
import { TryState } from '@/containers/learn/useLessonRun'
import { Lesson } from '@/lessons/types'

type YourTurnProps = {
    lesson: Lesson
    draft: string
    tryState: TryState
    onChange: (code: string) => void
}

const LINK = 'inline-flex items-center gap-1.5 rounded-sm text-xs text-slate-500 underline underline-offset-2 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'

// The learner changes the lesson's code to reach a goal. The code runs as they type, and the
// engine says whether the goal is reached: the canvas shows the new run.
const YourTurn: React.FC<YourTurnProps> = ({ lesson, draft, tryState, onChange }) => {
    const editorId = useId()
    const [help, setHelp] = useState<'none' | 'hint'>('none')
    const { challenge } = lesson
    const rows = Math.max(4, draft.split('\n').length)

    const handleChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => onChange(event.target.value)

    return (
        <div>
            <h2 className='text-xs font-semibold uppercase tracking-wide text-amber-700'>Your turn</h2>
            <p className='mt-1 text-sm font-medium leading-relaxed text-slate-900'><RichText text={challenge.task} /></p>

            <label htmlFor={editorId} className='sr-only'>The code of this lesson. Change it here.</label>
            <textarea
                id={editorId}
                value={draft}
                onChange={handleChange}
                rows={rows}
                spellCheck={false}
                autoCapitalize='off'
                autoCorrect='off'
                autoComplete='off'
                wrap='off'
                className={cn(
                    'mt-3 block w-full resize-none overflow-x-auto rounded-xl border-2 bg-slate-900 p-3 font-code text-sm leading-6 text-slate-50 caret-amber-300 outline-none [font-variant-ligatures:none]',
                    tryState.status === 'reached' ? 'border-emerald-500' : tryState.status === 'broken' ? 'border-rose-400' : 'border-slate-700 focus:border-blue-500',
                )}
            />

            <div role='status' className='mt-2 min-h-10 text-sm leading-relaxed'>
                {tryState.status === 'checking' && <span className='flex items-center gap-2 text-slate-500'><Spinner />Running your code…</span>}
                {tryState.status === 'broken' && <span className='text-rose-700'>{tryState.message}</span>}
                {tryState.status === 'not-yet' && (
                    <span className='text-slate-600'>
                        <RichText text={tryState.value === undefined
                            ? `Not there yet. There is no \`${challenge.goal.variable}\` with a value at the end.`
                            : `Not there yet. Right now \`${challenge.goal.variable}\` ends as \`${tryState.value}\`.`}
                        />
                    </span>
                )}
                {tryState.status === 'reached' && (
                    <span className='flex items-start gap-2 font-medium text-emerald-700'>
                        <CircleCheckIcon aria-hidden='true' className='mt-0.5 size-4 shrink-0' />
                        <RichText text={`You did it! \`${challenge.goal.variable}\` ends as \`${challenge.goal.equals}\`. Press play to watch your own program run.`} />
                    </span>
                )}
            </div>

            {help === 'hint' && (
                <p className='mt-1 rounded-xl bg-amber-50 px-3 py-2 text-sm leading-relaxed text-slate-800'>
                    <RichText text={challenge.hint} />
                </p>
            )}

            <div className='mt-2 flex flex-wrap gap-x-4 gap-y-1'>
                {help === 'none' && tryState.status !== 'reached' && (
                    <button type='button' onClick={() => setHelp('hint')} className={LINK}>
                        <LightbulbIcon aria-hidden='true' className='size-3.5' />
                        Give me a hint
                    </button>
                )}
                {help === 'hint' && tryState.status !== 'reached' && (
                    <button type='button' onClick={() => onChange(challenge.solution)} className={LINK}>
                        Show me an answer
                    </button>
                )}
                {draft !== lesson.code && (
                    <button type='button' onClick={() => onChange(lesson.code)} className={LINK}>
                        <RotateCcwIcon aria-hidden='true' className='size-3.5' />
                        Undo my changes
                    </button>
                )}
            </div>
        </div>
    )
}

export default YourTurn
