import React from 'react'

import { cn } from '@/lib/utils'
import { useCodeLink } from '@/hooks/useCodeLink'
import { useLevel } from '@/hooks/useLevel'
import { getTone } from '@/components/code-view/tones'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import Count from './Count'
import Shape from './Shape'
import type { Band, SheetEntry, Way } from '../sheet'

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-500'

// The height of a row and the size of its letters.
type Size = { row: string, text: string }

const getSize = (way: Way): Size => ({ row: way.isSnug ? 'h-[19px]' : 'h-6', text: way.isSmall ? 'text-[11px]' : 'text-xs' })
// a row for a finger
const LOOSE: Size = { row: 'h-9', text: 'text-xs' }

// What pointing at a kind, or at a whole band, does: the code washes every part of it. On a
// touch screen a tap does. A note stands for no part, so it only shows its tip.
const usePointing = (id: string, isNote = false) => {
    const { spot, counts, setHover, endHover, tap } = useCodeLink()
    const point = () => setHover({ from: 'sheet', id })
    const leave = () => endHover('sheet')
    return {
        count: counts[id] ?? 0,
        isLit: spot?.id === id,
        props: {
            type: 'button' as const,
            // a click leaves the focus where it is, often in the editor; Tab still gets here
            onMouseDown: (event: React.MouseEvent) => event.preventDefault(),
            onMouseEnter: point,
            onMouseLeave: leave,
            onFocus: point,
            onBlur: leave,
            ...(isNote ? {} : { onClick: () => tap({ from: 'sheet', id }) }),
        },
    }
}

type CellProps = {
    entry: SheetEntry
    band: Band
    hasName: boolean
    size: Size
}

// One kind of code: its name, and its shape. Only a kind that is in the code stands out: it is
// dark, with a number that says how often.
const Cell: React.FC<CellProps> = ({ entry, band, hasName, size }) => {
    const { level } = useLevel()
    const { count, isLit, props } = usePointing(entry.partId, band.isNote)
    const isUsed = count > 0
    return (
        <button
            {...props}
            data-part={entry.partId}
            data-entry={entry.id}
            aria-label={`${entry.label[level]}: ${entry.about[level]}`}
            className={cn('col-span-full grid grid-cols-subgrid items-center rounded px-1.5 text-left', size.row, FOCUS)}
        >
            {hasName && (
                <span className={cn('whitespace-nowrap pr-2', size.text, isUsed ? 'font-medium text-slate-900' : 'text-slate-500')}>
                    {entry.label[level]}
                </span>
            )}
            <span className="flex items-center gap-2">
                <Shape pattern={entry.pattern} voice={isLit ? 'lit' : isUsed ? 'used' : 'quiet'} className={size.text} />
                {isUsed && <Count value={count} className={cn(getTone(entry.id).marker, getTone(entry.id).ink)} />}
            </span>
        </button>
    )
}

// The name over the kinds of a band. Pointing at it washes everything the band holds.
const BandName: React.FC<{ band: Band, size: Size }> = ({ band, size }) => {
    const { level } = useLevel()
    const { props } = usePointing(band.id)
    const className = cn('col-span-full flex items-center whitespace-nowrap rounded px-1.5 text-left font-semibold text-slate-700', size.row, size.text)
    const isWhole = !band.isNote && band.entries.every(entry => entry.partId === entry.id)
    if (!isWhole) return <span className={className}>{band.title[level]}</span>
    return <button {...props} data-part={band.id} className={cn(className, 'hover:text-slate-950', FOCUS)}>{band.title[level]}</button>
}

type RibbonBandProps = {
    band: Band
    way: Way
}

// One band of the map: its name, and its kinds below each other. The names and the shapes line
// up with those of the other bands in the column.
const RibbonBand: React.FC<RibbonBandProps> = ({ band, way }) => {
    const { level } = useLevel()
    const size = getSize(way)
    return (
        <section data-band={band.id} aria-label={band.title[level]} className={cn('col-span-full grid grid-cols-subgrid', way.isSnug ? 'p-0.5' : 'px-0.5 py-1')}>
            <BandName band={band} size={size} />
            {band.entries.map(entry => <Cell key={entry.id} entry={entry} band={band} hasName={way.look === 'names'} size={size} />)}
        </section>
    )
}

// A band on a page too small for the map: a scrap of its code and its name. It opens the band as a list.
export const BandTile: React.FC<{ band: Band }> = ({ band }) => {
    const { counts } = useCodeLink()
    const { level } = useLevel()
    const count = band.entries.reduce((sum, entry) => sum + (counts[entry.partId] ?? 0), 0)
    const tone = getTone(band.id)
    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    data-band={band.id}
                    className={cn(
                        'relative flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 bg-white px-0.5',
                        count > 0 ? 'text-slate-900' : 'text-slate-500', FOCUS,
                    )}
                >
                    <code aria-hidden="true" className="whitespace-pre font-code text-[13px] font-semibold leading-4">{band.mark}</code>
                    <span className="text-center text-[10px] font-medium leading-[11px]">{band.title[level]}</span>
                    {count > 0 && <Count value={count} className={cn('absolute right-0.5 top-0.5', tone.marker, tone.ink)} />}
                </button>
            </PopoverTrigger>
            <PopoverContent
                side="top"
                align="start"
                collisionPadding={8}
                onOpenAutoFocus={event => event.preventDefault()}
                className="w-auto max-w-[calc(100vw-16px)] p-1.5 shadow-xl"
            >
                <p className="px-2 pb-1 text-xs font-semibold text-slate-700">{band.title[level]}</p>
                <div className="grid grid-cols-[auto_auto]">
                    {band.entries.map(entry => <Cell key={entry.id} entry={entry} band={band} hasName size={LOOSE} />)}
                </div>
            </PopoverContent>
        </Popover>
    )
}

export default RibbonBand
