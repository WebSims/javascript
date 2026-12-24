import React, { RefObject, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { useCodeLink } from '@/hooks/useCodeLink'
import { useLevel } from '@/hooks/useLevel'
import CodeText from '@/components/code/CodeText'
import GlideBox, { Box } from '@/components/motion/GlideBox'
import { isUnder } from '@/components/code-view/marks'
import { Group, getTone } from '@/components/code-view/tones'
import RibbonBand from './components/RibbonBand'
import { getBands, getButtons, getFolds, getMostLevel } from './ribbon'
import { SHEET, SheetEntry, flattenEntries, getWords } from './sheet'

// Layout effects only run in a browser; tests draw on the server.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

// The height of the row of tabs, which the tip of a ribbon at the bottom stands over.
const TABS_HEIGHT = 36
const TIP_WIDTH = 256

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

const ENTRIES = flattenEntries(SHEET)

type TipProps = {
    entry: SheetEntry
    box: Box
    side: Side
}

// The whole idea of an entry, with its example, under the entry the mouse is on.
const Tip: React.FC<TipProps> = ({ entry, box, side }) => {
    const { counts } = useCodeLink()
    const { level } = useLevel()
    const count = counts[entry.id] ?? 0
    const left = Math.max(4, box.left + box.width / 2 - TIP_WIDTH / 2)
    return (
        <div
            role="tooltip"
            style={{ left, width: TIP_WIDTH, ...(side === 'top' ? { top: '100%', marginTop: 6 } : { bottom: `calc(100% + ${TABS_HEIGHT + 6}px)` }) }}
            className="pointer-events-none absolute z-30 animate-in rounded-lg bg-white px-3 py-2 text-slate-900 shadow-xl ring-1 ring-slate-900/10 fade-in-0 zoom-in-95"
        >
            <p className="text-[13px] font-medium leading-snug">{getWords(entry, level).title}</p>
            {entry.example && (
                <code className="mt-1.5 block truncate rounded bg-slate-50 px-1.5 py-0.5 font-code text-xs text-slate-700 ring-1 ring-slate-100">
                    <CodeText code={entry.example} />
                </code>
            )}
            <p className="mt-1.5 text-[11px] leading-4 text-slate-500">
                {count > 0 ? `${count} in your code. Click to keep ${count === 1 ? 'it' : 'them'} lit.` : 'Not in your code yet.'}
            </p>
        </div>
    )
}

type BodyProps = {
    group: SheetEntry
    side: Side
    // the whole ribbon: the tip stands outside it, so it is drawn there
    host: HTMLElement | null
}

// The bands of one tab, side by side, with a marker that glides to the entry of the spot.
const RibbonBody: React.FC<BodyProps> = ({ group, side, host }) => {
    const { spot, hover, counts } = useCodeLink()
    const { level } = useLevel()
    const rowRef = useRef<HTMLDivElement>(null)
    const bands = useMemo(() => getBands(group), [group])
    const usedKey = bands.flatMap(getButtons).filter(entry => counts[entry.id]).map(entry => entry.id).join(' ')
    const fit = useFitLevel(rowRef, getMostLevel(bands), `${group.id}|${level}|${usedKey}`)
    const folds = getFolds(bands, fit.level)
    const spotId = spot?.id && isUnder(spot.id, group.id) && spot.id !== group.id ? spot.id : null
    const hoverId = hover?.from === 'sheet' && hover.id !== group.id && isUnder(hover.id, group.id) ? hover.id : null
    const tipId = useTipId(hoverId)
    const tipEntry = tipId ? ENTRIES.find(entry => entry.id === tipId) : undefined
    const [marker, setMarker] = useState<Box | null>(null)
    const [tipBox, setTipBox] = useState<Box | null>(null)

    useBrowserLayoutEffect(() => {
        const row = rowRef.current
        const findButton = (id: string | null) => id && row ? row.querySelector<HTMLElement>(`[data-entry="${id}"]`) : null
        // an entry in a folded band is marked on the band's button
        const find = (id: string | null) => findButton(id) ?? (id && row ? row.querySelector<HTMLElement>(`[data-holds~="${id}"]`) : null)
        const measure = (element: HTMLElement | null, origin: DOMRect): Box | null => {
            if (!element) return null
            const rect = element.getBoundingClientRect()
            return { left: rect.left - origin.left, top: rect.top - origin.top, width: rect.width, height: rect.height }
        }
        if (!row) return
        setMarker(measure(find(spotId), row.getBoundingClientRect()))
        // a folded band opens with its own buttons, so it needs no tip
        setTipBox(host ? measure(findButton(tipId), host.getBoundingClientRect()) : null)
    }, [spotId, tipId, fit.level, fit.width, group.id, host, level])

    return (
        <>
            <div className="h-[112px] px-2 pb-1.5 pt-1">
                <div ref={rowRef} className={cn('relative flex h-full overflow-hidden', folds.includes('folded') ? 'gap-1' : 'gap-1.5')}>
                    <GlideBox box={marker} className="rounded-md bg-white shadow-[0_1px_3px_rgb(15_23_42/0.14)] ring-1 ring-slate-900/5" />
                    {bands.map((band, index) => <RibbonBand key={band.id} band={band} fold={folds[index]} side={side} />)}
                </div>
            </div>
            {host && tipEntry && tipBox && createPortal(<Tip entry={tipEntry} box={tipBox} side={side} />, host)}
        </>
    )
}

type TabProps = {
    group: SheetEntry
    isActive: boolean
    onShow: () => void
}

// The tab of one group, in its color, with how many of its kinds the code uses. Pointing at it
// washes every part of the group in the code.
const Tab: React.FC<TabProps> = ({ group, isActive, onShow }) => {
    const { counts, setHover } = useCodeLink()
    const { level } = useLevel()
    const tone = getTone(group.id)
    const leaves = flattenEntries(group.items).filter(entry => entry.items.length === 0)
    const used = leaves.filter(entry => counts[entry.id]).length
    return (
        <button
            type="button"
            role="tab"
            aria-selected={isActive}
            data-entry={group.id}
            onMouseEnter={() => setHover({ from: 'sheet', id: group.id })}
            onMouseLeave={() => setHover(null)}
            onClick={onShow}
            className={cn(
                'relative flex h-full flex-none items-center gap-1 rounded-t-md px-1.5 text-[13px] outline-none sm:gap-1.5 sm:px-2.5 sm:text-sm transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-slate-400',
                isActive ? cn('font-semibold', tone.ink) : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
            )}
        >
            <span aria-hidden="true" className={cn('h-2 w-2 flex-none rounded-full', tone.dot)} />
            {getWords(group, level).label}
            <span title={`${used} of ${leaves.length} kinds in your code`} className={cn('hidden rounded-full px-1.5 text-[10px] font-semibold leading-4 sm:inline', isActive ? tone.count : 'bg-slate-100 text-slate-500')}>
                {used}/{leaves.length}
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
                            setGroup(entry.id as Group)
                            onOpenChange(true)
                        }}
                    />
                ))}
                <p className="ml-3 hidden min-w-0 truncate text-xs text-slate-500 xl:block">
                    {getWords(group, level).about} Point at a kind to find it in your code.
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
