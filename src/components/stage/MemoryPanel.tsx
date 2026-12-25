import React, { useRef } from 'react'
import { Backpack, Brain } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Layer, MemoryCell } from '@/core/stepViews'
import { MEMORY, fitValue, shorten } from '@/components/stage/geometry'
import { MAX_NAME_LENGTH, getWasRoom, layNarrowCells, layWideCells, markNames, toShown } from '@/components/stage/memoryFit'
import { TIMING, getBurstTimes, useFilmParts, useStageMotion } from '@/components/stage/motion'
import { getKeptColor } from '@/components/stage/colors'
import { PAPERS, getCardPaper } from '@/components/stage/paper'
import Token, { TokenText } from '@/components/stage/Token'
import VariableBox from '@/components/stage/VariableBox'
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

const MAX_CHIPS = 3

// the room between two boxes beside the code
const ROW_GAP = MEMORY.row - MEMORY.boxOpen - MEMORY.boxFront

type NameMarksProps = {
    // the variables that are shown, one in each row
    cells: MemoryCell[]
    width: number
    // true one step after the variables were made: the mark fades away
    isLeaving?: boolean
}

// One mark over the labels of all the variables a scope just made, from the first to the last,
// so they read as one thing. It comes down over them as fast as they show up.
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
        <li ref={listRef} role='presentation' aria-hidden='true' className={cn('pointer-events-none absolute inset-0 z-1', isLeaving && 'opacity-0')}>
            {marks.map(mark => (
                <span
                    key={mark.from}
                    data-name-mark={mark.count}
                    className='absolute left-0.5 rounded-sm ring-2 ring-amber-400'
                    style={{ top: mark.from * MEMORY.row + MEMORY.boxOpen, height: mark.count * MEMORY.row - ROW_GAP - MEMORY.boxOpen, width: mark.width }}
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

// The memory of one call: its variables, right on the call's card. When the call is over and a
// function can still use them, a frame goes around them: it is memory that was kept.
const MemoryPanel: React.FC<MemoryPanelProps> = ({ layer, previous, isNarrow, width, rows = 1, style, ref }) => {
    const words = useStageWords()
    const paper = PAPERS[getCardPaper(layer.depth)]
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
                'pointer-events-auto absolute overflow-hidden rounded-xl px-2.5 pb-2.5 transition-shadow duration-500',
                isKept ? 'border-2 shadow-xl' : 'border border-transparent',
            )}
            style={isKept ? { ...style, backgroundColor: paper.sheet, borderColor: color, boxShadow: `0 0 0 4px ${color}33, 0 20px 25px -5px rgb(0 0 0 / 0.1)` } : style}
        >
            <h3 ref={headRef} className='flex min-w-0 items-center gap-1.5 text-xs font-bold uppercase tracking-wide' style={{ height: MEMORY.head, color: paper.ink }}>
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
                {hidden > 0 && <span className='ml-auto shrink-0 font-semibold normal-case tracking-normal' style={{ color: paper.faint }}>+{hidden} more</span>}
            </h3>
            {slots.length === 0 && <p className='flex items-center text-sm' style={{ height: MEMORY.row - ROW_GAP, color: paper.faint }}>Nothing yet</p>}
            <ul className={cn('relative isolate flex', isNarrow ? 'flex-row flex-wrap gap-x-2 gap-y-1.5' : 'flex-col gap-1.5')}>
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
                            <VariableBox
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
