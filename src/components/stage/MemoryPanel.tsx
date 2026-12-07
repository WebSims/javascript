import React from 'react'
import { cn } from '@/lib/utils'
import { Layer, MemoryCell } from '@/core/stepViews'
import { MEMORY, shorten } from '@/components/stage/geometry'
import { getObjectColor } from '@/components/stage/colors'
import { useIsAwaitingMemoryValue, useStageMotion } from '@/components/stage/motion'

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

// A long value gets less room when its variable has a long name, so both can be read.
const fitValue = (cell: Pick<MemoryCell, 'value' | 'kind'>, name: string) =>
    cell.kind === 'primitive' ? shorten(cell.value, name.length > 6 ? 7 : 11) : cell.value

const EMPTY: Pick<MemoryCell, 'value' | 'kind' | 'ref'> = { value: '', kind: 'empty', ref: undefined }

type ValueBoxProps = {
    cell: Pick<MemoryCell, 'value' | 'kind' | 'ref'>
    name: string
    isChanged: boolean
    isAnimated: boolean
}

// The box that holds a variable's value.
const ValueBox: React.FC<ValueBoxProps> = ({ cell, name, isChanged, isAnimated }) => {
    if (cell.kind === 'empty') {
        return <span className='block rounded-md border-2 border-dashed border-slate-300 px-2 text-sm leading-7 text-slate-400'>empty</span>
    }
    const color = cell.kind === 'object' && cell.ref !== undefined ? getObjectColor(cell.ref) : null
    const text = fitValue(cell, name)
    return (
        <span
            className={cn(
                'block min-w-10 whitespace-nowrap rounded-md border-2 px-2 text-center transition-colors duration-500',
                cell.kind === 'primitive' ? 'font-code font-bold leading-7' : 'text-sm font-semibold leading-7',
                cell.kind === 'primitive' && (text.length > 5 ? 'text-sm' : 'text-lg'),
                cell.kind === 'function' && 'border-violet-200 bg-violet-50 text-violet-700',
                cell.kind === 'primitive' && (isChanged ? 'border-amber-400 bg-amber-200 text-slate-900' : 'border-slate-300 bg-white text-slate-900'),
                color && 'bg-white',
            )}
            style={color ? { borderColor: color, color } : undefined}
        >
            <span key={cell.value} className={cn('inline-flex items-center gap-1.5', isAnimated && 'animate-in zoom-in-50 duration-300')}>
                {color && <span className='h-2.5 w-2.5 rounded-full' style={{ backgroundColor: color }} />}
                {text}
            </span>
        </span>
    )
}

// One variable: its name, and the box with its value.
const Cell: React.FC<CellProps> = ({ layerId, cell, before, isNew }) => {
    const { isAnimated } = useStageMotion()
    const isAwaited = useIsAwaitingMemoryValue(layerId, cell.name)
    // While a value is flying here, the box still holds what it held before.
    const shown = isAwaited ? before ?? EMPTY : cell

    return (
        <li
            className={cn(
                'flex min-w-0 items-center justify-between gap-2 rounded-lg px-1.5 transition-shadow duration-300',
                cell.read && 'bg-sky-100 ring-2 ring-sky-400',
                isNew && isAnimated && 'animate-in fade-in slide-in-from-top-2 duration-300',
            )}
            style={{ height: MEMORY.row - 6 }}
            aria-label={`${cell.name} is ${cell.kind === 'empty' ? 'empty' : cell.value}`}
        >
            <span className='shrink-0 font-code text-sm font-medium text-slate-600'>{shorten(cell.name, MAX_NAME_LENGTH)}</span>
            <span data-memory={cell.name} className='shrink-0'>
                <ValueBox cell={shown} name={cell.name} isChanged={cell.changed && !isAwaited} isAnimated={isAnimated} />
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
                'absolute overflow-hidden rounded-xl border bg-white px-2.5 transition-shadow duration-500',
                layer.status === 'waiting' ? 'border-slate-200 shadow' : 'border-slate-300 shadow-xl',
            )}
            style={style}
        >
            <h4 className='flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-400' style={{ height: MEMORY.head }}>
                Memory
                {hidden > 0 && <span className='normal-case tracking-normal'>+{hidden} more</span>}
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
    const cells = layer.memory.filter(cell => cell.kind !== 'function' && cell.kind !== 'empty')
    const hidden = Math.max(0, cells.length - MAX_CHIPS)

    return (
        <span className='ml-auto flex min-w-0 items-center justify-end gap-3 overflow-hidden animate-in fade-in duration-500' style={{ color: textColor }}>
            {hidden > 0 && <span className='text-xs opacity-80'>+{hidden}</span>}
            {cells.slice(hidden).map((cell, position) => {
                const color = cell.kind === 'object' && cell.ref !== undefined ? getObjectColor(cell.ref) : null
                return (
                    <span key={`${cell.name}-${position}`} className='flex shrink-0 items-center gap-1.5'>
                        <span className='font-code text-sm font-medium opacity-90'>{shorten(cell.name, MAX_NAME_LENGTH)}</span>
                        <span
                            data-chip={cell.name}
                            className={cn(
                                'whitespace-nowrap rounded-md bg-white px-2 font-code font-bold leading-7 text-slate-900 shadow-sm',
                                cell.value.length > 5 ? 'text-sm' : 'text-base',
                                cell.read && 'ring-2 ring-sky-400',
                            )}
                            style={color ? { color } : undefined}
                        >
                            {shorten(cell.value, 8)}
                        </span>
                    </span>
                )
            })}
        </span>
    )
}

export default MemoryPanel
