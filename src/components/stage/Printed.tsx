import React, { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '@/lib/utils'

// The canvas shows the newest lines the program printed, at most this many.
const PRINTED_LINES = 30

type PrintedProps = {
    // everything the program has printed so far, oldest first
    lines: string[]
    isNarrow: boolean
    // on a narrow screen: no buttons stand beside it, so the line can be as wide as the canvas
    isAlone?: boolean
}

// What the program printed so far, in a corner of the canvas. On a narrow screen there is no
// free corner: only the newest line shows, beside the buttons, and a tap opens the rest.
const Printed: React.FC<PrintedProps> = ({ lines, isNarrow, isAlone = false }) => {
    const [isOpen, setIsOpen] = useState(false)
    if (lines.length === 0) return null

    const handleToggle = () => setIsOpen(!isOpen)
    const heading = <h3 className='text-xs font-semibold uppercase tracking-wide text-slate-400'>Printed</h3>
    const list = (
        <>
            {lines.length > PRINTED_LINES && <p className='text-xs text-slate-400'>{lines.length - PRINTED_LINES} lines before these</p>}
            <pre className='whitespace-pre-wrap wrap-anywhere font-mono text-sm text-slate-800'>{lines.slice(-PRINTED_LINES).join('\n')}</pre>
        </>
    )

    if (!isNarrow) {
        return (
            <div data-no-drag='' className='absolute bottom-3 left-3 max-w-sm cursor-default rounded-xl border border-slate-200 bg-white/95 p-3 shadow-sm'>
                <div className='mb-1'>{heading}</div>
                {list}
            </div>
        )
    }

    return (
        <div
            data-no-drag=''
            className={cn(
                'absolute left-3 cursor-default rounded-xl border border-slate-200 bg-white/95 shadow-sm',
                // Open: over the canvas, above the buttons. Shut: one line beside them. On a small
                // screen the buttons stand at the bottom right and are 200px wide (see StageControls).
                isOpen ? 'bottom-16 right-3 flex max-h-[50%] flex-col' : isAlone ? 'bottom-2 right-3' : 'bottom-3 right-52 sm:right-3',
            )}
        >
            <button
                type='button'
                onClick={handleToggle}
                aria-expanded={isOpen}
                aria-label={isOpen ? 'Show only the newest printed line' : `Show all ${lines.length} printed lines`}
                className={cn('flex w-full touch-manipulation items-center gap-2 px-3 text-left', isOpen ? 'h-9 shrink-0' : 'h-11')}
            >
                {isOpen ? heading : (
                    <span className='min-w-0 flex-1'>
                        <span className='block text-[10px] font-semibold uppercase leading-3 tracking-wide text-slate-400'>Printed</span>
                        <span className='block truncate font-mono text-sm leading-5 text-slate-800'>{lines[lines.length - 1]}</span>
                    </span>
                )}
                {isOpen
                    ? <ChevronDown aria-hidden='true' className='ml-auto h-4 w-4 shrink-0 text-slate-400' />
                    : lines.length > 1 && <ChevronUp aria-hidden='true' className='h-4 w-4 shrink-0 text-slate-400' />}
            </button>
            {isOpen && <div className='min-h-0 touch-pan-y overflow-y-auto px-3 pb-3'>{list}</div>}
        </div>
    )
}

export default Printed
