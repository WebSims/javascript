import React from 'react'
import { Shapes } from 'lucide-react'
import { cn } from '@/lib/utils'
import { HeapItem } from '@/core/stepViews'
import { SHELF, fitValue, shorten } from '@/components/stage/geometry'
import { getObjectBadge } from '@/components/stage/colors'
import { useStageMotion } from '@/components/stage/motion'
import Token, { ObjectBadge, TokenText } from '@/components/stage/Token'

type ObjectsShelfProps = {
    // Objects in columns, or in one group that wraps into rows on a narrow screen.
    columns: HeapItem[][]
    isNarrow: boolean
    style: React.CSSProperties
}

const MAX_VALUE_LENGTH = 8

// One object or array. Its badge is its identity: every value that points to this object
// carries the same badge.
const ObjectCard: React.FC<{ object: HeapItem }> = ({ object }) => {
    const { isAnimated } = useStageMotion()
    const { color } = getObjectBadge(object.ref)

    return (
        <div
            data-object={object.ref}
            className={cn('min-w-0 rounded-xl border-2 bg-white px-2 pb-2 shadow-lg', isAnimated && 'animate-in fade-in zoom-in-90 duration-300')}
            style={{ borderColor: color }}
        >
            <div className='flex items-center gap-1.5 text-sm font-bold text-slate-800' style={{ height: SHELF.title }}>
                <ObjectBadge objectRef={object.ref} className='h-4 w-4' />
                {object.type}
            </div>
            {object.entries.length === 0 && <span className='text-sm text-slate-400'>empty</span>}
            <ul className='flex flex-wrap gap-1.5'>
                {object.entries.map(entry => {
                    const text = fitValue(entry, MAX_VALUE_LENGTH)
                    return (
                        <li
                            key={entry.key}
                            className={cn(
                                'flex flex-col items-center justify-center gap-0.5 rounded-lg px-1.5 transition-[background-color,box-shadow] duration-500',
                                entry.changed ? 'bg-amber-100 ring-2 ring-amber-400' : 'bg-slate-100',
                            )}
                            style={{ height: SHELF.row - 6 }}
                        >
                            <span className='font-code text-xs font-semibold leading-4 text-slate-600'>{shorten(entry.key, MAX_VALUE_LENGTH)}</span>
                            <Token
                                key={`${entry.type}-${entry.text}`}
                                value={entry}
                                isNow={entry.changed}
                                className={cn('leading-5', text.length > 5 || entry.ref !== undefined ? 'text-xs' : 'text-sm', text.length > 8 && 'tracking-tighter', isAnimated && 'animate-in zoom-in-50 duration-300')}
                            >
                                <TokenText value={entry} text={text} />
                            </Token>
                        </li>
                    )
                })}
            </ul>
        </div>
    )
}

// Objects and arrays stand beside the stack, because every layer can reach them.
// A variable does not hold one: it holds a link, drawn with the object's badge.
const ObjectsShelf: React.FC<ObjectsShelfProps> = ({ columns, isNarrow, style }) => (
    <section aria-label='Objects' className='absolute left-0 top-0' style={style}>
        <h3 className='flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500' style={{ height: SHELF.head }}>
            <Shapes aria-hidden='true' className='h-4 w-4 text-indigo-500' />
            Objects
        </h3>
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
