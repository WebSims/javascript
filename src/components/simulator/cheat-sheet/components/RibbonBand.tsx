import React from 'react'
import { ChevronDownIcon, PinIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { useCodeLink } from '@/hooks/useCodeLink'
import { useLevel } from '@/hooks/useLevel'
import { isUnder } from '@/components/code-view/marks'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import Count from './Count'
import Drawing from '../visuals'
import { Band, Fold, Hue, getBandTitle, getButtons } from '../ribbon'
import { SheetEntry, getWords } from '../sheet'

// What an entry of the ribbon knows, and what pointing at it does: the code washes every part
// of that kind, and a click keeps it.
const useEntry = (entry: SheetEntry) => {
    const { spot, pick, counts, setHover, togglePick } = useCodeLink()
    const { level } = useLevel()
    const words = getWords(entry, level)
    const isPicked = pick?.from === 'sheet' && pick.id === entry.id
    return {
        words,
        count: counts[entry.id] ?? 0,
        isSpot: spot?.id === entry.id,
        isOnPath: Boolean(spot?.id && isUnder(spot.id, entry.id)),
        isPicked,
        props: {
            type: 'button' as const,
            'data-entry': entry.id,
            'aria-pressed': isPicked,
            'aria-label': `${words.label}: ${words.title}`,
            onMouseEnter: () => setHover({ from: 'sheet', id: entry.id }),
            onMouseLeave: () => setHover(null),
            onFocus: () => setHover({ from: 'sheet', id: entry.id }),
            onBlur: () => setHover(null),
            onClick: () => togglePick({ from: 'sheet', id: entry.id }),
        },
    }
}

type ButtonProps = {
    entry: SheetEntry
    hue: Hue
    // in a band that opened from a folded button, where the marker does not reach
    isLoose?: boolean
}

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-slate-400'
// Words of an entry the code uses are dark; the rest are quiet. The width never changes with
// it, so the ribbon does not need to fit again.
const wordsOf = (count: number, isOnPath: boolean) => count > 0 || isOnPath ? 'text-slate-900' : 'text-slate-500'

// A big button: the drawing over a short name, and the count in the corner.
const LargeButton: React.FC<ButtonProps> = ({ entry, hue, isLoose }) => {
    const { words, count, isSpot, isOnPath, isPicked, props } = useEntry(entry)
    return (
        <button
            {...props}
            className={cn(
                'relative flex min-w-[52px] max-w-[84px] flex-none flex-col items-center gap-1 rounded-md px-1.5 pb-1 pt-1.5 transition-colors duration-200',
                FOCUS,
                isLoose && 'hover:bg-white',
                isLoose && isPicked && 'bg-white shadow-sm',
            )}
        >
            <Drawing
                id={entry.id}
                className={cn('h-8 w-8 flex-none transition-[opacity,transform] duration-200', hue.ink, count === 0 && !isOnPath && 'opacity-70', isSpot && 'scale-110')}
            />
            <span className={cn('text-center text-[11px] leading-[13px] transition-colors duration-200', wordsOf(count, isOnPath))}>{words.label}</span>
            {count > 0 && <Count value={count} className={cn('absolute -right-0.5 top-0', hue.count)} />}
            {isPicked && <PinIcon aria-label="Kept" className={cn('absolute left-0.5 top-0.5 h-3 w-3', hue.ink)} />}
        </button>
    )
}

// A small button: a small drawing beside the name. Three of them stand in one column.
const SmallButton: React.FC<ButtonProps> = ({ entry, hue, isLoose }) => {
    const { words, count, isSpot, isOnPath, isPicked, props } = useEntry(entry)
    return (
        <button
            {...props}
            className={cn(
                'relative flex h-[21px] flex-none items-center gap-1.5 whitespace-nowrap rounded px-1.5 text-left text-xs transition-colors duration-200',
                FOCUS,
                wordsOf(count, isOnPath),
                isLoose && 'hover:bg-white',
                isLoose && isPicked && 'bg-white shadow-sm',
            )}
        >
            <Drawing
                id={entry.id}
                className={cn('h-4 w-4 flex-none transition-[opacity,transform] duration-200', hue.ink, count === 0 && !isOnPath && 'opacity-70', isSpot && 'scale-125')}
            />
            <span>{words.label}</span>
            <Count value={count} className={cn(hue.count, count === 0 && 'invisible')} />
            {isPicked && <PinIcon aria-label="Kept" className={cn('h-3 w-3 flex-none', hue.ink)} />}
        </button>
    )
}

// An entry with entries of its own, like For: its name on top, its entries as small buttons.
const Nest: React.FC<ButtonProps> = ({ entry, hue, isLoose }) => {
    const { words, isOnPath, props } = useEntry(entry)
    return (
        <div className="flex flex-none flex-col">
            <button
                {...props}
                className={cn('relative h-3.5 rounded px-1.5 text-left text-[10px] font-semibold uppercase leading-[14px] tracking-wide transition-colors duration-200', FOCUS, isOnPath ? hue.label : 'text-slate-500')}
            >
                {words.label}
            </button>
            {entry.items.map(item => <SmallButton key={item.id} entry={item} hue={hue} isLoose={isLoose} />)}
        </div>
    )
}

// The name under a band. When the band is an entry, pointing at the name washes all of it.
const BandName: React.FC<{ band: Band }> = ({ band }) => {
    const { level } = useLevel()
    const entry = band.entry && band.entry.items.length > 0 ? band.entry : null
    const className = cn('relative mt-auto block h-4 w-full truncate rounded px-1 text-center text-[10.5px] font-medium leading-4', band.hue.label)
    if (!entry) return <span className={className}>{getBandTitle(band, level)}</span>
    return <EntryName entry={entry} className={className} />
}

const EntryName: React.FC<{ entry: SheetEntry, className: string }> = ({ entry, className }) => {
    const { words, props } = useEntry(entry)
    return <button {...props} className={cn(className, FOCUS)}>{words.label}</button>
}

type RibbonBandProps = {
    band: Band
    fold: Fold
    // where the ribbon is on the page, so a folded band opens away from the edge
    side: 'top' | 'bottom'
    isLoose?: boolean
}

// One band of the ribbon, with its color behind it and its name under it.
const RibbonBand: React.FC<RibbonBandProps> = ({ band, fold, side, isLoose }) => {
    const { level } = useLevel()
    if (fold === 'folded') return <FoldedBand band={band} side={side} />
    const leaves = band.items.filter(entry => entry.items.length === 0)
    const nests = band.items.filter(entry => entry.items.length > 0)
    return (
        <section aria-label={getBandTitle(band, level)} className={cn('flex flex-none flex-col rounded-lg px-1 pb-0.5 pt-1', isLoose ? 'min-h-24' : 'h-full', band.hue.wash)}>
            <div className="flex items-start gap-0.5">
                {fold === 'large'
                    ? leaves.map(entry => <LargeButton key={entry.id} entry={entry} hue={band.hue} isLoose={isLoose} />)
                    : leaves.length > 0 && (
                        <div className="grid grid-flow-col grid-rows-3 gap-x-0.5">
                            {leaves.map(entry => <SmallButton key={entry.id} entry={entry} hue={band.hue} isLoose={isLoose} />)}
                        </div>
                    )}
                {nests.map(entry => <Nest key={entry.id} entry={entry} hue={band.hue} isLoose={isLoose} />)}
            </div>
            <BandName band={band} />
        </section>
    )
}

// A band where there is no room: one button with the band's first drawing. It opens the band.
const FoldedBand: React.FC<{ band: Band, side: 'top' | 'bottom' }> = ({ band, side }) => {
    const { counts } = useCodeLink()
    const { level } = useLevel()
    const title = getBandTitle(band, level)
    const buttons = getButtons(band)
    const count = buttons.reduce((sum, entry) => sum + (counts[entry.id] ?? 0), 0)
    const holds = [band.entry?.id, ...band.items.map(entry => entry.id), ...buttons.map(entry => entry.id)].filter(Boolean)
    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    data-holds={holds.join(' ')}
                    aria-label={`${title}: open the band`}
                    className={cn('relative flex h-full w-14 min-w-11 shrink flex-col items-center gap-1 rounded-lg px-0.5 pb-1 pt-2', FOCUS, band.hue.wash)}
                >
                    <Drawing id={buttons[0].id} className={cn('h-7 w-7 flex-none', band.hue.ink)} />
                    <span lang="en" className={cn('w-full hyphens-auto text-center text-[10.5px] font-medium leading-[13px] [overflow-wrap:anywhere]', band.hue.label)}>{title}</span>
                    <ChevronDownIcon className={cn('mt-auto h-3 w-3 flex-none', band.hue.label, side === 'bottom' && 'rotate-180')} />
                    {count > 0 && <Count value={count} className={cn('absolute -right-0.5 top-0', band.hue.count)} />}
                </button>
            </PopoverTrigger>
            <PopoverContent side={side === 'top' ? 'bottom' : 'top'} align="start" collisionPadding={8} onOpenAutoFocus={event => event.preventDefault()} className="w-auto max-w-[calc(100vw-16px)] p-1.5">
                <RibbonBand band={band} fold={buttons.length > 4 ? 'small' : 'large'} side={side} isLoose />
            </PopoverContent>
        </Popover>
    )
}

export default RibbonBand
