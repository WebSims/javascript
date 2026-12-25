import React from 'react'

import { cn } from '@/lib/utils'
import { useCodeLink } from '@/hooks/useCodeLink'
import { useLevel } from '@/hooks/useLevel'
import { getTone } from '@/components/code-view/tones'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import Count from './Count'
import Shape from './Shape'
import type { Air, Band, Fold, SheetEntry } from '../sheet'

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-500'

// How far apart things stand, and the most kinds in one column of a band.
const AIR: Record<Air, { rows: number, row: string, band: string, columns: string }> = {
    roomy: { rows: 5, row: 'h-7', band: 'gap-1 px-4', columns: 'gap-6' },
    snug: { rows: 5, row: 'h-[22px]', band: 'gap-0.5 px-2', columns: 'gap-3' },
    line: { rows: 4, row: 'h-6', band: 'gap-0.5 px-1', columns: 'gap-1' },
}

// What pointing at a kind, or at a whole band, does: the code washes every part of it. On a
// touch screen a tap does. A note stands for no part, so it only shows its tip.
const usePointing = (id: string, isNote = false) => {
    const { spot, counts, setHover, tap } = useCodeLink()
    const point = () => setHover({ from: 'sheet', id })
    const leave = () => setHover(null)
    return {
        count: counts[id] ?? 0,
        isLit: spot?.id === id,
        props: {
            type: 'button' as const,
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
    // the height of the row
    className: string
}

// One kind of code: its name, and its shape. Only a kind that is in the code stands out: it is
// dark, with a number that says how often.
const Cell: React.FC<CellProps> = ({ entry, band, hasName, className }) => {
    const { level } = useLevel()
    const { count, isLit, props } = usePointing(entry.partId, band.isNote)
    const isUsed = count > 0
    return (
        <button
            {...props}
            data-part={entry.partId}
            data-entry={entry.id}
            aria-label={`${entry.label[level]}: ${entry.about[level]}`}
            className={cn('grid grid-cols-subgrid items-center rounded-md px-2 text-left', hasName ? 'col-span-2' : 'col-span-1', className, FOCUS)}
        >
            {hasName && (
                <span className={cn('whitespace-nowrap pr-3 text-xs', isUsed ? 'font-medium text-slate-900' : 'text-slate-500')}>
                    {entry.label[level]}
                </span>
            )}
            <span className="flex items-center gap-2">
                <Shape pattern={entry.pattern} voice={isLit ? 'lit' : isUsed ? 'used' : 'quiet'} />
                {isUsed && <Count value={count} className={cn(getTone(entry.id).marker, getTone(entry.id).ink)} />}
            </span>
        </button>
    )
}

// The name over the kinds of a band. Pointing at it washes everything the band holds.
const BandName: React.FC<{ band: Band }> = ({ band }) => {
    const { level } = useLevel()
    const { props } = usePointing(band.id)
    const className = 'block self-start rounded px-2 text-left text-xs font-semibold leading-5 text-slate-700'
    const isWhole = !band.isNote && band.entries.every(entry => entry.partId === entry.id)
    if (!isWhole) return <span className={className}>{band.title[level]}</span>
    return <button {...props} data-part={band.id} className={cn(className, 'hover:text-slate-950', FOCUS)}>{band.title[level]}</button>
}

type RibbonBandProps = {
    band: Band
    fold: Fold
    air: Air
    // every band is folded: they stand as tiles in two rows
    isTile: boolean
}

// One band of the ribbon: its name, its kinds in even columns, and a hairline before it.
// The line of the first band falls off the edge of the ribbon.
const RibbonBand: React.FC<RibbonBandProps> = ({ band, fold, air, isTile }) => {
    const { level } = useLevel()
    if (fold === 'folded') return <FoldedBand band={band} isTile={isTile} />
    const hasName = fold === 'full'
    const columnCount = Math.ceil(band.entries.length / AIR[air].rows)
    const rows = Math.ceil(band.entries.length / columnCount)
    const columns = Array.from({ length: columnCount }, (_, index) => band.entries.slice(index * rows, (index + 1) * rows))
    return (
        <section
            data-band={band.id}
            aria-label={band.title[level]}
            className={cn('-ml-px flex flex-none flex-col border-l border-slate-200', AIR[air].band)}
        >
            <BandName band={band} />
            <div className={cn('flex items-start', AIR[air].columns)}>
                {columns.map((entries, index) => (
                    <div key={index} className={cn('grid', hasName ? 'grid-cols-[auto_auto]' : 'grid-cols-[auto]')}>
                        {entries.map(entry => <Cell key={entry.id} entry={entry} band={band} hasName={hasName} className={AIR[air].row} />)}
                    </div>
                ))}
            </div>
        </section>
    )
}

// A band where there is no room: a scrap of its code and its name. It opens the band as a list.
const FoldedBand: React.FC<Pick<RibbonBandProps, 'band' | 'isTile'>> = ({ band, isTile }) => {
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
                        'relative flex h-full min-w-0 flex-col items-center justify-center gap-0.5 rounded-md bg-slate-50 px-1',
                        !isTile && 'w-[76px] flex-none',
                        count > 0 ? 'text-slate-900' : 'text-slate-500', FOCUS,
                    )}
                >
                    <code aria-hidden="true" className="whitespace-pre font-code text-[13px] font-semibold leading-4">{band.mark}</code>
                    <span className="text-center text-[10.5px] font-medium leading-3">{band.title[level]}</span>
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
                    {band.entries.map(entry => <Cell key={entry.id} entry={entry} band={band} hasName className="h-9" />)}
                </div>
            </PopoverContent>
        </Popover>
    )
}

export default RibbonBand
