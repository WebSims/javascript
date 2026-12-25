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
import { SHEET, Fold, SheetEntry, SheetGroup, getFolds, getKinds, getMostSqueeze } from './sheet'

// Layout effects only run in a browser; tests draw on the server.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

const TIP_WIDTH = 288

// The most of the page's height the ribbon takes, and the height of its row of tabs.
const MOST_OF_PAGE = 0.5
const TABS_HEIGHT = 36

// How the ribbon is laid out. Where there is room, the whole map stands at once, a row for each
// group, or else one group behind each tab, on as many lines as its bands need. Without room,
// one line of bands that is squeezed until it fits.
type Layout = 'map' | 'tabs' | 'line'
const ROOMY: Layout[] = ['map', 'tabs']

// The first way to draw the ribbon that fits without scrolling. Each time one is too wide or too
// tall, the next step is tried, before the page is painted. A new size, group or set of used
// entries starts over from the roomiest step.
const useFit = (ref: RefObject<HTMLDivElement | null>, roomySteps: number, mostStep: number, key: string) => {
    const [fit, setFit] = useState({ step: 0, key, width: 0, height: 0 })
    if (fit.key !== key) setFit({ ...fit, step: 0, key })

    useBrowserLayoutEffect(() => {
        const body = ref.current
        if (!body || fit.key !== key || fit.step >= mostStep) return
        const isTooWide = [...body.querySelectorAll('[data-bands]')].some(row => row.scrollWidth > row.clientWidth + 1)
        const isTooTall = fit.step < roomySteps
            && body.offsetHeight + (ROOMY[fit.step] === 'map' ? 0 : TABS_HEIGHT) > window.innerHeight * MOST_OF_PAGE
        if (isTooWide || isTooTall) setFit(current => ({ ...current, step: current.step + 1 }))
    })

    useEffect(() => {
        const body = ref.current
        if (!body || typeof ResizeObserver === 'undefined') return
        const update = () => {
            const width = Math.round(body.clientWidth)
            const height = window.innerHeight
            setFit(current => current.width === width && current.height === height ? current : { ...current, step: 0, width, height })
        }
        const observer = new ResizeObserver(update)
        observer.observe(body)
        window.addEventListener('resize', update)
        return () => {
            observer.disconnect()
            window.removeEventListener('resize', update)
        }
    }, [ref])

    return fit.key === key ? fit : { ...fit, step: 0 }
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
    // the middle of the entry, and the space from the top of its band to the foot of the ribbon
    middle: number
    bottom: number
    hostWidth: number
}

// What a kind does in one sentence, with real code of it, over the band the mouse is in, so the
// other kinds of the band stay in sight.
const Tip: React.FC<TipProps> = ({ entry, isNote, middle, bottom, hostWidth }) => {
    const { counts } = useCodeLink()
    const { level } = useLevel()
    const count = counts[entry.partId] ?? 0
    const left = Math.max(4, Math.min(middle - TIP_WIDTH / 2, hostWidth - TIP_WIDTH - 4))
    return (
        <div
            role="tooltip"
            style={{ left, bottom, width: TIP_WIDTH }}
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

// The button of an entry or a band, or the folded band that holds it. A kind can stand in two
// places, as data and as the code that makes it: the one under the mouse wins, then its own.
const findPlace = (body: HTMLElement, id: string): HTMLElement | null => {
    const inSight = [...body.querySelectorAll<HTMLElement>('[data-sheet-group]:not([inert]) :is([data-part], button[data-band])')]
    const buttons = inSight.filter(element => element.dataset.part === id)
    const button = buttons.find(element => element.matches(':hover, :focus')) ?? buttons.find(element => element.dataset.entry === id) ?? buttons[0]
    if (button) return button
    const band = SHEET.flatMap(group => group.bands).filter(item => isUnder(id, item.id) || item.entries.some(entry => entry.partId === id))
    return inSight.find(element => band.some(item => element.dataset.band === item.id)) ?? null
}

const measure = (element: HTMLElement, frame: HTMLElement): Box => {
    const rect = element.getBoundingClientRect()
    const origin = frame.getBoundingClientRect()
    return { left: rect.left - origin.left, top: rect.top - origin.top, width: rect.width, height: rect.height }
}

type GroupRowProps = {
    group: SheetGroup
    layout: Layout
    folds: Fold[]
    // behind another tab: it only keeps the ribbon as tall as its tallest group
    isHidden: boolean
}

// The bands of one group, side by side.
const GroupRow: React.FC<GroupRowProps> = ({ group, layout, folds, isHidden }) => {
    const isTiled = layout === 'line' && folds.every(fold => fold === 'folded')
    return (
        <div
            data-sheet-group={group.id}
            inert={isHidden}
            className={cn('flex min-w-0 gap-1', layout === 'tabs' && '[grid-area:1/1]', layout === 'line' && (isTiled ? 'h-[102px]' : 'h-[120px]'), isHidden && 'invisible')}
        >
            {layout === 'map' && <GroupName group={group} />}
            <div
                data-bands
                style={isTiled ? { gridTemplateColumns: `repeat(${Math.ceil(group.bands.length / 2)}, minmax(0, 1fr))` } : undefined}
                className={cn(
                    'min-w-0 flex-1 gap-1',
                    isTiled ? 'grid grid-rows-2' : 'flex',
                    layout === 'line' ? 'overflow-hidden' : 'flex-wrap content-start',
                    // the button that shuts the map stands in its corner
                    layout === 'map' && group === SHEET[0] && 'pr-8',
                )}
            >
                {group.bands.map((band, index) => <RibbonBand key={band.id} band={band} fold={folds[index]} isTile={isTiled} />)}
            </div>
        </div>
    )
}

type BodyProps = {
    group: SheetGroup
    layout: Layout
    // how squeezed a line of bands is
    squeeze: number
    // changes when the ribbon is laid out anew
    fitKey: string
    bodyRef: RefObject<HTMLDivElement | null>
    // the whole ribbon: the tip can stand outside it, so it is drawn there
    host: HTMLElement | null
}

// The groups in sight, with a marker that glides to the entry of the spot.
const RibbonBody: React.FC<BodyProps> = ({ group, layout, squeeze, fitKey, bodyRef, host }) => {
    const { spot, hover } = useCodeLink()
    const spotId = spot?.id ?? null
    const tipId = useTipId(hover?.from === 'sheet' ? hover.id : null)
    const [marker, setMarker] = useState<Box | null>(null)
    const [tip, setTip] = useState<Omit<TipProps, 'hostWidth'> | null>(null)

    useBrowserLayoutEffect(() => {
        const body = bodyRef.current
        if (!body) return
        const place = spotId ? findPlace(body, spotId) : null
        setMarker(place && measure(place, body))
        // the same kind can be under the mouse in its other place, so a new hover measures again
    }, [spotId, hover, group, fitKey, bodyRef])

    useBrowserLayoutEffect(() => {
        // the mouse just left: the tip stays where it is for its last moment
        if (tipId && hover?.from !== 'sheet') return
        const button = tipId && bodyRef.current ? findPlace(bodyRef.current, tipId) : null
        const entryId = button?.dataset.entry
        const band = button?.closest<HTMLElement>('section[data-band]')
        const sheetBand = entryId ? SHEET.flatMap(item => item.bands).find(item => isUnder(entryId, item.id)) : undefined
        const entry = sheetBand?.entries.find(item => item.id === entryId)
        // a folded band opens with its names and shapes, so it needs no tip
        if (!host || !button || !band || !sheetBand || !entry) return setTip(null)
        const box = measure(button, host)
        setTip({ entry, isNote: sheetBand.isNote, middle: box.left + box.width / 2, bottom: host.offsetHeight - measure(band, host).top + 4 })
    }, [tipId, hover, group, fitKey, bodyRef, host])

    const groups = layout === 'line' ? [group] : SHEET
    return (
        <>
            <div ref={bodyRef} className={cn('relative px-2 py-1.5', layout === 'map' && 'flex flex-col gap-1.5', layout === 'tabs' && 'grid')}>
                {groups.map(item => (
                    <GroupRow
                        key={item.id}
                        group={item}
                        layout={layout}
                        folds={getFolds(item.bands.length, squeeze)}
                        isHidden={layout === 'tabs' && item.id !== group.id}
                    />
                ))}
                <GlideBox box={marker} className={cn('z-10 rounded-[4px] ring-2 ring-inset', getTone(spotId).ring)} />
            </div>
            {host && tip && createPortal(<Tip {...tip} hostWidth={host.clientWidth} />, host)}
        </>
    )
}

type TabProps = {
    group: SheetGroup
    isActive: boolean
    onShow: () => void
}

// The tab of one group, in its color. Pointing at it washes every part of the group in the code.
const Tab: React.FC<TabProps> = ({ group, isActive, onShow }) => {
    const { setHover } = useCodeLink()
    const { level } = useLevel()
    const tone = getTone(group.id)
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
            <span aria-hidden="true" className={cn('absolute inset-x-2 bottom-0 h-0.5 rounded-full transition-opacity duration-200', tone.dot, isActive ? 'opacity-100' : 'opacity-0')} />
        </button>
    )
}

// The name of a group on the map, along the side of its bands.
const GroupName: React.FC<{ group: SheetGroup }> = ({ group }) => {
    const { setHover } = useCodeLink()
    const { level } = useLevel()
    return (
        <div
            onMouseEnter={() => setHover({ from: 'sheet', id: group.id })}
            onMouseLeave={() => setHover(null)}
            className={cn('flex w-6 flex-none items-center justify-center rounded-md text-white', getTone(group.id).tag)}
        >
            <span className="rotate-180 text-xs font-bold [writing-mode:vertical-rl]">{group.title[level]}</span>
        </div>
    )
}

type CheatSheetProps = {
    isOpen: boolean
    onOpenChange: (isOpen: boolean) => void
    // on a computer it may take up to half of the page
    isRoomy?: boolean
}

// The cheat sheet as a ribbon at the bottom of code mode: its groups, each a row of bands with
// the kinds of code in them, all in sight without scrolling. Shut, only the tabs stay; a tab
// opens it again.
const CheatSheet: React.FC<CheatSheetProps> = ({ isOpen, onOpenChange, isRoomy = false }) => {
    const { group: groupId, setGroup, counts } = useCodeLink()
    const { level } = useLevel()
    const group = SHEET.find(entry => entry.id === groupId) ?? SHEET[0]
    const [host, setHost] = useState<HTMLDivElement | null>(null)
    const bodyRef = useRef<HTMLDivElement>(null)

    const roomySteps = isRoomy ? ROOMY.length : 0
    const countKey = SHEET.flatMap(getKinds).map(entry => counts[entry.partId] ?? 0).join(' ')
    const fit = useFit(bodyRef, roomySteps, roomySteps + getMostSqueeze(group.bands.length), `${group.id}|${level}|${countKey}`)
    const layout = fit.step < roomySteps ? ROOMY[fit.step] : 'line'
    const isMapOpen = layout === 'map' && isOpen

    const toggle = (
        <Button
            variant="ghost"
            size="icon"
            onClick={() => onOpenChange(!isOpen)}
            aria-label={isOpen ? 'Shut the cheat sheet' : 'Open the cheat sheet'}
            aria-expanded={isOpen}
            className={cn('h-7 w-7 flex-none', isMapOpen ? 'absolute right-2 top-1 z-10' : 'ml-auto')}
        >
            {isOpen ? <ChevronDownIcon /> : <ChevronUpIcon />}
        </Button>
    )

    return (
        <div ref={setHost} className="relative z-20 flex-none border-t border-slate-200 bg-white">
            {isMapOpen ? toggle : (
                <div role="tablist" aria-label="Cheat sheet" style={{ height: TABS_HEIGHT }} className="flex items-center gap-0.5 border-b border-slate-100 px-2 sm:gap-1">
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
                    {toggle}
                </div>
            )}
            <div inert={!isOpen} className={cn('grid transition-[grid-template-rows] duration-300 ease-out', isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                <div className="min-h-0 overflow-hidden">
                    <RibbonBody
                        group={group}
                        layout={layout}
                        squeeze={Math.max(0, fit.step - roomySteps)}
                        fitKey={`${level}|${countKey}|${fit.step}|${fit.width}|${fit.height}`}
                        bodyRef={bodyRef}
                        host={host}
                    />
                </div>
            </div>
        </div>
    )
}

export default CheatSheet
