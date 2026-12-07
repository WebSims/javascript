import React from 'react'
import { Brain } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Layer, MemoryCell, Shown } from '@/core/stepViews'
import { MEMORY, fitValue, shorten } from '@/components/stage/geometry'
import { useIsAwaitingMemoryValue, useStageMotion } from '@/components/stage/motion'
import Token, { TokenText } from '@/components/stage/Token'

type MemoryPanelProps = {
    layer: Layer
    // The same layer one step earlier, when the viewer just moved one step forward.
    previous: Layer | null
    isNarrow: boolean
    style: React.CSSProperties
}

type CellProps = {
    layerId: number
    cell: MemoryCell
    before: MemoryCell | undefined
    isNew: boolean
}

const MAX_NAME_LENGTH = 9
const MAX_CHIPS = 3

type Held = Pick<MemoryCell, 'value' | 'type' | 'ref'>

const EMPTY: Held = { value: '', type: 'empty', ref: undefined }

const toShown = (cell: Held): Shown | null =>
    cell.type === 'empty' ? null : { text: cell.value, type: cell.type, ref: cell.ref }

type SlotValueProps = {
    cell: Held
    name: string
    isNow: boolean
    isAnimated: boolean
}

// What a variable holds: the token of its value, or an empty outline before it gets one.
const SlotValue: React.FC<SlotValueProps> = ({ cell, name, isNow, isAnimated }) => {
    const value = toShown(cell)
    if (!value) {
        return <span className='block rounded-md border-2 border-dashed border-slate-300 px-2 text-sm leading-7 text-slate-400'>empty</span>
    }
    // A long value gets less room when its variable has a long name, so both can be read.
    const text = fitValue(value, name.length > 6 ? 7 : 11)
    return (
        <Token
            key={`${value.type}-${value.text}`}
            value={value}
            isNow={isNow}
            className={cn('block min-w-9 leading-7', text === value.text && text.length <= 5 && value.ref === undefined ? 'text-lg' : 'text-sm', isAnimated && 'animate-in zoom-in-50 duration-300')}
        >
            <TokenText value={value} text={text} />
        </Token>
    )
}

// One variable: a slot with its name on it, and the value it holds.
const Cell: React.FC<CellProps> = ({ layerId, cell, before, isNew }) => {
    const { isAnimated } = useStageMotion()
    const isAwaited = useIsAwaitingMemoryValue(layerId, cell.name)
    // While a value is flying here, the box still holds what it held before.
    const shown = isAwaited ? before ?? EMPTY : cell
    const isChanged = cell.changed && !isAwaited

    return (
        <li
            className={cn(
                'flex min-w-0 items-center justify-between gap-2 rounded-lg bg-slate-100 pl-2 pr-1 transition-[background-color,box-shadow] duration-300',
                // Amber marks what this step touches: an outline for a read, filled for a change.
                (cell.read || isChanged) && 'ring-2 ring-amber-400',
                isChanged && 'bg-amber-100',
                isNew && isAnimated && 'animate-in fade-in slide-in-from-top-2 duration-300',
            )}
            style={{ height: MEMORY.row - 6 }}
            aria-label={`${cell.name} is ${cell.type === 'empty' ? 'empty' : cell.value}`}
        >
            <span className='shrink-0 font-code text-sm font-semibold text-slate-700'>{shorten(cell.name, MAX_NAME_LENGTH)}</span>
            <span data-memory={cell.name} className='shrink-0'>
                <SlotValue cell={shown} name={cell.name} isNow={isChanged} isAnimated={isAnimated} />
            </span>
        </li>
    )
}

// The memory of one layer: a panel that floats in front of the layer's card.
const MemoryPanel: React.FC<MemoryPanelProps> = ({ layer, previous, isNarrow, style }) => {
    const hidden = Math.max(0, layer.memory.length - MEMORY.maxRows)
    const cells = layer.memory.slice(hidden)

    return (
        <div
            data-lift={MEMORY.lift}
            className={cn(
                'absolute overflow-hidden rounded-xl border bg-white px-2.5 pb-2.5 transition-shadow duration-500',
                layer.status === 'waiting' ? 'border-slate-200 shadow' : 'border-slate-300 shadow-xl',
            )}
            style={style}
        >
            <h4 className='flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500' style={{ height: MEMORY.head }}>
                <Brain aria-hidden='true' className='h-4 w-4 text-pink-500' />
                Memory
                {hidden > 0 && <span className='ml-auto font-semibold normal-case tracking-normal text-slate-400'>+{hidden} more</span>}
            </h4>
            {cells.length === 0 && <p className='text-sm text-slate-400'>Nothing yet</p>}
            <ul className={cn('flex', isNarrow ? 'flex-row gap-2' : 'flex-col gap-1.5')}>
                {cells.map((cell, position) => {
                    const before = previous?.memory.find((item, index) => item.name === cell.name && index === hidden + position)
                    return (
                        <Cell
                            key={`${cell.name}-${hidden + position}`}
                            layerId={layer.id}
                            cell={cell}
                            before={before}
                            isNew={!!previous && !before}
                        />
                    )
                })}
            </ul>
        </div>
    )
}

type MemoryChipsProps = {
    layer: Layer
    textColor: string
}

// The memory of a waiting layer, small enough for its header: each variable stays in view
// while the layers in front of it run.
export const MemoryChips: React.FC<MemoryChipsProps> = ({ layer, textColor }) => {
    // Only variables that hold a value: there is little room, and these are what the layers in front may use.
    const cells = layer.memory.filter(cell => cell.type !== 'function' && cell.type !== 'empty')
    const hidden = Math.max(0, cells.length - MAX_CHIPS)

    return (
        <span className='ml-auto flex min-w-0 items-center justify-end gap-3 overflow-hidden animate-in fade-in duration-500' style={{ color: textColor }}>
            {hidden > 0 && <span className='text-xs opacity-80'>+{hidden}</span>}
            {cells.slice(hidden).map((cell, position) => {
                const value = toShown(cell)
                return (
                    <span key={`${cell.name}-${position}`} className='flex shrink-0 items-center gap-1.5'>
                        <span className='font-code text-sm font-medium opacity-90'>{shorten(cell.name, MAX_NAME_LENGTH)}</span>
                        {value && (
                            <span data-chip={cell.name}>
                                <Token value={value} isNow={cell.read} className={cn('block leading-6 shadow-sm', value.text.length > 5 || value.ref !== undefined ? 'text-sm' : 'text-base')}>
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
