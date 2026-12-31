import React, { useRef } from 'react'
import { cn } from '@/lib/utils'
import { QueueItem, QueuesView } from '@/core/stepViews'
import { fitValue } from '@/components/stage/geometry'
import { EASING, TIMING, useFilmParts } from '@/components/stage/motion'
import { PAPERS, getSheetFill } from '@/components/stage/paper'
import Sigil from '@/components/stage/Sigil'
import Token, { TokenText } from '@/components/stage/Token'
import { useStageWords } from '@/components/stage/words'

// How wide the tickets are on a wide screen. The camera keeps this much of the screen free for them.
export const QUEUE_PANEL_WIDTH = 264

// A ticket and the room under it, in pixels. A ticket slides over this way to its new place.
const TICKET = { wide: 38, narrow: 34, gap: 6 }
// The most tickets of a kind that stand on the stage. The rest is counted.
const MAX_TICKETS = { wide: { jobs: 5, timers: 5 }, narrow: { jobs: 2, timers: 1 } }
// On a wide screen: the title of a line with the room under it, and the room between two lines.
const TITLE = 30
const BETWEEN = 16
// how tall the words are that count the tickets not shown
const COUNT = 16
const MAX_VALUE_LENGTH = 9

// How much room the first line takes over the second one, on a wide screen.
const getLineRoom = (count: number) => {
    if (count === 0) return 0
    const { jobs } = MAX_TICKETS.wide
    return TITLE + Math.min(count, jobs) * (TICKET.wide + TICKET.gap) + (count > jobs ? COUNT : -TICKET.gap) + BETWEEN
}

// A slip of paper with a half round bite out of both ends.
const BITE = 5
const SHAPE = `radial-gradient(circle at 0 50%, transparent ${BITE}px, black ${BITE + 0.5}px) left / 51% 100% no-repeat, radial-gradient(circle at 100% 50%, transparent ${BITE}px, black ${BITE + 0.5}px) right / 51% 100% no-repeat`

type ClockProps = {
    // the time on it, in milliseconds
    time: number
    // the time one step earlier: the hand goes round from there
    from?: number
    className?: string
}

// The hand goes round once in a second. It never goes round more than twice in one step.
const toTurn = (time: number) => time / 1000 * 360
const MOST_TURN = 720

const ClockFace: React.FC<ClockProps> = ({ time, from = time, className }) => {
    const handRef = useRef<SVGLineElement>(null)
    const turn = toTurn(time)

    useFilmParts(film => {
        if (from === time) return
        const way = Math.max(180, Math.min(MOST_TURN, turn - toTurn(from)))
        film.add(handRef.current, [{ transform: `rotate(${turn - way}deg)` }, { transform: `rotate(${turn}deg)` }], { duration: TIMING.flight, easing: EASING.flight })
    })

    return (
        <svg aria-hidden='true' viewBox='0 0 24 24' className={cn('shrink-0 text-slate-700', className)}>
            <circle cx='12' cy='12' r='10.5' fill='#fff' stroke='currentColor' strokeWidth='2.5' />
            <line ref={handRef} x1='12' y1='12' x2='12' y2='5' stroke='#dc2626' strokeWidth='2.5' strokeLinecap='round' style={{ transform: `rotate(${turn}deg)`, transformOrigin: '12px 12px' }} />
        </svg>
    )
}

type TicketProps = {
    item: QueueItem
    isNarrow: boolean
    // how many places it moved up at this step
    moved: number
    // its turn has come: it goes to the stage
    isLeaving?: boolean
}

// One thing that waits: what will run, by its spirit, and the value it will be given.
const Ticket: React.FC<TicketProps> = ({ item, isNarrow, moved, isLeaving = false }) => {
    const ticketRef = useRef<HTMLLIElement>(null)

    useFilmParts(film => {
        if (isLeaving) {
            const way = isNarrow ? 'translateY(26px)' : 'translateX(-90px)'
            film.add(ticketRef.current, [{ transform: 'none', opacity: 1 }, { transform: way, opacity: 0 }], { duration: TIMING.pop, easing: 'ease-in' })
        } else if (item.isNew) {
            const start = isNarrow ? 'translateY(26px)' : 'translateX(-90px)'
            film.add(ticketRef.current, [{ transform: start, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: TIMING.move, easing: EASING.move })
        } else if (moved > 0 && !isNarrow) {
            film.add(ticketRef.current, [{ transform: `translateY(${moved * (TICKET.wide + TICKET.gap)}px)` }, { transform: 'none' }], { at: TIMING.pop / 2, duration: TIMING.pop, easing: EASING.move })
        }
    })

    const isTimer = item.time !== undefined
    // A clock says that it is a timer: only the name of its function stands beside it.
    const label = isTimer ? item.label.slice(item.label.indexOf(': ') + 1).trim() : item.label
    return (
        <li
            ref={ticketRef}
            data-queue-item={item.id}
            {...(isLeaving ? { 'aria-hidden': true } : { 'aria-label': `${item.label}${item.value ? `, gets ${item.value.text}` : ''}${isTimer ? `, at ${item.time} ms` : ''}` })}
            className={cn('drop-shadow-[0_1px_2px_rgba(67,48,28,0.35)]', isLeaving && 'pointer-events-none absolute left-0 top-0 opacity-0', !isNarrow && 'w-full')}
        >
            <span
                className='flex items-center gap-2 px-3.5'
                style={{ height: isNarrow ? TICKET.narrow : TICKET.wide, background: getSheetFill('function'), color: PAPERS.function.ink, mask: SHAPE }}
            >
                {isTimer && (
                    <span className='flex shrink-0 items-center gap-1 text-[11px] font-bold tabular-nums'>
                        {!isNarrow && <ClockFace time={item.time ?? 0} className='size-4' />}
                        {item.time} ms
                    </span>
                )}
                {item.mark && <Sigil mark={item.mark} isSpirit className='mr-0.5 text-[14px]' />}
                {!(isNarrow && item.mark) && <span className={cn('min-w-0 truncate font-code text-xs font-semibold', isNarrow && 'max-w-24')}>{label}</span>}
                {item.value && !isNarrow && (
                    <Token value={item.value} className='ml-auto shrink-0 text-[11px] leading-4'>
                        <TokenText value={item.value} text={fitValue(item.value, MAX_VALUE_LENGTH)} />
                    </Token>
                )}
            </span>
        </li>
    )
}

type LineProps = {
    title: string
    lead?: React.ReactNode
    items: QueueItem[]
    before: QueueItem[] | null
    // the most tickets to show
    most: number
    // how far the line moved up at this step, in pixels
    shift?: number
    isNarrow: boolean
}

// Tickets in the order they get their turn, the next one first. Nothing shows while nobody waits.
const Line: React.FC<LineProps> = ({ title, lead, items, before, most, shift = 0, isNarrow }) => {
    const lineRef = useRef<HTMLDivElement>(null)
    useFilmParts(film => {
        if (shift !== 0) film.add(lineRef.current, [{ transform: `translateY(${shift}px)` }, { transform: 'none' }], { at: shift > 0 ? TIMING.pop / 2 : 0, duration: TIMING.pop, easing: EASING.move })
    })

    const known = before ?? []
    const gone = known.filter(old => !items.some(item => item.id === old.id))
    if (items.length === 0 && gone.length === 0) return null
    const shown = items.slice(0, most)
    const hidden = items.length - shown.length

    return (
        // a line whose last ticket leaves takes no room any more
        <div ref={lineRef} className={cn(isNarrow && 'flex shrink-0 items-center gap-1.5', items.length === 0 && 'absolute left-0 top-0 w-full')}>
            {(!isNarrow || lead) && (
                <h3 className={cn('flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-600', isNarrow ? 'shrink-0 rounded-full bg-slate-100/90 pr-2' : 'mb-1.5 h-6', items.length === 0 && 'opacity-0')}>
                    {!isNarrow && title}
                    {lead}
                </h3>
            )}
            <ol aria-label={title} className={cn('relative flex', isNarrow ? 'items-center gap-1.5' : 'flex-col')} style={isNarrow ? undefined : { gap: TICKET.gap }}>
                {shown.map((item, place) => {
                    const old = known.findIndex(other => other.id === item.id)
                    return <Ticket key={item.id} item={item} isNarrow={isNarrow} moved={old < 0 ? 0 : old - place} />
                })}
                {gone.slice(0, 1).map(item => <Ticket key={`gone-${item.id}`} item={item} isNarrow={isNarrow} moved={0} isLeaving />)}
                {hidden > 0 && <li className='px-1 text-xs font-semibold text-slate-500'>+{hidden}{!isNarrow && ' more'}</li>}
            </ol>
        </div>
    )
}

type QueuePanelProps = {
    queues: QueuesView
    // the same one step earlier, while the change from that step is on the screen
    before: QueuesView | null
    isNarrow: boolean
}

// What waits to run later, as paper tickets in a corner of the canvas: first the ones that are
// next in line (promise jobs), under them the ones that wait for a time on the clock. A ticket
// comes in when something starts to wait and leaves when its turn has come. On a narrow screen
// the tickets stand in one row and show only their spirits.
const QueuePanel: React.FC<QueuePanelProps> = ({ queues, before, isNarrow }) => {
    const words = useStageWords()
    const { jobs, timers, clock } = queues
    const most = isNarrow ? MAX_TICKETS.narrow : MAX_TICKETS.wide
    const shift = before && !isNarrow ? getLineRoom(before.jobs.length) - getLineRoom(jobs.length) : 0

    return (
        <section
            aria-label={words.waiting}
            data-no-drag=''
            className={cn('pointer-events-none absolute flex cursor-default', isNarrow ? 'inset-x-2 top-2 items-center gap-2' : 'right-4 top-16 flex-col')}
            style={isNarrow ? undefined : { width: QUEUE_PANEL_WIDTH - 24, gap: BETWEEN }}
        >
            <Line title={words.next} items={jobs} before={before?.jobs ?? null} most={most.jobs} isNarrow={isNarrow} />
            <Line
                title={words.timers}
                lead={<span className={cn('flex items-center gap-1.5 normal-case tabular-nums tracking-normal', !isNarrow && 'ml-auto')}><ClockFace time={clock} from={before?.clock} className='size-6' />{clock} ms</span>}
                items={timers}
                before={before?.timers ?? null}
                most={most.timers}
                shift={shift}
                isNarrow={isNarrow}
            />
        </section>
    )
}

export default QueuePanel
