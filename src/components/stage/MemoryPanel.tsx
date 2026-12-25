import React, { useRef } from 'react'
import { Backpack, Brain, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Layer, MemoryCell } from '@/core/stepViews'
import { MEMORY, fitValue, shorten } from '@/components/stage/geometry'
import { EMPTY, Held, MAX_NAME_LENGTH, fitCell, fitWas, getCaption, getWasRoom, isBig, layNarrowCells, layWideCells, markNames, toShown } from '@/components/stage/memoryFit'
import { EASING, TIMING, getBurstTimes, useFilmParts, useMemoryLanding, useStageMotion } from '@/components/stage/motion'
import { getKeptColor } from '@/components/stage/colors'
import Token, { KeptBadge, TokenText } from '@/components/stage/Token'
import WasValue from '@/components/stage/WasValue'
import { useStageWords } from '@/components/stage/words'

type MemoryPanelProps = {
    layer: Layer
    // The same layer one step earlier, while the change from that step is on the screen.
    previous: Layer | null
    isNarrow: boolean
    // how wide the panel is, in pixels
    width: number
    // how many rows of variables it has room for on a narrow screen
    rows?: number
    style: React.CSSProperties
    ref?: React.Ref<HTMLDivElement>
}

type CellProps = {
    layerId: number
    cell: MemoryCell
    before: MemoryCell | undefined
    isNew: boolean
    // When it shows up in the burst of variables that its scope makes, in milliseconds.
    // undefined when it is not part of one.
    burstAt: number | undefined
    isNarrow: boolean
    // how wide memory is beside the code: undefined on a narrow screen, where a row is as wide as what it holds
    width: number | undefined
    // the room beside its value for the value it held before, in pixels
    wasRoom: number
}

const MAX_CHIPS = 3

type SlotValueProps = {
    cell: Held
    // the text of the value, cut to fit
    text: string
    isNow: boolean
}

// What a variable holds: the token of its value, or an empty outline before it gets one.
const SlotValue: React.FC<SlotValueProps> = ({ cell, text, isNow }) => {
    const value = toShown(cell)
    if (!value) {
        return <span className='block rounded-md border-2 border-dashed border-slate-300 px-2 text-sm leading-7 text-slate-600'>empty</span>
    }
    return (
        <Token
            value={value}
            isNow={isNow}
            className={cn('block min-w-9 leading-7', isBig(value, text) ? 'text-lg' : 'text-sm')}
        >
            <TokenText value={value} text={text} />
        </Token>
    )
}

const PLAIN_ROW = { backgroundColor: 'rgb(241, 245, 249)', boxShadow: '0 0 0 0px rgba(251, 191, 36, 0)' }
const READ_ROW = { backgroundColor: 'rgb(241, 245, 249)', boxShadow: '0 0 0 2px rgb(251, 191, 36)' }
const CHANGED_ROW = { backgroundColor: 'rgb(254, 243, 199)', boxShadow: '0 0 0 2px rgb(251, 191, 36)' }

const PLAIN_NAME = { backgroundColor: 'rgba(253, 230, 138, 0)', boxShadow: '0 0 0 3px rgba(253, 230, 138, 0)' }
const MARKED_NAME = { backgroundColor: 'rgb(253, 230, 138)', boxShadow: '0 0 0 3px rgb(253, 230, 138)' }

// the room between two rows of memory beside the code
const ROW_GAP = 6

// A step put another value in the variable. Making room for it does not count.
const isValueNew = (cell: MemoryCell) => cell.changed && !cell.isMade

// how pale a variable is while another of the same name stands in front of it
const HIDDEN_OPACITY = 0.5

const isSameValue = (a: Held, b: Held) => a.value === b.value && a.type === b.type && a.ref === b.ref

// One variable: a slot with its name on it, and the value it holds. A variable that lives on
// after its call or block has ended carries the backpack of that kept memory.
const Cell: React.FC<CellProps> = ({ layerId, cell, before, isNew, burstAt, isNarrow, width, wasRoom }) => {
    const rowRef = useRef<HTMLLIElement>(null)
    const nameRef = useRef<HTMLSpanElement>(null)
    const valueRef = useRef<HTMLSpanElement>(null)
    const oldRef = useRef<HTMLSpanElement>(null)
    const keptRef = useRef<HTMLSpanElement>(null)
    const { film } = useStageMotion()
    // A value that flies here takes its place when it lands. Until then the slot holds what it held.
    const landing = useMemoryLanding(layerId, cell.name, cell.scope)
    const old = film && landing > 0 ? before ?? EMPTY : null
    const isKept = cell.kept !== undefined
    // The value it held until this step stays beside the new one. One step later it fades away.
    const shown = toShown(cell)
    // On a narrow screen it goes at once: there it takes room the other variables need.
    const was = cell.was ?? (film && !isNarrow ? before?.was : undefined)
    const wasText = was && shown ? fitWas(was, wasRoom) : null
    const caption = getCaption(cell, isNarrow)
    const fit = fitCell(cell, cell, width)
    const isHidden = cell.hiddenBy !== undefined
    // A variable that its scope just made is marked at its name only (NameMarks).
    const isWritten = isValueNew(cell)

    useFilmParts(parts => {
        if (isNew && burstAt !== undefined) {
            parts.add(
                rowRef.current,
                [{ opacity: 0, transform: 'translateY(-10px) scale(0.7)' }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'translateY(0) scale(1)' }],
                { at: burstAt, duration: TIMING.burst, easing: EASING.pop },
            )
        } else if (isNew) {
            parts.add(
                rowRef.current,
                [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'translateY(0)' }],
                { duration: TIMING.pop, easing: 'ease-out' },
            )
        }
        // The backpack drops onto a variable when the memory around it ends and it stays.
        if (isKept && (isNew || (before && before.kept === undefined))) {
            parts.add(
                keptRef.current,
                [{ opacity: 0, transform: 'translateY(-10px) scale(0.4)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }],
                { at: TIMING.keep * 0.35, duration: TIMING.pop, easing: EASING.pop },
            )
        }
        // A variable steps back while one of the same name stands in front of it, and comes back after.
        if (before && isHidden !== (before.hiddenBy !== undefined)) {
            parts.add(rowRef.current, [{ opacity: isHidden ? 1 : HIDDEN_OPACITY }, { opacity: isHidden ? HIDDEN_OPACITY : 1 }], { duration: TIMING.pop })
        }
        if (!isNew && !before) return
        // On a narrow screen every name has a mark of its own, which fades one step later.
        if (isNarrow && before?.changed && before.isMade && !isWritten) parts.add(nameRef.current, [MARKED_NAME, PLAIN_NAME], { duration: 200 })
        // A value that a variable is made with shows up together with it.
        const hasNewValue = (burstAt === undefined || landing > 0) && cell.type !== 'empty' && (!before || !isSameValue(before, cell))
        if (hasNewValue || old) {
            // A value that flew here is as big as a tile in the code when it lands: it grows from that size.
            parts.add(
                valueRef.current,
                [{ opacity: 0, transform: `scale(${landing > 0 ? 0.75 : 0.5})` }, { opacity: 1, transform: 'scale(1)' }],
                { at: landing, duration: TIMING.pop, easing: 'ease-out' },
            )
        }
        parts.add(oldRef.current, [{ opacity: 1 }, { opacity: 0 }], { at: landing, duration: 60 })
        // Amber marks what this step touches: an outline for a read, filled for a change.
        const look = isWritten ? CHANGED_ROW : cell.read ? READ_ROW : PLAIN_ROW
        const lookBefore = isNew || landing > 0 ? PLAIN_ROW : before && isValueNew(before) ? CHANGED_ROW : before?.read ? READ_ROW : PLAIN_ROW
        if (look !== lookBefore) parts.add(rowRef.current, [lookBefore, look], { at: landing, duration: 200 })
    })

    return (
        <li
            ref={rowRef}
            {...(isKept ? { 'data-kept': cell.kept } : {})}
            data-cell={cell.name}
            {...(cell.isTarget ? { 'data-target': '' } : {})}
            title={`Every value ${cell.name} has held`}
            className={cn(
                'relative flex min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg bg-slate-100 pr-1',
                cell.block ? 'pl-3' : 'pl-2',
                isNarrow && 'shrink-0',
                (cell.read || isWritten) && 'ring-2 ring-amber-400',
                // the box the line is about, before its value arrives
                cell.isTarget && !cell.read && !cell.changed && 'outline-2 -outline-offset-2 outline-dashed outline-amber-400',
                isWritten && 'bg-amber-100',
            )}
            style={{ height: MEMORY.row - ROW_GAP, ...(isHidden ? { opacity: HIDDEN_OPACITY } : null) }}
            {...(cell.block ? { 'data-block': cell.block } : {})}
            {...(isHidden ? { 'data-hidden': '' } : {})}
            aria-label={`${cell.name} is ${cell.type === 'empty' ? 'empty' : cell.value}${cell.was ? `, it was ${cell.was.text}` : ''}${cell.block ? `, only inside the ${cell.block}` : ''}${isHidden ? `, hidden for now by the ${cell.name} of the ${cell.hiddenBy}` : ''}${isKept ? ', kept alive for a function' : ''}${cell.locked ? ', locked: made with const' : ''}`}
        >
            {/* a bar marks the variables of a loop or a block: they are gone when it is done */}
            {cell.block && <span aria-hidden='true' className='absolute inset-y-1.5 left-1 w-[3px] rounded-full bg-slate-400' />}
            <span className='flex min-w-0 flex-col justify-center'>
                {caption && (
                    <span className={cn('truncate text-[10px] font-semibold leading-3 tracking-wide', isHidden ? 'italic text-slate-500' : 'uppercase text-slate-500')}>
                        {caption}
                    </span>
                )}
                <span
                    ref={nameRef}
                    className={cn(
                        'flex shrink-0 items-center gap-1.5 rounded-xs font-code text-sm font-semibold leading-4 text-slate-700',
                        isNarrow && cell.changed && cell.isMade && 'bg-amber-200 ring-3 ring-amber-200',
                    )}
                >
                    {isKept && (
                        <span ref={keptRef} className='flex shrink-0'>
                            <KeptBadge kept={cell.kept as number} className='h-4 w-4' />
                        </span>
                    )}
                    {fit.name}
                    {/* made with const: no line can put another value in */}
                    {cell.locked && <Lock aria-hidden='true' data-locked='' strokeWidth={2.5} className='-ml-0.5 h-3 w-3 shrink-0 text-slate-400' />}
                </span>
            </span>
            <span className='flex shrink-0 items-center gap-1.5'>
                {was && wasText && <WasValue value={was} text={wasText} at={landing} isLeaving={!cell.was} />}
                <span data-memory={cell.name} data-scope={cell.scope} className='relative z-2 shrink-0'>
                    <span ref={valueRef} className='block'>
                        <SlotValue cell={cell} text={fit.text} isNow={isWritten} />
                    </span>
                    {old && (
                        <span ref={oldRef} aria-hidden='true' className='pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 opacity-0'>
                            <SlotValue cell={old} text={fitCell(cell, old, width).text} isNow={false} />
                        </span>
                    )}
                </span>
            </span>
        </li>
    )
}

type NameMarksProps = {
    // the variables that are shown, one in each row
    cells: MemoryCell[]
    width: number
    // true one step after the variables were made: the mark fades away
    isLeaving?: boolean
}

// One mark behind the names of all the variables a scope just made. It comes down over them as
// fast as they show up.
const NameMarks: React.FC<NameMarksProps> = ({ cells, width, isLeaving = false }) => {
    const listRef = useRef<HTMLLIElement>(null)
    const marks = markNames(cells, width)
    const times = getBurstTimes(marks.reduce((sum, mark) => sum + mark.count, 0))
    useFilmParts(film => {
        if (isLeaving) film.add(listRef.current, [{ opacity: 1 }, { opacity: 0 }], { duration: 200 })
        else film.add(listRef.current, [{ clipPath: 'inset(-4px -4px 100% -4px)' }, { clipPath: 'inset(-4px -4px -4px -4px)' }], { duration: times[times.length - 1] + TIMING.burst })
    })
    if (marks.length === 0) return null
    return (
        <li ref={listRef} role='presentation' aria-hidden='true' className={cn('pointer-events-none absolute inset-0 z-1 mix-blend-multiply', isLeaving && 'opacity-0')}>
            {marks.map(mark => (
                <span
                    key={mark.from}
                    data-name-mark={mark.count}
                    className='absolute left-0 rounded-lg bg-amber-100 ring-2 ring-amber-400'
                    style={{ top: mark.from * MEMORY.row, height: mark.count * MEMORY.row - ROW_GAP, width: mark.width }}
                />
            ))}
        </li>
    )
}

// Where each variable stands among the ones the call holds now. Kept ones are not counted:
// they come and go above the others without moving them.
const toSlots = (memory: MemoryCell[]) => {
    let slot = 0
    return memory.map(cell => ({ cell, slot: cell.kept === undefined ? slot++ : -1 }))
}

// The memory of one call: a panel on the call's card. When the call is over and a function can
// still use its variables, the panel says so: it is memory that was kept.
const MemoryPanel: React.FC<MemoryPanelProps> = ({ layer, previous, isNarrow, width, rows = 1, style, ref }) => {
    const words = useStageWords()
    const headRef = useRef<HTMLHeadingElement>(null)
    const narrow = isNarrow ? layNarrowCells(layer.memory, width, rows) : null
    const bounds = narrow ? narrow.bounds : layWideCells(layer.memory, MEMORY.maxRows)
    const [first, end] = [bounds[0], bounds[bounds.length - 1]]
    // the variables a new row starts with, on a narrow screen
    const rowStarts = bounds.slice(1, -1)
    const hidden = layer.memory.length - (end - first)
    const slots = toSlots(layer.memory).slice(first, end)
    const before = previous ? toSlots(previous.memory) : null
    const { keptFor } = layer
    const isKept = keptFor !== undefined
    // The first kept variable gives the panel its color.
    const kept = isKept ? layer.memory.find(cell => cell.kept !== undefined)?.kept : undefined
    const color = kept !== undefined ? getKeptColor(kept) : undefined

    // The variables the scope makes at this step show up one right after another.
    const made = slots.filter(({ cell }) => cell.changed && cell.isMade)
    const burst = getBurstTimes(made.length)
    // The mark on the names made one step earlier fades, as long as the rows stand where they did.
    const { film: isPlaying } = useStageMotion()
    const wide = !isNarrow && previous ? layWideCells(previous.memory, MEMORY.maxRows) : null
    const leaving = isPlaying && previous && wide && wide[0] === first && made.length === 0 ? previous.memory.slice(...wide) : null

    useFilmParts(film => {
        // The panel gets longer as the variables come in. On a narrow screen it keeps its size.
        const panel = headRef.current?.parentElement
        if (!panel || !wide || made.length === 0) return
        const grown = Math.max(1, end - first) - Math.max(1, wide[1] - wide[0])
        if (grown <= 0) return
        const height = panel.offsetHeight
        film.add(panel, [{ height: `${Math.max(MEMORY.head, height - grown * MEMORY.row)}px` }, { height: `${height}px` }], { duration: burst[burst.length - 1] + TIMING.burst })
    })

    useFilmParts(film => {
        if (!previous || isKept === (previous.keptFor !== undefined)) return
        film.add(headRef.current, [{ opacity: 0 }, { opacity: 0, offset: 0.4 }, { opacity: 1 }], { duration: TIMING.keep * 0.6 })
    })

    return (
        <div
            ref={ref}
            {...(kept !== undefined ? { 'data-kept-panel': kept } : {})}
            className={cn(
                'pointer-events-auto absolute overflow-hidden rounded-xl border bg-white px-2.5 pb-2.5 transition-shadow duration-500',
                isKept ? 'border-2 shadow-xl' : layer.status === 'waiting' ? 'border-slate-200 shadow-sm' : 'border-slate-300 shadow-xl',
            )}
            style={isKept ? { ...style, borderColor: color, boxShadow: `0 0 0 4px ${color}33, 0 20px 25px -5px rgb(0 0 0 / 0.1)` } : style}
        >
            <h3 ref={headRef} className='flex min-w-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500' style={{ height: MEMORY.head }}>
                {isKept ? (
                    <>
                        <Backpack aria-hidden='true' className='h-4 w-4 shrink-0' color={color} strokeWidth={2.5} />
                        <span className='min-w-0 truncate' style={{ color }}>
                            {keptFor.length > 0 ? <>{words.keptFor} <span className='font-code normal-case tracking-normal'>{keptFor.join(', ')}</span></> : words.kept}
                        </span>
                    </>
                ) : (
                    <>
                        <Brain aria-hidden='true' className='h-4 w-4 text-pink-500' />
                        {words.memory}
                    </>
                )}
                {hidden > 0 && <span className='ml-auto shrink-0 font-semibold normal-case tracking-normal text-slate-400'>+{hidden} more</span>}
            </h3>
            {slots.length === 0 && <p className='flex items-center text-sm text-slate-400' style={{ height: MEMORY.row - ROW_GAP }}>Nothing yet</p>}
            <ul className={cn('relative flex', isNarrow ? 'flex-row flex-wrap gap-x-2 gap-y-1.5' : 'flex-col gap-1.5')}>
                {slots.map(({ cell, slot }, position) => {
                    // A kept variable is the one that lived in the same scope. Any other is the
                    // one of the same name in the same place.
                    const old = cell.kept !== undefined
                        ? before?.find(item => item.cell.scope === cell.scope && item.cell.name === cell.name)?.cell
                        : before?.find(item => item.slot === slot && item.cell.name === cell.name)?.cell
                    const key = cell.kept !== undefined ? `kept-${cell.scope}-${cell.name}` : `${cell.name}-${slot}`
                    const burstPosition = made.findIndex(item => item.cell === cell)
                    return (
                        <React.Fragment key={key}>
                            {/* the row ends here: the next variable starts a new one */}
                            {rowStarts.includes(first + position) && <li role='presentation' aria-hidden='true' className='-mt-1.5 h-0 basis-full' />}
                            <Cell
                                layerId={layer.id}
                                cell={cell}
                                before={old}
                                isNew={!!previous && !old}
                                burstAt={burst[burstPosition]}
                                isNarrow={isNarrow}
                                width={narrow ? undefined : width}
                                wasRoom={narrow ? narrow.wasRooms[first + position] : getWasRoom(cell, width)}
                            />
                        </React.Fragment>
                    )
                })}
                {!isNarrow && <NameMarks key='marks' cells={slots.map(({ cell }) => cell)} width={width} />}
                {leaving && <NameMarks key='leaving' cells={leaving} width={width} isLeaving />}
            </ul>
        </div>
    )
}

type MemoryChipsProps = {
    layer: Layer
    textColor: string
}

// The memory of a waiting call, small enough for the tab on the call it waits for: each
// variable stays in view while that call runs. Where the tab is too short for all of them, the
// first ones fade out.
export const MemoryChips: React.FC<MemoryChipsProps> = ({ layer, textColor }) => {
    // Only variables that hold a value: there is little room, and these are what the call may use.
    const cells = layer.memory.filter(cell => cell.type !== 'function' && cell.type !== 'empty')
    const hidden = Math.max(0, cells.length - MAX_CHIPS)

    return (
        <span
            className='ml-auto flex min-w-0 items-center justify-end gap-3 overflow-hidden pl-3 [mask-image:linear-gradient(to_left,black_calc(100%-0.75rem),transparent)]'
            style={{ color: textColor }}
        >
            {hidden > 0 && <span className='text-xs opacity-80'>+{hidden}</span>}
            {cells.slice(hidden).map((cell, position) => {
                const value = toShown(cell)
                return (
                    <span key={`${cell.name}-${position}`} className='flex shrink-0 items-center gap-1.5'>
                        <span className='font-code text-sm font-medium opacity-90'>{shorten(cell.name, MAX_NAME_LENGTH)}</span>
                        {value && (
                            <span>
                                <Token value={value} isNow={cell.read} className={cn('block leading-6 shadow-xs', value.text.length > 5 || value.ref !== undefined ? 'text-sm' : 'text-base')}>
                                    <TokenText value={value} text={fitValue(value, 8)} />
                                </Token>
                            </span>
                        )}
                    </span>
                )
            })}
        </span>
    )
}

export default MemoryPanel
