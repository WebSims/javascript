import React from 'react'
import { cn } from '@/lib/utils'
import { HeapItem } from '@/core/stepViews'
import { SHELF, shorten } from '@/components/stage/geometry'
import { getObjectColor } from '@/components/stage/colors'
import { useStageMotion } from '@/components/stage/motion'

type ObjectsShelfProps = {
    // Objects in columns, or in one group that wraps into rows on a narrow screen.
    columns: HeapItem[][]
    isNarrow: boolean
    style: React.CSSProperties
}

const MAX_VALUE_LENGTH = 8

const ObjectCard: React.FC<{ object: HeapItem }> = ({ object }) => {
    const { isAnimated } = useStageMotion()
    const color = getObjectColor(object.ref)

    return (
        <div
            data-object={object.ref}
            className={cn('min-w-0 rounded-xl border-2 bg-white px-2 pb-2 shadow-lg', isAnimated && 'animate-in fade-in zoom-in-90 duration-300')}
            style={{ borderColor: color }}
        >
            <div className='flex items-center gap-1.5 text-sm font-semibold' style={{ color, height: SHELF.title }}>
                <span className='h-2.5 w-2.5 rounded-full' style={{ backgroundColor: color }} />
                {object.kind}
            </div>
            {object.entries.length === 0 && <span className='text-sm text-slate-400'>empty</span>}
            <ul className='flex flex-wrap gap-1.5'>
                {object.entries.map(entry => (
                    <li
                        key={entry.key}
                        className={cn(
                            'flex flex-col items-center justify-center rounded-md border-2 px-2 transition-colors duration-500',
                            entry.changed ? 'border-amber-400 bg-amber-200' : 'border-slate-200 bg-white',
                        )}
                        style={{ height: SHELF.row - 6 }}
                    >
                        <span className='font-code text-xs text-slate-400'>{shorten(entry.key, MAX_VALUE_LENGTH)}</span>
                        {entry.ref !== undefined ? (
                            <span className='my-1 h-3 w-3 rounded-full' style={{ backgroundColor: getObjectColor(entry.ref) }} />
                        ) : (
                            <span key={entry.value} className={cn('font-code text-sm font-bold text-slate-800', isAnimated && 'animate-in zoom-in-50 duration-300')}>
                                {shorten(entry.value, MAX_VALUE_LENGTH)}
                            </span>
                        )}
                    </li>
                ))}
            </ul>
        </div>
    )
}

// Objects and arrays stand beside the stack, because every layer can reach them.
// A variable that holds one shows a dot in the same color.
const ObjectsShelf: React.FC<ObjectsShelfProps> = ({ columns, isNarrow, style }) => (
    <section aria-label='Objects' className='absolute left-0 top-0' style={style}>
        <h3 className='text-xs font-semibold uppercase tracking-wide text-slate-400' style={{ height: SHELF.head }}>Objects</h3>
        <div className='flex items-start' style={{ gap: SHELF.between }}>
            {columns.map((objects, position) => (
                <div
                    key={position}
                    className={cn('flex', isNarrow ? 'flex-row flex-wrap' : 'shrink-0 flex-col')}
                    style={{ gap: SHELF.between, width: isNarrow ? undefined : SHELF.width }}
                >
                    {objects.map(object => <ObjectCard key={object.ref} object={object} />)}
                </div>
            ))}
        </div>
    </section>
)

export default ObjectsShelf
