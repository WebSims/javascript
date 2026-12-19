import React, { useRef } from 'react'
import { Check, Hourglass, LucideIcon, Shapes, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { HeapItem, ObjectEntry } from '@/core/stepViews'
import { SHELF, fitValue, shorten } from '@/components/stage/geometry'
import { getObjectBadge } from '@/components/stage/colors'
import { TIMING, useFilmParts } from '@/components/stage/motion'
import Token, { ObjectBadge, TokenText } from '@/components/stage/Token'

type ObjectsShelfProps = {
    objects: HeapItem[]
    // The objects one step earlier, while the change from that step is on the screen.
    previous: HeapItem[] | null
    style: React.CSSProperties
}

const MAX_KEY_LENGTH = 10
const MAX_VALUE_LENGTH = 12

type EntryProps = {
    entry: ObjectEntry
    // true when the entry is new or holds another value than one step earlier
    isFresh: boolean
}

// One entry of an object: a slot with its name on it, like a variable in memory.
const Entry: React.FC<EntryProps> = ({ entry, isFresh }) => {
    const valueRef = useRef<HTMLSpanElement>(null)
    const text = fitValue(entry, MAX_VALUE_LENGTH)

    useFilmParts(film => {
        if (!isFresh) return
        film.add(
            valueRef.current,
            [{ opacity: 0, transform: 'scale(0.5)' }, { opacity: 1, transform: 'scale(1)' }],
            { duration: TIMING.pop, easing: 'ease-out' },
        )
    })

    return (
        <li
            className={cn('flex items-center justify-between gap-2 rounded-lg pl-2 pr-1', entry.changed ? 'bg-amber-100 ring-2 ring-amber-400' : 'bg-slate-100')}
            style={{ height: SHELF.row - 6 }}
        >
            <span className='shrink-0 font-code text-xs font-semibold text-slate-600'>{shorten(entry.key, MAX_KEY_LENGTH)}</span>
            <span ref={valueRef} className='shrink-0'>
                <Token
                    value={entry}
                    isNow={entry.changed}
                    className={cn('block leading-5', text.length > 5 || entry.ref !== undefined ? 'text-xs' : 'text-sm', text.length > 10 && 'tracking-tighter')}
                >
                    <TokenText value={entry} text={text} />
                </Token>
            </span>
        </li>
    )
}

// What became of a promise, as a word, a color and a sign: three ways to say the same thing.
const PROMISE_LOOKS: Record<NonNullable<HeapItem['status']>, { className: string, Icon: LucideIcon }> = {
    pending: { className: 'bg-amber-100 text-amber-900', Icon: Hourglass },
    fulfilled: { className: 'bg-emerald-100 text-emerald-900', Icon: Check },
    rejected: { className: 'bg-rose-100 text-rose-900', Icon: X },
}

type PromiseStatusProps = {
    status: NonNullable<HeapItem['status']>
    // true when the promise got its value or its error in this step
    isFresh: boolean
}

const PromiseStatus: React.FC<PromiseStatusProps> = ({ status, isFresh }) => {
    const chipRef = useRef<HTMLSpanElement>(null)
    const { className, Icon } = PROMISE_LOOKS[status]

    useFilmParts(film => {
        if (!isFresh) return
        film.add(
            chipRef.current,
            [{ opacity: 0, transform: 'scale(0.5)' }, { opacity: 1, transform: 'scale(1)' }],
            { duration: TIMING.pop, easing: 'ease-out' },
        )
    })

    return (
        <span ref={chipRef} data-promise={status} className={cn('ml-auto flex items-center gap-1 rounded-full py-0.5 pl-1.5 pr-2 text-[11px] font-semibold leading-4', className)}>
            <Icon aria-hidden='true' className='h-3 w-3' strokeWidth={3} />
            {status}
        </span>
    )
}

type ObjectCardProps = {
    object: HeapItem
    // The same object one step earlier. undefined when it was not there yet, null when nothing moves.
    before: HeapItem | null | undefined
}

// One object, array or promise. Its badge is its identity: every value that points to this
// object carries the same badge. Its entries are slots with a name, like the variables in
// memory. A promise has one slot, for the value or the error it ends with, empty while it waits.
const ObjectCard: React.FC<ObjectCardProps> = ({ object, before }) => {
    const cardRef = useRef<HTMLDivElement>(null)
    const { color } = getObjectBadge(object.ref)

    useFilmParts(film => {
        if (before !== undefined) return
        film.add(
            cardRef.current,
            [{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'scale(1)' }],
            { duration: TIMING.pop, easing: 'ease-out' },
        )
    })

    return (
        <div ref={cardRef} data-object={object.ref} className='rounded-xl border-2 bg-white px-2 pb-2 shadow-lg' style={{ borderColor: color }}>
            <div className='flex items-center gap-1.5 text-sm font-bold text-slate-800' style={{ height: SHELF.title }}>
                <ObjectBadge objectRef={object.ref} className='h-4 w-4' />
                {object.type}
                {object.from && <span className='min-w-0 truncate text-[10px] font-medium text-slate-400' title={object.from}>{object.from}</span>}
                {object.status && <PromiseStatus status={object.status} isFresh={!!before && before.status !== object.status} />}
            </div>
            {object.entries.length === 0 && <span className='text-sm text-slate-400'>{object.status ? 'no value yet' : 'empty'}</span>}
            <ul className='flex flex-col gap-1.5'>
                {object.entries.map(entry => {
                    const old = before?.entries.find(item => item.key === entry.key)
                    return (
                        <Entry
                            key={entry.key}
                            entry={entry}
                            isFresh={!!before && (!old || old.text !== entry.text || old.type !== entry.type || old.ref !== entry.ref)}
                        />
                    )
                })}
            </ul>
        </div>
    )
}

// Objects, arrays and promises stand on the canvas in one column, apart from the calls, because every call
// can reach them. A variable does not hold one: it holds a link, drawn with the object's badge.
const ObjectsShelf: React.FC<ObjectsShelfProps> = ({ objects, previous, style }) => (
    <section aria-label='Objects' data-zone='' className='absolute left-0 top-0 origin-top-left' style={{ ...style, width: SHELF.width }}>
        <h3 className='flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500' style={{ height: SHELF.head }}>
            <Shapes aria-hidden='true' className='h-4 w-4 text-indigo-500' />
            Objects
        </h3>
        <div className='flex flex-col' style={{ gap: SHELF.between }}>
            {objects.map(object => (
                <ObjectCard key={object.ref} object={object} before={previous ? previous.find(item => item.ref === object.ref) : null} />
            ))}
        </div>
    </section>
)

export default ObjectsShelf
