import React from 'react'
import { cn } from '@/lib/utils'
import { MemoryCell } from '@/core/stepViews'
import { getObjectColor } from '@/components/stage/colors'

type MemorySheetProps = {
    cells: MemoryCell[]
    isActive: boolean
}

const CellValue: React.FC<{ cell: MemoryCell }> = ({ cell }) => {
    if (cell.kind === 'empty') {
        return <span className='rounded-md border-2 border-dashed border-slate-300 px-2 text-sm text-slate-400'>empty</span>
    }
    if (cell.kind === 'function') {
        return <span className='rounded-md bg-violet-100 px-2 py-0.5 text-sm font-medium text-violet-700'>function</span>
    }
    if (cell.kind === 'object' && cell.ref !== undefined) {
        const color = getObjectColor(cell.ref)
        return (
            <span className='flex items-center gap-1.5 rounded-md border-2 px-2 text-sm font-medium' style={{ borderColor: color, color }}>
                <span className='h-2.5 w-2.5 rounded-full' style={{ backgroundColor: color }} />
                {cell.value}
            </span>
        )
    }
    return (
        <span className={cn(
            'min-w-10 rounded-md border-2 px-2 text-center font-mono text-lg font-semibold transition-colors duration-300',
            cell.changed ? 'border-amber-400 bg-amber-200 text-slate-900' : 'border-slate-300 bg-white text-slate-800'
        )}>
            {cell.value}
        </span>
    )
}

// Floats above the code sheet, so memory sits on top of the code that uses it.
const MemorySheet: React.FC<MemorySheetProps> = ({ cells, isActive }) => (
    <div
        className={cn('w-full shrink-0 self-start rounded-xl border bg-white p-3 sm:w-44 lg:w-52', isActive ? 'border-slate-300 shadow-xl' : 'border-slate-200 shadow')}
        style={{ transform: 'translateZ(48px)' }}
    >
        <h4 className='mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400'>Memory</h4>
        {cells.length === 0 && <p className='text-sm text-slate-400'>Nothing yet</p>}
        <ul className='flex flex-wrap gap-2 sm:block sm:space-y-2'>
            {cells.map(cell => (
                <li
                    key={cell.name}
                    className={cn(
                        'flex items-center justify-between gap-2 rounded-lg px-1.5 py-1 transition-all duration-300',
                        cell.read && 'bg-sky-100 ring-2 ring-sky-400',
                        cell.changed && 'animate-in zoom-in-95'
                    )}
                    aria-label={`${cell.name} is ${cell.kind === 'empty' ? 'empty' : cell.value}`}
                >
                    <span className='truncate font-mono text-sm text-slate-600'>{cell.name}</span>
                    <CellValue cell={cell} />
                </li>
            ))}
        </ul>
    </div>
)

export default MemorySheet
