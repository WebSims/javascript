import React from 'react'
import { ArrowRight, History, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { StepViews } from '@/core/stepViews'
import Token, { TokenText } from '@/components/stage/Token'
import { fitValue } from '@/components/stage/geometry'

// The variable whose history is open: its name, and the call whose memory it is in.
export type Watched = {
    callId: number
    name: string
}

// A longer value is cut in the history.
const MAX_TEXT = 14

type ValueHistoryProps = {
    views: StepViews
    watched: Watched
    // the step on the screen: the history goes up to it
    step: number
    isNarrow: boolean
    // the list of what waits to run stands at the right side
    hasSidePanel: boolean
    onJump: (step: number) => void
    onClose: () => void
}

// Every value a variable has held so far, oldest first, in a corner of the canvas. It opens
// with a tap on the variable and stays while the program goes on, so the values line up one
// after the other. A tap on a value goes back to the step that put it there.
const ValueHistory: React.FC<ValueHistoryProps> = ({ views, watched, step, isNarrow, hasSidePanel, onJump, onClose }) => {
    const { changes, earlier } = views.historyOf(watched.callId, watched.name, step)
    const call = views.tree.calls.get(watched.callId)
    const owner = !call || call.depth === 0 ? 'the main program' : call.title
    const said = changes.length === 0
        ? `${watched.name} has no value yet`
        : `${watched.name} held ${changes.map(change => change.value.text).join(', then ')}`

    return (
        <section
            data-no-drag=''
            data-history={watched.name}
            aria-label={`History of ${watched.name} in ${owner}: ${said}.`}
            className={cn(
                'absolute z-30 cursor-default rounded-xl border border-slate-200 bg-white p-2.5 shadow-md',
                isNarrow ? 'inset-x-2 top-12' : cn('bottom-3 max-w-[min(34rem,60%)]', hasSidePanel ? 'left-1/2 -translate-x-1/2' : 'right-3'),
            )}
        >
            <header className='flex items-center gap-1.5'>
                <History aria-hidden='true' className='h-3.5 w-3.5 shrink-0 text-indigo-500' />
                <h3 className='min-w-0 flex-1 truncate text-xs font-semibold text-slate-500'>
                    Every value of <span className='font-code text-slate-800'>{watched.name}</span>
                    <span className='font-normal'> in {owner}</span>
                </h3>
                <button
                    type='button'
                    onClick={onClose}
                    aria-label={`Close the history of ${watched.name}`}
                    className='-m-1 flex size-7 shrink-0 touch-manipulation items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600'
                >
                    <X aria-hidden='true' className='h-4 w-4' />
                </button>
            </header>

            {changes.length === 0 ? (
                <p className='mt-1.5 text-sm text-slate-500'>No value yet. Step on and it shows up here.</p>
            ) : (
                <ol className='mt-1.5 flex flex-wrap items-end gap-x-1 gap-y-2'>
                    {earlier > 0 && <li className='self-center pr-1 text-xs text-slate-400'>{earlier} earlier …</li>}
                    {changes.map((change, position) => {
                        const isLast = position === changes.length - 1
                        return (
                            <li key={change.index} className='flex items-end gap-1'>
                                <button
                                    type='button'
                                    onClick={() => onJump(change.index)}
                                    title={`Go to the step that put ${change.value.text} in ${watched.name}`}
                                    className={cn(
                                        'flex touch-manipulation flex-col items-center gap-0.5 rounded-lg px-1 pb-0.5 pt-1 hover:bg-slate-100',
                                        isLast ? 'bg-amber-50 ring-2 ring-amber-300' : 'opacity-80 hover:opacity-100',
                                    )}
                                >
                                    <Token value={change.value} className='block min-w-8 text-sm leading-6'>
                                        <TokenText value={change.value} text={fitValue(change.value, MAX_TEXT)} />
                                    </Token>
                                    <span className='text-[10px] font-medium leading-3 text-slate-400'>
                                        {isLast ? 'now' : change.line !== undefined ? `line ${change.line}` : 'start'}
                                    </span>
                                </button>
                                {!isLast && <ArrowRight aria-hidden='true' className='mb-4 h-3 w-3 shrink-0 text-slate-300' />}
                            </li>
                        )
                    })}
                </ol>
            )}
        </section>
    )
}

export default ValueHistory
