import React, { RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { useCodeLink } from '@/hooks/useCodeLink'
import { useLevel } from '@/hooks/useLevel'
import CodeText from '@/components/code/CodeText'
import GlideBox, { Box } from '@/components/motion/GlideBox'
import { isUnder } from '@/components/code-view/marks'
import { getTone } from '@/components/code-view/tones'
import RibbonBand, { BandTile } from './components/RibbonBand'
import { SHEET, TILES, WAYS, SheetEntry, SheetGroup, Way, getKinds, splitBands } from './sheet'

// Layout effects only run in a browser; tests draw on the server.
const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

const TIP_WIDTH = 288

// The most of the page's height the sheet takes.
const MOST_OF_PAGE = 0.5

// The first of the ways to draw the map that fits without scrolling. Each time one is too wide or
// too tall, the next is tried, before the page is painted. A new size or set of used entries
// starts over from the best one.
const useFit = (ref: RefObject<HTMLDivElement | null>, ways: Way[], key: string) => {
    const [fit, setFit] = useState({ step: 0, key, width: 0, height: 0 })
    if (fit.key !== key) setFit({ ...fit, step: 0, key })

    useBrowserLayoutEffect(() => {
        const body = ref.current
        if (!body || fit.key !== key || fit.step >= ways.length - 1) return
        const isTooWide = body.scrollWidth > body.clientWidth + 1
        const isTooTall = body.offsetHeight > window.innerHeight * MOST_OF_PAGE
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
                    {count > 0 ? `${count} in your code.` : 'Not in your code yet.'}
                </p>
            )}
        </div>
    )
}

// The button of an entry or a band, or the tile of the band that holds it. A kind can stand in two
// places, as data and as the code that makes it: the one under the mouse wins, then its own.
const findPlace = (body: HTMLElement, id: string): HTMLElement | null => {
    const inSight = [...body.querySelectorAll<HTMLElement>('[data-part], button[data-band]')]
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

// The name of a group. Pointing at it washes every part of the group in the code.
const GroupName: React.FC<{ group: SheetGroup, className: string, children: React.ReactNode }> = ({ group, className, children }) => {
    const { setHover, endHover } = useCodeLink()
    return (
        <h3
            onMouseEnter={() => setHover({ from: 'sheet', id: group.id })}
            onMouseLeave={() => endHover('sheet')}
            className={cn('flex flex-none items-center font-semibold text-slate-900', className)}
        >
            {children}
        </h3>
    )
}

type GroupAreaProps = {
    group: SheetGroup
    way: Way
}

// One group of the map, as on the printed sheet: its name, and its bands in columns with a line
// between them. The groups share the width by their columns.
const GroupArea: React.FC<GroupAreaProps> = ({ group, way }) => {
    const { level } = useLevel()
    const count = way.columns[group.id]
    return (
        <div data-sheet-group={group.id} style={{ flexGrow: count }} className="flex flex-none flex-col">
            <GroupName group={group} className={cn('border-b border-slate-300 px-2 text-[13px]', way.isSnug ? 'h-6' : 'h-7')}>{group.title[level]}</GroupName>
            <div style={{ gridTemplateColumns: `repeat(${count}, auto)` }} className="grid flex-1 divide-x divide-slate-300">
                {splitBands(group.bands, count).map(bands => (
                    <div key={bands[0].id} className={cn('grid content-start divide-y divide-slate-300', way.look === 'names' ? 'grid-cols-[auto_1fr]' : 'grid-cols-[1fr]')}>
                        {bands.map(band => <RibbonBand key={band.id} band={band} way={way} />)}
                    </div>
                ))}
            </div>
        </div>
    )
}

// One group on a page too small for the map: its name along the side, and its bands as tiles.
const GroupTiles: React.FC<GroupAreaProps> = ({ group, way }) => {
    const { level } = useLevel()
    return (
        <div data-sheet-group={group.id} className="flex">
            <GroupName group={group} className="w-6 justify-center border-r border-slate-300 text-[11px]">
                <span className="rotate-180 [writing-mode:vertical-rl]">{group.title[level]}</span>
            </GroupName>
            {/* The lines are the ground between the tiles. */}
            <div style={{ gridTemplateColumns: `repeat(${way.columns[group.id]}, minmax(0, 1fr))` }} className="grid min-w-0 flex-1 gap-px bg-slate-300">
                {group.bands.map(band => <BandTile key={band.id} band={band} />)}
            </div>
        </div>
    )
}

type BodyProps = {
    way: Way
    // changes when the map is laid out anew
    fitKey: string
    bodyRef: RefObject<HTMLDivElement | null>
    // the whole sheet: the tip can stand outside the map, so it is drawn there
    host: HTMLElement | null
}

// The whole map, with a marker that glides to the entry of the spot.
const SheetBody: React.FC<BodyProps> = ({ way, fitKey, bodyRef, host }) => {
    const { spot, hover } = useCodeLink()
    const spotId = spot?.id ?? null
    // the last spot, so the marker keeps its color while it fades
    const [lastSpotId, setLastSpotId] = useState(spotId)
    if (spotId && spotId !== lastSpotId) setLastSpotId(spotId)
    const tipId = useTipId(hover?.from === 'sheet' ? hover.id : null)
    const [marker, setMarker] = useState<Box | null>(null)
    const [tip, setTip] = useState<Omit<TipProps, 'hostWidth'> | null>(null)

    useBrowserLayoutEffect(() => {
        const body = bodyRef.current
        if (!body) return
        const place = spotId ? findPlace(body, spotId) : null
        setMarker(place && measure(place, body))
        // the same kind can be under the mouse in its other place, so a new hover measures again
    }, [spotId, hover, fitKey, bodyRef])

    useBrowserLayoutEffect(() => {
        // the mouse just left: the tip stays where it is for its last moment
        if (tipId && hover?.from !== 'sheet') return
        const button = tipId && bodyRef.current ? findPlace(bodyRef.current, tipId) : null
        const entryId = button?.dataset.entry
        const band = button?.closest<HTMLElement>('section[data-band]')
        const sheetBand = entryId ? SHEET.flatMap(item => item.bands).find(item => isUnder(entryId, item.id)) : undefined
        const entry = sheetBand?.entries.find(item => item.id === entryId)
        // a tile opens with its names and shapes, so it needs no tip
        if (!host || !button || !band || !sheetBand || !entry) return setTip(null)
        const box = measure(button, host)
        setTip({ entry, isNote: sheetBand.isNote, middle: box.left + box.width / 2, bottom: host.offsetHeight - measure(band, host).top + 4 })
    }, [tipId, hover, fitKey, bodyRef, host])

    const isTiled = way.look === 'tiles'
    const Group = isTiled ? GroupTiles : GroupArea
    return (
        <>
            <div ref={bodyRef} className={cn('relative flex overflow-hidden', isTiled ? 'flex-col divide-y divide-slate-400' : 'divide-x divide-slate-400')}>
                {SHEET.map(group => <Group key={group.id} group={group} way={way} />)}
                {/* a soft tint that lies over the words like a text marker, without an edge */}
                <GlideBox box={marker} className={cn('z-10 rounded mix-blend-multiply transition-colors duration-200', getTone(lastSpotId).marker)} />
            </div>
            {host && tip && createPortal(<Tip {...tip} hostWidth={host.clientWidth} />, host)}
        </>
    )
}

type CheatSheetProps = {
    isOpen: boolean
    onOpenChange: (isOpen: boolean) => void
    // on a computer it may take up to half of the page
    isRoomy?: boolean
}

const TILES_ONLY = [TILES]

// The cheat sheet at the bottom of code mode: the whole map of the language at once, as on the
// printed sheet, without scrolling. Shut, only a bar with its name stays.
const CheatSheet: React.FC<CheatSheetProps> = ({ isOpen, onOpenChange, isRoomy = false }) => {
    const { counts } = useCodeLink()
    const { level } = useLevel()
    const [host, setHost] = useState<HTMLDivElement | null>(null)
    const bodyRef = useRef<HTMLDivElement>(null)

    const ways = isRoomy ? WAYS : TILES_ONLY
    const countKey = SHEET.flatMap(getKinds).map(entry => counts[entry.partId] ?? 0).join(' ')
    const fit = useFit(bodyRef, ways, `${level}|${countKey}`)
    const way = ways[Math.min(fit.step, ways.length - 1)]
    // the open map has a corner free for the button, the tiles have not
    const hasBar = !isOpen || way.look === 'tiles'

    return (
        <div ref={setHost} className="relative z-20 flex-none border-t border-slate-400 bg-white">
            <button
                type="button"
                onClick={() => onOpenChange(!isOpen)}
                aria-label={isOpen ? 'Shut the cheat sheet' : 'Open the cheat sheet'}
                aria-expanded={isOpen}
                className={cn(
                    'flex items-center text-slate-600 outline-none hover:bg-slate-50 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400',
                    hasBar ? 'h-9 w-full justify-between px-3 text-sm font-medium' : 'absolute right-1.5 top-0.5 z-10 h-6 w-7 justify-center rounded-md',
                    hasBar && isOpen && 'border-b border-slate-300',
                )}
            >
                {hasBar && 'Cheat sheet'}
                {isOpen ? <ChevronDownIcon className="h-4 w-4" /> : <ChevronUpIcon className="h-4 w-4" />}
            </button>
            <div inert={!isOpen} className={cn('grid transition-[grid-template-rows] duration-300 ease-out', isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                <div className="min-h-0 overflow-hidden">
                    <SheetBody way={way} fitKey={`${level}|${countKey}|${fit.step}|${fit.width}|${fit.height}`} bodyRef={bodyRef} host={host} />
                </div>
            </div>
        </div>
    )
}

export default CheatSheet
