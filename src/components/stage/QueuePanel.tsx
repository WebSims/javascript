import React, { useState } from 'react'
import { ChevronDown, ChevronUp, Clock, ListOrdered, Play } from 'lucide-react'
import { cn } from '@/lib/utils'
import { QueueItem, QueuesView } from '@/core/stepViews'
import { fitValue } from '@/components/stage/geometry'
import Token, { TokenText } from '@/components/stage/Token'

// How wide the list is on a wide screen. The camera keeps this much of the screen free for it.
export const QUEUE_PANEL_WIDTH = 264

const MAX_VALUE_LENGTH = 9

type QueuePanelProps = {
    queues: QueuesView
    isNarrow: boolean
}

type RowProps = {
    item: QueueItem
    // what stands in front: its place in the queue, or the time a timer is due at
    lead: string
}

// One thing that waits: what will run, and the value it will be given.
const Row: React.FC<RowProps> = ({ item, lead }) => (
    <li
        data-queue-item={item.id}
        className={cn('flex h-7 items-center gap-2 rounded-lg pl-2 pr-1 transition-colors', item.isNew ? 'bg-amber-100 ring-2 ring-amber-400' : 'bg-slate-100')}
    >
        <span className='shrink-0 text-[11px] font-bold tabular-nums text-slate-400'>{lead}</span>
        <span className='min-w-0 flex-1 truncate font-code text-xs font-semibold text-slate-700' title={item.label}>{item.label}</span>
        {item.value && (
            <Token value={item.value} className='shrink-0 text-[11px] leading-4'>
                <TokenText value={item.value} text={fitValue(item.value, MAX_VALUE_LENGTH)} />
            </Token>
        )}
    </li>
)

const Heading: React.FC<{ children: React.ReactNode, note?: string }> = ({ children, note }) => (
    <h4 className='mb-1 mt-2.5 flex items-baseline justify-between gap-2 text-xs font-bold text-slate-700'>
        {children}
        {note && <span className='text-[10px] font-medium text-slate-400'>{note}</span>}
    </h4>
)

const Empty: React.FC = () => <p className='px-2 text-xs text-slate-400'>empty</p>

const describeRunning = (running: QueuesView['running']) => {
    if (running === 'main') return 'the main program'
    if (running === 'waits') return 'nothing: the main program waits'
    if (running === null) return 'nothing left'
    return running.label
}

// What waits to run later, in a corner of the canvas: what the event loop runs now, the
// microtask queue (promise jobs) and the timers with the clock. Each list is in the order it
// will run. On a narrow screen only a count shows, and a tap opens the lists.
const QueuePanel: React.FC<QueuePanelProps> = ({ queues, isNarrow }) => {
    const [isOpen, setIsOpen] = useState(false)
    const { jobs, timers, clock, running } = queues

    const handleToggle = () => setIsOpen(!isOpen)

    const lists = (
        <>
            <p className={cn('flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs', typeof running === 'string' || running === null ? 'bg-slate-100 text-slate-600' : 'bg-emerald-100 text-emerald-950')}>
                <Play aria-hidden='true' className='h-3 w-3 shrink-0' fill='currentColor' strokeWidth={0} />
                <span className='shrink-0 font-semibold'>Runs now:</span>
                <span className='min-w-0 truncate font-code font-semibold' title={describeRunning(running)}>{describeRunning(running)}</span>
            </p>
            <Heading note='promise jobs, first in line'>Microtask queue</Heading>
            {jobs.length === 0 ? <Empty /> : (
                <ol aria-label='Microtask queue' className='flex flex-col gap-1'>
                    {jobs.map((item, position) => <Row key={item.id} item={item} lead={String(position + 1)} />)}
                </ol>
            )}
            <Heading note={`clock: ${clock} ms`}>Timers</Heading>
            {timers.length === 0 ? <Empty /> : (
                <ol aria-label='Timers' className='flex flex-col gap-1'>
                    {timers.map(item => <Row key={item.id} item={item} lead={`${item.time ?? 0} ms`} />)}
                </ol>
            )}
        </>
    )

    if (!isNarrow) {
        return (
            <section
                aria-label='Event loop: what waits to run later'
                data-no-drag=''
                className='absolute right-3 top-14 max-h-[calc(100%-4.5rem)] cursor-default overflow-y-auto rounded-xl border border-slate-200 bg-white/95 p-3 shadow-sm'
                style={{ width: QUEUE_PANEL_WIDTH }}
            >
                <h3 className='mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400'>
                    <ListOrdered aria-hidden='true' className='h-4 w-4 text-indigo-500' />
                    Event loop
                </h3>
                {lists}
            </section>
        )
    }

    const waiting = jobs.length + timers.length
    return (
        <section
            aria-label='Event loop: what waits to run later'
            data-no-drag=''
            className={cn('absolute left-2 top-11 cursor-default rounded-xl border border-slate-200 bg-white/95 shadow-sm', isOpen && 'right-2 flex max-h-[60%] flex-col')}
        >
            <button
                type='button'
                onClick={handleToggle}
                aria-expanded={isOpen}
                aria-label={isOpen ? 'Hide what waits to run' : `Show what waits to run: ${jobs.length} in the microtask queue, ${timers.length} timers`}
                className='flex h-9 w-full touch-manipulation items-center gap-2 px-3 text-left text-xs font-semibold text-slate-700'
            >
                <ListOrdered aria-hidden='true' className='h-4 w-4 shrink-0 text-indigo-500' />
                <span>Waiting: {waiting}</span>
                <span className='flex items-center gap-1 font-medium text-slate-400'>
                    <Clock aria-hidden='true' className='h-3 w-3' />
                    {clock} ms
                </span>
                {isOpen
                    ? <ChevronUp aria-hidden='true' className='ml-auto h-4 w-4 shrink-0 text-slate-400' />
                    : <ChevronDown aria-hidden='true' className='ml-auto h-4 w-4 shrink-0 text-slate-400' />}
            </button>
            {isOpen && <div className='min-h-0 touch-pan-y overflow-y-auto px-3 pb-3'>{lists}</div>}
        </section>
    )
}

export default QueuePanel
