import React from 'react'
import { PinIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { useCodeLink } from '@/hooks/useCodeLink'
import { useLevel } from '@/hooks/useLevel'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import Count from './Count'
import Shape from './Shape'
import type { Band, Fold, SheetEntry } from '../sheet'

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-slate-500'
// the most kinds that stand in one column of a band
const ROWS = 4

// What pointing at a kind, or at a whole band, does: the code washes every part of it, and a
// click keeps it. A note stands for no part, so it only shows its tip.
const usePointing = (id: string, isNote = false) => {
    const { pick, counts, setHover, togglePick } = useCodeLink()
    const isPicked = pick?.from === 'sheet' && pick.id === id
    const point = () => setHover({ from: 'sheet', id })
    const leave = () => setHover(null)
    return {
        count: counts[id] ?? 0,
        isPicked,
        props: {
            type: 'button' as const,
            onMouseEnter: point,
            onMouseLeave: leave,
            onFocus: point,
            onBlur: leave,
            ...(isNote ? {} : { 'aria-pressed': isPicked, onClick: () => togglePick({ from: 'sheet', id }) }),
        },
    }
}

type CellProps = {
    entry: SheetEntry
    band: Band
    hasName: boolean
    // in a band that opened from a folded button: taller, for a finger
    isLoose?: boolean
}

// One kind of code: its name, and its shape on white, like two cells of a printed table.
const Cell: React.FC<CellProps> = ({ entry, band, hasName, isLoose }) => {
    const { level } = useLevel()
    const { count, isPicked, props } = usePointing(entry.partId, band.isNote)
    return (
        <button
            {...props}
            data-part={entry.partId}
            aria-label={`${entry.label[level]}: ${entry.about[level]}`}
            className={cn('grid grid-cols-subgrid rounded-[3px] text-left', hasName ? 'col-span-2' : 'col-span-1', isLoose ? 'h-9' : 'h-[22px]', FOCUS)}
        >
            {hasName && (
                <span className={cn('flex items-center justify-end whitespace-nowrap rounded-l-[3px] px-1.5 text-[11px]', band.hue.label, count > 0 ? 'font-semibold text-slate-900' : 'text-slate-600')}>
                    {entry.label[level]}
                </span>
            )}
            <span className={cn('flex items-center gap-1.5 bg-white px-1.5', hasName ? 'rounded-r-[3px]' : 'rounded-[3px]', isPicked && 'ring-1 ring-inset ring-slate-400')}>
                <Shape pattern={entry.pattern} />
                {(count > 0 || isPicked) && (
                    <span className="ml-auto flex items-center gap-1">
                        {isPicked && <PinIcon aria-label="Kept" className={cn('h-3 w-3', band.hue.ink)} />}
                        {count > 0 && <Count value={count} className={cn('text-white', band.hue.count)} />}
                    </span>
                )}
            </span>
        </button>
    )
}

// The name under a band. Pointing at it washes everything the band holds.
const BandName: React.FC<{ band: Band }> = ({ band }) => {
    const { level } = useLevel()
    const { props } = usePointing(band.id)
    const className = cn('mt-auto block w-full truncate rounded text-center text-[11px] font-bold leading-4', band.hue.ink)
    const isWhole = !band.isNote && band.entries.every(entry => entry.partId === entry.id)
    if (!isWhole) return <span className={className}>{band.title[level]}</span>
    return <button {...props} data-part={band.id} className={cn(className, FOCUS)}>{band.title[level]}</button>
}

type RibbonBandProps = {
    band: Band
    fold: Fold
    // every band is folded: they stand as tiles in two rows
    isTile: boolean
    // where the ribbon is on the page, so a folded band opens away from the edge
    side: 'top' | 'bottom'
}

// One band of the ribbon: its kinds in even columns on the band's color, its name below.
const RibbonBand: React.FC<RibbonBandProps> = ({ band, fold, isTile, side }) => {
    const { level } = useLevel()
    if (fold === 'folded') return <FoldedBand band={band} isTile={isTile} side={side} />
    const hasName = fold === 'full'
    const columnCount = Math.ceil(band.entries.length / ROWS)
    const rows = Math.ceil(band.entries.length / columnCount)
    const columns = Array.from({ length: columnCount }, (_, index) => band.entries.slice(index * rows, (index + 1) * rows))
    return (
        <section data-band={band.id} aria-label={band.title[level]} className={cn('flex h-full flex-none flex-col rounded-md px-1 pt-1', band.hue.wash)}>
            <div className="flex items-start gap-1.5">
                {columns.map((entries, index) => (
                    <div key={index} className={cn('grid gap-y-0.5', hasName ? 'grid-cols-[auto_auto]' : 'grid-cols-[auto]')}>
                        {entries.map(entry => <Cell key={entry.id} entry={entry} band={band} hasName={hasName} />)}
                    </div>
                ))}
            </div>
            <BandName band={band} />
        </section>
    )
}

// A band where there is no room: a scrap of its code and its name. It opens the band as a list.
const FoldedBand: React.FC<Omit<RibbonBandProps, 'fold'>> = ({ band, isTile, side }) => {
    const { counts } = useCodeLink()
    const { level } = useLevel()
    const count = band.entries.reduce((sum, entry) => sum + (counts[entry.partId] ?? 0), 0)
    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    data-band={band.id}
                    className={cn(
                        'relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-1',
                        isTile ? 'h-full' : 'h-full w-[76px] flex-none',
                        band.hue.wash, band.hue.ink, FOCUS,
                    )}
                >
                    <code aria-hidden="true" className="whitespace-pre font-code text-[13px] font-bold leading-4">{band.mark}</code>
                    <span className="text-center text-[10.5px] font-semibold leading-3">{band.title[level]}</span>
                    {count > 0 && <Count value={count} className={cn('absolute right-0.5 top-0.5 text-white', band.hue.count)} />}
                </button>
            </PopoverTrigger>
            <PopoverContent
                side={side === 'top' ? 'bottom' : 'top'}
                align="start"
                collisionPadding={8}
                onOpenAutoFocus={event => event.preventDefault()}
                className={cn('w-auto max-w-[calc(100vw-16px)] border-0 p-1.5 shadow-xl', band.hue.wash)}
            >
                <p className={cn('px-1 pb-1 text-xs font-bold', band.hue.ink)}>{band.title[level]}</p>
                <div className="grid grid-cols-[auto_auto] gap-y-0.5">
                    {band.entries.map(entry => <Cell key={entry.id} entry={entry} band={band} hasName isLoose />)}
                </div>
            </PopoverContent>
        </Popover>
    )
}

export default RibbonBand
