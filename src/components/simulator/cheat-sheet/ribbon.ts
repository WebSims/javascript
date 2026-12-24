import type { Level } from '@/lib/level'
import { SheetEntry } from './sheet'

// The cheat sheet as a ribbon: one tab per group (Statements, Expressions, Data), and in each
// tab its bands side by side, like the groups of buttons on an Office ribbon.

// The colors of one band: its drawings, its name, the wash behind it and its counts.
export type Hue = {
    ink: string
    label: string
    wash: string
    count: string
}

export type Band = {
    id: string
    // the entry the band stands for, when it is one; the bands of Data are only a way to sort
    entry?: SheetEntry
    title: string
    // the title in the words of JavaScript
    advancedTitle: string
    // the entries on the band: buttons, and entries with buttons of their own below them
    items: SheetEntry[]
    hue: Hue
}

// How a band is drawn: big buttons, small buttons in rows of three, or one button that opens
// the band where there is no room.
export type Fold = 'large' | 'small' | 'folded'

// One color per band, so the ribbon reads as many small colorful groups. Classes are written
// out whole, so Tailwind finds them.
const HUES: Record<string, Hue> = {
    'st-exp': { ink: 'text-indigo-600', label: 'text-indigo-700', wash: 'bg-indigo-50', count: 'bg-indigo-100 text-indigo-700' },
    'st-dec': { ink: 'text-amber-600', label: 'text-amber-700', wash: 'bg-amber-50', count: 'bg-amber-100 text-amber-700' },
    'st-cond': { ink: 'text-violet-600', label: 'text-violet-700', wash: 'bg-violet-50', count: 'bg-violet-100 text-violet-700' },
    'st-loop': { ink: 'text-emerald-600', label: 'text-emerald-700', wash: 'bg-emerald-50', count: 'bg-emerald-100 text-emerald-700' },
    'st-flow': { ink: 'text-rose-600', label: 'text-rose-700', wash: 'bg-rose-50', count: 'bg-rose-100 text-rose-700' },
    'st-error': { ink: 'text-orange-600', label: 'text-orange-700', wash: 'bg-orange-50', count: 'bg-orange-100 text-orange-700' },
    'exp-read': { ink: 'text-sky-600', label: 'text-sky-700', wash: 'bg-sky-50', count: 'bg-sky-100 text-sky-700' },
    'exp-write': { ink: 'text-pink-600', label: 'text-pink-700', wash: 'bg-pink-50', count: 'bg-pink-100 text-pink-700' },
    'exp-func': { ink: 'text-teal-600', label: 'text-teal-700', wash: 'bg-teal-50', count: 'bg-teal-100 text-teal-700' },
    'exp-op': { ink: 'text-fuchsia-600', label: 'text-fuchsia-700', wash: 'bg-fuchsia-50', count: 'bg-fuchsia-100 text-fuchsia-700' },
    'data-simple': { ink: 'text-lime-600', label: 'text-lime-700', wash: 'bg-lime-50', count: 'bg-lime-100 text-lime-700' },
    'data-new': { ink: 'text-blue-600', label: 'text-blue-700', wash: 'bg-blue-50', count: 'bg-blue-100 text-blue-700' },
}

const PLAIN_HUE: Hue = { ink: 'text-slate-600', label: 'text-slate-700', wash: 'bg-slate-50', count: 'bg-slate-100 text-slate-700' }

// Data has no entries in between, so its bands are set here.
const SORTED_BANDS: Record<string, { id: string, title: string, advancedTitle: string, ids: string[] }[]> = {
    data: [
        { id: 'data-simple', title: 'Simple values', advancedTitle: 'Primitives', ids: ['data-number', 'data-boolean', 'data-string', 'data-null', 'data-undefined'] },
        { id: 'data-new', title: 'Make new', advancedTitle: 'Objects', ids: ['data-object', 'data-array', 'data-function', 'data-arrow'] },
    ],
}

// The bands of one tab, in the order of the sheet.
export const getBands = (group: SheetEntry): Band[] => {
    const sorted = SORTED_BANDS[group.id]
    if (sorted) {
        return sorted.map(band => ({
            id: band.id,
            title: band.title,
            advancedTitle: band.advancedTitle,
            items: band.ids.flatMap(id => group.items.filter(entry => entry.id === id)),
            hue: HUES[band.id] ?? PLAIN_HUE,
        }))
    }
    return group.items.map(entry => ({
        id: entry.id,
        entry,
        title: entry.label,
        advancedTitle: entry.advanced.label,
        items: entry.items.length > 0 ? entry.items : [entry],
        hue: HUES[entry.id] ?? PLAIN_HUE,
    }))
}

// The buttons of a band, also those under an entry in between, like the loops under For.
export const getButtons = (band: Band): SheetEntry[] =>
    band.items.flatMap(entry => entry.items.length > 0 ? entry.items : [entry])

// How each band is drawn at a level of squeeze. 0 is roomy: big buttons everywhere. Each level
// takes a little room back, from the right, the way Office does it: first one more band gets
// small buttons, and once all have them, one more band folds into a single button.
export const getFolds = (bands: Band[], level: number): Fold[] => {
    const smalls = Math.min(level, bands.length)
    const folded = Math.max(0, level - bands.length)
    return bands.map((_, index) => {
        if (index >= bands.length - folded) return 'folded'
        if (index >= bands.length - smalls) return 'small'
        return 'large'
    })
}

// The most squeezed level: every band folded.
export const getMostLevel = (bands: Band[]) => 2 * bands.length

// The name of a band at a level.
export const getBandTitle = (band: Band, level: Level) => level === 'advanced' ? band.advancedTitle : band.title
