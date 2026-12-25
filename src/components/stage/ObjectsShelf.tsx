import React, { useRef } from 'react'
import { ArrowUpRight, Check, ChevronsRight, EyeOff, Hourglass, LucideIcon, Snowflake, Telescope, Unlink, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { HeapItem, ObjectEntry } from '@/core/stepViews'
import { SHELF, fitValue, layoutShelf, shorten } from '@/components/stage/geometry'
import { BoxContent, BoxFront, BoxLabel, BoxLock, BoxOpening } from '@/components/stage/Box'
import { CARDBOARD, PLAIN_LABEL, STEEL, getLabelLook } from '@/components/stage/boxLooks'
import Character from '@/components/stage/Character'
import { isGhost, useFace } from '@/components/stage/faces'
import { TIMING, useFilmParts, useRowLanding, useStageMotion } from '@/components/stage/motion'
import { fitWas, isBig } from '@/components/stage/memoryFit'
import WasValue from '@/components/stage/WasValue'
import { useStageWords } from '@/components/stage/words'

type ObjectsShelfProps = {
    objects: HeapItem[]
    // The objects one step earlier, while the change from that step is on the screen.
    previous: HeapItem[] | null
    style: React.CSSProperties
    // Set for a peek: the objects a call uses, shown again beside its card, because they stand
    // too far from it. `isNew` when the peek comes with this step.
    peek?: { isNew: boolean }
    // Set where the lines between the calls run under the objects, as on a narrow screen: the
    // objects stand on a plate, and the lines pass behind it.
    hasPlate?: boolean
}

// How much of a card is left to see when nothing links to its object any more.
const LOOSE_OPACITY = 0.5

// What the object's card says when the program has closed the object for changes.
const LOCKED_WORDS = { frozen: 'frozen', sealed: 'sealed', closed: 'no new properties' } as const

const MAX_KEY_LENGTH = 10
const MAX_VALUE_LENGTH = 12

type EntryProps = {
    // the object the entry belongs to
    objectRef: number
    entry: ObjectEntry
    // The same entry one step earlier, while the change from that step is on the screen and the
    // entry was there already.
    before: ObjectEntry | undefined
    // true when the entry is new or holds another value than one step earlier
    isFresh: boolean
}

// how wide the ghost of an object is in the box of an entry, in pixels
const GHOST_WIDTH = 34

// The room at the left of an entry's value, in the middle of its box, for the value it held
// before, in pixels.
const getWasRoom = (entry: ObjectEntry, text: string) => {
    const box = SHELF.width - 2 * 10 - 28
    const held = isGhost(entry) ? GHOST_WIDTH : text.length * (isBig(entry, text) ? 8.4 : 7.2) + 18 + (entry.ref !== undefined ? 28 : 0)
    return (box - held) / 2
}

// what an entry says to a reader that does not see the box
const describe = (entry: ObjectEntry) => [
    `${entry.key ? `${entry.key} is ` : ''}${entry.text}`,
    entry.isPrivate && 'private',
    entry.isReadonly && 'cannot change',
    entry.isCurrent && 'the loop is at this item',
    entry.isLeaving && 'taken out in this step',
].filter(Boolean).join(', ')

// What the rows of each kind of object hold, for the row that counts the ones left out.
const ROW_WORDS: Record<HeapItem['type'], [string, string]> = {
    array: ['item', 'items'],
    object: ['property', 'properties'],
    map: ['entry', 'entries'],
    set: ['value', 'values'],
    promise: ['value', 'values'],
}

// The rows of a long object that are not drawn, as one row that counts them.
const MoreRows: React.FC<{ count: number, word: [string, string] }> = ({ count, word }) => (
    <li
        className='flex items-center justify-center rounded-lg border border-dashed border-slate-300 font-code text-xs text-slate-500'
        style={{ height: SHELF.boxOpen + SHELF.boxFront }}
        data-more={count}
    >
        … {count.toLocaleString('en-US')} more {count === 1 ? word[0] : word[1]}
    </li>
)

// How much of a row shows when its item is taken out of the array in this step.
const LEAVING_OPACITY = 0.55

// What lies in the box of an entry. A place of an array that holds nothing is an empty box: it
// has no value to show, not even undefined.
const EntryContent: React.FC<{ entry: ObjectEntry, isNow: boolean }> = ({ entry, isNow }) =>
    <BoxContent isSmall value={entry.isEmpty ? null : entry} text={fitValue(entry, MAX_VALUE_LENGTH)} isNow={isNow} />

// One entry of an object: a box with its name on it, like a variable in memory, only smaller.
const Entry: React.FC<EntryProps> = ({ objectRef, entry, before, isFresh }) => {
    const rowRef = useRef<HTMLLIElement>(null)
    const labelRef = useRef<HTMLSpanElement>(null)
    const valueRef = useRef<HTMLSpanElement>(null)
    const oldRef = useRef<HTMLSpanElement>(null)
    const { film } = useStageMotion()
    const key = entry.id ?? entry.key
    const text = fitValue(entry, MAX_VALUE_LENGTH)
    // What the step before said the entry held until then fades away now.
    const was = entry.was ?? before?.was
    const wasText = was ? fitWas(was, getWasRoom(entry, text)) : null
    // A value that flies here takes its place when it lands. Until then the row holds what it held.
    const landing = useRowLanding(objectRef, key)
    const old = film && landing > 0 && isFresh ? before : undefined
    // A value that cannot be changed is locked in, like the one of a const.
    const look = entry.isReadonly ? STEEL : CARDBOARD
    const lid = entry.isReadonly ? { isShut: true, shutsAt: film && before && !before.isReadonly ? landing : null } : undefined

    useFilmParts(parts => {
        // An item that pop or shift takes out lets go of its row: the row pales as the value leaves.
        if (entry.isLeaving) parts.add(rowRef.current, [{ opacity: 1 }, { opacity: LEAVING_OPACITY }], { duration: TIMING.pop, easing: 'ease-out' })
        // The label is lit when the value is in.
        const label = getLabelLook(entry)
        const labelBefore = landing > 0 ? PLAIN_LABEL : getLabelLook(before)
        if (before && label !== labelBefore) parts.add(labelRef.current, [labelBefore, label], { at: landing, duration: 200 })
        if (!isFresh) return
        // It drops in from above, or is already there and grows from the size it flew with.
        parts.add(
            valueRef.current,
            [{ opacity: 0, transform: landing > 0 ? 'scale(0.75)' : 'translateY(-12px) scale(0.9)' }, { opacity: 1, transform: 'none' }],
            { at: landing, duration: TIMING.pop, easing: 'ease-out' },
        )
        parts.add(oldRef.current, [{ opacity: 1 }, { opacity: 0 }], { at: landing, duration: 60 })
    })

    return (
        <li
            ref={rowRef}
            className='flex flex-col'
            style={{ opacity: entry.isLeaving ? LEAVING_OPACITY : undefined }}
            data-entry-row={key}
            data-box={entry.isReadonly ? 'steel' : 'cardboard'}
            data-current={entry.isCurrent || undefined}
            data-leaving={entry.isLeaving || undefined}
            aria-label={describe(entry)}
        >
            <BoxOpening look={look} height={SHELF.boxOpen} lid={lid}>
                {was && wasText && (
                    <span className='absolute right-full top-1/2 mr-1.5 -translate-y-1/2'>
                        <WasValue value={was} text={wasText} at={landing} isLeaving={!entry.was} />
                    </span>
                )}
                <span data-entry={key} className='relative z-2 shrink-0'>
                    <span ref={valueRef} className='block'>
                        <EntryContent entry={entry} isNow={entry.changed} />
                    </span>
                    {old && (
                        <span ref={oldRef} aria-hidden='true' className='pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-0'>
                            <EntryContent entry={old} isNow={false} />
                        </span>
                    )}
                </span>
            </BoxOpening>
            <BoxFront look={look} height={SHELF.boxFront}>
                {/* a value of a Set has no name, so its box has no label */}
                {(entry.key || entry.isCurrent || entry.isLeaving) && (
                    <BoxLabel ref={labelRef} isSmall look={getLabelLook(entry)}>
                        {entry.isLeaving && <ArrowUpRight aria-hidden='true' className='-ml-0.5 h-3 w-3 text-slate-500' strokeWidth={3} />}
                        {entry.isCurrent && <ChevronsRight aria-hidden='true' className='-ml-0.5 h-3 w-3 text-sky-700' strokeWidth={3} />}
                        {shorten(entry.key, MAX_KEY_LENGTH)}
                    </BoxLabel>
                )}
                <span className='ml-auto flex shrink-0 items-center gap-1'>
                    {entry.isPrivate && <EyeOff aria-hidden='true' className='h-3.5 w-3.5' strokeWidth={2.75} />}
                    {lid && <BoxLock {...lid} />}
                </span>
            </BoxFront>
        </li>
    )
}

// What became of a promise, as a word, a color and a sign: three ways to say the same thing.
const PROMISE_LOOKS: Record<NonNullable<HeapItem['status']>, { paper: string, className: string, Icon: LucideIcon }> = {
    pending: { paper: PLAIN_LABEL.backgroundColor, className: 'text-slate-600', Icon: Hourglass },
    fulfilled: { paper: '#d1fae5', className: 'text-emerald-900', Icon: Check },
    rejected: { paper: '#ffe4e6', className: 'text-rose-900', Icon: X },
}

type PromiseSlotProps = {
    object: HeapItem
    status: NonNullable<HeapItem['status']>
    // true when the promise got its value or its error in this step
    isFresh: boolean
}

// The one box of a promise. Its label says whether the promise is pending, fulfilled or rejected,
// and the value or the error it ended with lies in it.
const PromiseSlot: React.FC<PromiseSlotProps> = ({ object, status, isFresh }) => {
    const valueRef = useRef<HTMLSpanElement>(null)
    const { paper, className, Icon } = PROMISE_LOOKS[status]
    const entry: ObjectEntry | undefined = object.entries[0]

    useFilmParts(film => {
        if (!isFresh) return
        film.add(
            valueRef.current,
            [{ opacity: 0, transform: 'scale(0.5)' }, { opacity: 1, transform: 'scale(1)' }],
            { duration: TIMING.pop, easing: 'ease-out' },
        )
    })

    return (
        <div data-promise={status} data-box='cardboard' role='group' aria-label={`${status}: ${entry ? entry.text : 'no value yet'}`} className='flex flex-col'>
            <BoxOpening look={CARDBOARD} height={SHELF.boxOpen}>
                <span ref={valueRef} className='relative z-2 block'>
                    {entry ? <EntryContent entry={entry} isNow={entry.changed} /> : <BoxContent isSmall value={null} text='' isNow={false} />}
                </span>
            </BoxOpening>
            <BoxFront look={CARDBOARD} height={SHELF.boxFront}>
                <BoxLabel isSmall look={entry?.changed ? getLabelLook(entry) : { ...PLAIN_LABEL, backgroundColor: paper }}>
                    <span className={cn('flex items-center gap-1', className)}>
                        <Icon aria-hidden='true' className='h-3 w-3' strokeWidth={3} />
                        {status}
                    </span>
                </BoxLabel>
            </BoxFront>
        </div>
    )
}

// The objects of a run with very many that are not drawn, as one card that counts them.
const MoreObjects: React.FC<{ id: number, count: number }> = ({ id, count }) => (
    <div
        className='flex items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white/70 font-code text-xs text-slate-500'
        style={{ height: SHELF.title + SHELF.pad }}
        data-more-objects={count}
        data-counts={id}
    >
        … {count.toLocaleString('en-US')} more {count === 1 ? 'object' : 'objects'}
    </div>
)

type ObjectCardProps = {
    object: HeapItem
    // The same object one step earlier. undefined when it was not there yet, null when nothing moves.
    before: HeapItem | null | undefined
    // The object is not there any more: what is left of its card fades out.
    isGone?: boolean
}

// One object, array or promise. Its character is its identity: every value that links to this
// object is the ghost of it. Its entries are boxes with a name, like the variables in
// memory. A promise has one box, for the value or the error it ends with, empty while it waits.
const ObjectCard: React.FC<ObjectCardProps> = ({ object, before, isGone = false }) => {
    const cardRef = useRef<HTMLDivElement>(null)
    const face = useFace(object.ref)

    useFilmParts(film => {
        if (before !== undefined) return
        film.add(
            cardRef.current,
            [{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'scale(1)' }],
            { duration: TIMING.pop, easing: 'ease-out' },
        )
    })

    useFilmParts(film => {
        if (isGone) film.add(cardRef.current, [{ opacity: LOOSE_OPACITY, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.9)' }], { duration: TIMING.move, easing: 'ease-in' })
    })

    // Nothing links to the object any more: once the step's values have landed, its card
    // fades. At the next step it is gone.
    useFilmParts(film => {
        if (!object.isLoose || before === null) return
        film.add(cardRef.current, [{ opacity: 1, filter: 'grayscale(0)' }, { opacity: LOOSE_OPACITY, filter: 'grayscale(1)' }], { at: TIMING.flight, duration: TIMING.morph, easing: 'ease-in' })
    })

    return (
        <div
            ref={cardRef}
            {...(isGone ? { 'aria-hidden': true } : { 'data-object': object.ref })}
            data-loose={object.isLoose || undefined}
            className={cn('rounded-xl border-2 bg-white px-2 pb-2 shadow-lg', object.isLoose && 'border-dashed grayscale')}
            style={{ borderColor: face.color, opacity: isGone ? 0 : object.isLoose ? LOOSE_OPACITY : undefined }}
        >
            <div data-object-title='' className='flex items-center gap-1.5 text-sm font-bold text-slate-800' style={{ height: SHELF.title }}>
                <Character face={face} className='-ml-0.5 h-7 w-7' />
                {object.type}
                {object.from && <span className='min-w-0 truncate font-code text-[11px] font-medium text-slate-500'>{object.from}</span>}
                {object.isLoose && (
                    <span className='ml-auto flex items-center gap-1 whitespace-nowrap rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700'>
                        <Unlink aria-hidden='true' className='h-3 w-3' />
                        no link left
                    </span>
                )}
                {object.locked && !object.isLoose && (
                    <span className='ml-auto flex items-center gap-1 rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800'>
                        <Snowflake aria-hidden='true' className='h-3 w-3' />
                        {LOCKED_WORDS[object.locked]}
                    </span>
                )}
            </div>
            {object.status && <PromiseSlot object={object} status={object.status} isFresh={!!before && before.status !== object.status} />}
            {!object.status && object.entries.length === 0 && <span className='text-sm text-slate-400'>empty</span>}
            {!object.status && (
                <ul className='flex flex-col' style={{ gap: SHELF.row - SHELF.boxOpen - SHELF.boxFront }}>
                    {object.entries.map(entry => {
                        if (entry.more !== undefined) return <MoreRows key={entry.id} count={entry.more} word={ROW_WORDS[object.type]} />
                        const old = before?.entries.find(item => (item.id ?? item.key) === (entry.id ?? entry.key))
                        // A row of a long object that was not drawn in the step before is new only when the step changed it.
                        const isNew = !old && (entry.changed || !before?.entries.some(item => item.more !== undefined))
                        return (
                            <Entry
                                key={entry.id ?? entry.key}
                                objectRef={object.ref}
                                entry={entry}
                                before={old}
                                isFresh={before !== null && (isNew || (!!old && (old.text !== entry.text || old.type !== entry.type || old.ref !== entry.ref)))}
                            />
                        )
                    })}
                </ul>
            )}
        </div>
    )
}

// Objects, arrays and promises stand on the canvas in one column, apart from the calls, because every call
// can reach them. A variable does not hold one: it holds a link, drawn as the object's ghost.
const ObjectsShelf: React.FC<ObjectsShelfProps> = ({ objects, previous, style, peek, hasPlate }) => {
    const words = useStageWords()
    const peekRef = useRef<HTMLDivElement>(null)

    // The objects that nothing linked to one step earlier: they have left, and fade out where they stood.
    const places = previous && !peek ? layoutShelf(previous) : []
    const gone = places.flatMap((place, index) => {
        const object = previous?.[index]
        return object?.isLoose && !objects.some(item => item.ref === object.ref) ? [{ object, place }] : []
    })

    // A peek comes in with the card of its call, once the camera is there.
    useFilmParts(film => {
        if (peek?.isNew) film.add(peekRef.current, [{ opacity: 0 }, { opacity: 1 }], { at: TIMING.camera * 0.6, duration: TIMING.pop })
    })

    return (
        <section
            aria-label={peek ? 'Objects this call uses, shown again beside its card' : 'Objects'}
            {...(peek ? { 'data-peek-zone': '' } : { 'data-zone': '' })}
            className='absolute left-0 top-0 origin-top-left'
            style={{ ...style, width: SHELF.width }}
        >
            <div ref={peekRef}>
                {/* a peek has a frame of its own: these are not new objects, they are the ones that stand further away */}
                {peek && <div aria-hidden='true' className='absolute -inset-2 rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/70' />}
                {hasPlate && !peek && <div aria-hidden='true' data-plate='' className='absolute -inset-2 rounded-2xl border border-slate-200 bg-slate-100' />}
                {peek && (
                    <h3 className='relative flex items-center gap-1.5 whitespace-nowrap text-xs font-bold uppercase tracking-wide text-slate-500' style={{ height: SHELF.head }}>
                        <Telescope aria-hidden='true' className='h-4 w-4 text-indigo-500' />
                        {words.peek}
                    </h3>
                )}
                {gone.map(({ object, place }) => (
                    <div key={object.ref} className='pointer-events-none absolute left-0' style={{ top: place.y, width: place.width }}>
                        <ObjectCard object={object} before={null} isGone />
                    </div>
                ))}
                <div className='relative flex flex-col' style={{ gap: SHELF.between }}>
                    {objects.map(object => {
                        if (object.more !== undefined) return <MoreObjects key={object.ref} id={object.ref} count={object.more} />
                        const before = previous ? previous.find(item => item.ref === object.ref) : null
                        // An object that was behind a counting card is not new: objects made later were drawn already.
                        const wasHidden = before === undefined && !!previous?.some(item => item.ref > object.ref)
                        return <ObjectCard key={object.ref} object={object} before={wasHidden ? null : before} />
                    })}
                </div>
            </div>
        </section>
    )
}

export default ObjectsShelf
