import React, { RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useCodeLink } from '@/hooks/useCodeLink'
import { useLevel } from '@/hooks/useLevel'
import CodeText from '@/components/code/CodeText'
import GlideBox, { Box } from '@/components/motion/GlideBox'
import { isUnder } from '@/components/code-view/marks'
import { getTone } from '@/components/code-view/tones'
import RibbonBand from './components/RibbonBand'
import { SHEET, Band, SheetEntry, SheetGroup, getFolds, getKinds, getMostSqueeze } from './sheet'

// Layout effects only run in a browser; tests draw on the server.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

// The height of the row of tabs, which the tip of a ribbon at the bottom stands over.
const TABS_HEIGHT = 36
const TIP_WIDTH = 288

type Side = 'top' | 'bottom'

// How squeezed the bands must be to fit the width without scrolling. Each time the row is too
// wide, the next level is tried, before the page is painted. A new width, tab or set of used
// entries starts over from the roomiest level.
const useFitLevel = (ref: RefObject<HTMLDivElement | null>, mostLevel: number, key: string) => {
    const [fit, setFit] = useState({ level: 0, key, width: 0 })
    if (fit.key !== key) setFit({ ...fit, level: 0, key })

    useBrowserLayoutEffect(() => {
        const row = ref.current
        if (!row || fit.key !== key || fit.level >= mostLevel) return
        if (row.scrollWidth > row.clientWidth + 1) setFit(current => ({ ...current, level: current.level + 1 }))
    })

    useEffect(() => {
        const row = ref.current
        if (!row || typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(([item]) => {
            const width = Math.round(item.contentRect.width)
            setFit(current => current.width === width ? current : { ...current, level: 0, width })
        })
        observer.observe(row)
        return () => observer.disconnect()
    }, [ref])

    return fit.key === key ? fit : { ...fit, level: 0 }
}

// A tip shows a moment after the mouse stops on an entry; from one entry to the next it follows
// at once, the way the tips of a ribbon do.
const useTipId = (id: string | null) => {
    const [tipId, setTipId] = useState<string | null>(null)
    useEffect(() => {
        if (id === tipId) return
        const timer = setTimeout(() => setTipId(id), id === null ? 120 : tipId ? 0 : 450)
        return () => clearTimeout(timer)
    }, [id, tipId])
    return tipId
}

type TipProps = {
    entry: SheetEntry
    isNote: boolean
    box: Box
    hostWidth: number
    side: Side
}

// What a kind does in one sentence, with real code of it, beside the entry the mouse is on.
const Tip: React.FC<TipProps> = ({ entry, isNote, box, hostWidth, side }) => {
    const { counts } = useCodeLink()
    const { level } = useLevel()
    const count = counts[entry.partId] ?? 0
    const left = Math.max(4, Math.min(box.left + box.width / 2 - TIP_WIDTH / 2, hostWidth - TIP_WIDTH - 4))
    return (
        <div
            role="tooltip"
            style={{ left, width: TIP_WIDTH, ...(side === 'top' ? { top: '100%', marginTop: 6 } : { bottom: `calc(100% + ${TABS_HEIGHT + 6}px)` }) }}
            className="pointer-events-none absolute z-30 animate-in rounded-lg bg-white px-3 py-2 text-slate-900 shadow-xl ring-1 ring-slate-900/10 fade-in-0 zoom-in-95"
        >
            <p className="text-[13px] font-semibold leading-snug">{entry.label[level]}</p>
            <p className="mt-0.5 text-xs leading-snug text-slate-700">{entry.about[level]}</p>
            {entry.example && (
                <code className="mt-1.5 block truncate rounded bg-slate-50 px-1.5 py-0.5 font-code text-xs text-slate-700 ring-1 ring-slate-100">
                    <CodeText code={entry.example} />
                </code>
            )}
            {!isNote && (
                <p className="mt-1.5 text-[11px] leading-4 text-slate-500">
                    {count > 0 ? `${count} in your code. Click to keep ${count === 1 ? 'it' : 'them'} lit.` : 'Not in your code yet.'}
                </p>
            )}
        </div>
    )
}

// The button of an entry or a band on the row, or the folded band that holds it.
const findPlace = (row: HTMLElement, bands: Band[], id: string): HTMLElement | null => {
    const button = row.querySelector<HTMLElement>(`[data-part="${id}"]`)
    if (button) return button
    const band = bands.find(item => isUnder(id, item.id) || item.entries.some(entry => entry.partId === id))
    return band ? row.querySelector<HTMLElement>(`button[data-band="${band.id}"]`) : null
}

const measure = (element: HTMLElement, frame: HTMLElement): Box => {
    const rect = element.getBoundingClientRect()
    const origin = frame.getBoundingClientRect()
    return { left: rect.left - origin.left, top: rect.top - origin.top, width: rect.width, height: rect.height }
}

type BodyProps = {
    group: SheetGroup
    side: Side
    // the whole ribbon: the tip stands outside it, so it is drawn there
    host: HTMLElement | null
}

// The bands of one tab, side by side, with a marker that glides to the entry of the spot.
const RibbonBody: React.FC<BodyProps> = ({ group, side, host }) => {
    const { spot, hover, counts } = useCodeLink()
    const { level } = useLevel()
    const rowRef = useRef<HTMLDivElement>(null)
    const { bands } = group
    const countKey = getKinds(group).map(entry => counts[entry.partId] ?? 0).join(' ')
    const fit = useFitLevel(rowRef, getMostSqueeze(bands.length), `${group.id}|${level}|${countKey}`)
    const folds = getFolds(bands.length, fit.level)
    const isTiled = folds.every(fold => fold === 'folded')
    const spotId = spot?.id ?? null
    const tipId = useTipId(hover?.from === 'sheet' ? hover.id : null)
    const tipBand = tipId ? bands.find(band => band.entries.some(entry => entry.partId === tipId)) : undefined
    const tipEntry = tipBand?.entries.find(entry => entry.partId === tipId)
    const [marker, setMarker] = useState<Box | null>(null)
    const [tipBox, setTipBox] = useState<Box | null>(null)

    useBrowserLayoutEffect(() => {
        const row = rowRef.current
        if (!row) return
        const place = spotId ? findPlace(row, bands, spotId) : null
        setMarker(place && measure(place, row))
        // a folded band opens with its names and shapes, so it needs no tip
        const button = tipId ? row.querySelector<HTMLElement>(`[data-part="${tipId}"]`) : null
        setTipBox(button && host ? measure(button, host) : null)
    }, [spotId, tipId, fit.level, fit.width, bands, host, level, countKey])

    return (
        <>
            <div className={cn('px-2 py-1.5', side === 'top' ? 'h-[132px]' : 'h-[114px]')}>
                <div
                    ref={rowRef}
                    style={isTiled ? { gridTemplateColumns: `repeat(${Math.ceil(bands.length / 2)}, minmax(0, 1fr))` } : undefined}
                    className={cn('relative h-full gap-1 overflow-hidden', isTiled ? 'grid grid-rows-2' : 'flex')}
                >
                    {bands.map((band, index) => <RibbonBand key={band.id} band={band} fold={folds[index]} isTile={isTiled} side={side} />)}
                    <GlideBox box={marker} className={cn('z-10 rounded-[4px] ring-2 ring-inset', getTone(spotId).ring)} />
                </div>
            </div>
            {host && tipBand && tipEntry && tipBox && createPortal(
                <Tip entry={tipEntry} isNote={tipBand.isNote} box={tipBox} hostWidth={host.clientWidth} side={side} />, host)}
        </>
    )
}

type TabProps = {
    group: SheetGroup
    isActive: boolean
    onShow: () => void
}

// The tab of one group, in its color, with how many of its kinds the code uses. Pointing at it
// washes every part of the group in the code.
const Tab: React.FC<TabProps> = ({ group, isActive, onShow }) => {
    const { counts, setHover } = useCodeLink()
    const { level } = useLevel()
    const tone = getTone(group.id)
    const kinds = getKinds(group)
    const used = kinds.filter(entry => counts[entry.partId]).length
    return (
        <button
            type="button"
            role="tab"
            aria-selected={isActive}
            onMouseEnter={() => setHover({ from: 'sheet', id: group.id })}
            onMouseLeave={() => setHover(null)}
            onClick={onShow}
            className={cn(
                'relative flex h-full flex-none items-center gap-1 rounded-t-md px-1.5 text-[13px] outline-none sm:gap-1.5 sm:px-2.5 sm:text-sm transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-slate-400',
                isActive ? cn('font-semibold', tone.ink) : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
            )}
        >
            <span aria-hidden="true" className={cn('h-2 w-2 flex-none rounded-full', tone.dot)} />
            {group.title[level]}
            <span title={`${used} of ${kinds.length} kinds in your code`} className={cn('hidden rounded-full px-1.5 text-[10px] font-semibold leading-4 sm:inline', isActive ? tone.count : 'bg-slate-100 text-slate-500')}>
                {used}/{kinds.length}
            </span>
            <span aria-hidden="true" className={cn('absolute inset-x-2 bottom-0 h-0.5 rounded-full transition-opacity duration-200', tone.dot, isActive ? 'opacity-100' : 'opacity-0')} />
        </button>
    )
}

type CheatSheetProps = {
    isOpen: boolean
    onOpenChange: (isOpen: boolean) => void
    // on top of code mode on a computer, at the bottom on a phone
    side: Side
}

// The cheat sheet as a ribbon: a tab for each group and its kinds of code as colorful buttons,
// all in sight without scrolling. Shut, only the tabs stay; a tab opens it again.
const CheatSheet: React.FC<CheatSheetProps> = ({ isOpen, onOpenChange, side }) => {
    const { group: groupId, setGroup } = useCodeLink()
    const { level } = useLevel()
    const group = SHEET.find(entry => entry.id === groupId) ?? SHEET[0]
    const [host, setHost] = useState<HTMLDivElement | null>(null)

    return (
        <div ref={setHost} className={cn('relative z-20 flex-none bg-white', side === 'top' ? 'border-b border-slate-200' : 'border-t border-slate-200')}>
            <div role="tablist" aria-label="Cheat sheet" className="flex items-center gap-0.5 border-b border-slate-100 px-2 sm:gap-1" style={{ height: TABS_HEIGHT }}>
                {SHEET.map(entry => (
                    <Tab
                        key={entry.id}
                        group={entry}
                        isActive={isOpen && entry.id === group.id}
                        onShow={() => {
                            setGroup(entry.id)
                            onOpenChange(true)
                        }}
                    />
                ))}
                <p className="ml-3 hidden min-w-0 truncate text-xs text-slate-500 xl:block">
                    {group.about[level]} Point at a kind to find it in your code.
                </p>
                <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onOpenChange(!isOpen)}
                    aria-label={isOpen ? 'Shut the cheat sheet' : 'Open the cheat sheet'}
                    aria-expanded={isOpen}
                    className="ml-auto h-7 w-7 flex-none"
                >
                    {(side === 'top') === isOpen ? <ChevronUpIcon /> : <ChevronDownIcon />}
                </Button>
            </div>
            <div inert={!isOpen} className={cn('grid transition-[grid-template-rows] duration-300 ease-out', isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                <div className="min-h-0 overflow-hidden">
                    <RibbonBody group={group} side={side} host={host} />
                </div>
            </div>
        </div>
    )
}

export default CheatSheet
