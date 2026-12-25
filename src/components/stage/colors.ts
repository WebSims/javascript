import { getStepColorByDepth } from '@/components/simulator/player/steps'
import { FlightKind, ValueType } from '@/core/stepViews'
import { placeOfMark } from '@/core/stepViews/scrolls'

// Same depth colors as the step slider, so a layer and its part of the timeline match.
export const getLayerColor = (scopeIndex: number, maxScopeIndex: number) =>
    getStepColorByDepth(scopeIndex, Math.max(maxScopeIndex, 1), scopeIndex > 0)

// A call that is over is gray: its card, its far look and its line. Only the calls that still
// run, wait or rest have the color of their depth.
export const OVER_COLOR: ReturnType<typeof getLayerColor> = { ...getLayerColor(1, 1), backgroundColor: '#94a3b8', textColor: '#0f172a' }

// The outline of a value's token.
//   pill: round ends             box: square corners        hexagon: pointed ends
//   tab: a cap with ƒ in front   dashed: an empty outline   link: a badge that points to an object
//   seal: the wax seal of a function of the program, which points to its scroll
export type TokenShape = 'pill' | 'box' | 'hexagon' | 'tab' | 'dashed' | 'link' | 'seal'

export type TypeLook = {
    shape: TokenShape
    // Tailwind classes: what fills the token, its edge (as a border, and as a fill for shapes drawn in layers), its text
    fill: string
    border: string
    edge: string
    ink: string
    // what a beginner would call this type, and a value to show beside the word
    word: string
    sample: string
}

// Every type of value has one look, everywhere on the stage. Shape and color say the same thing
// twice, so types can be told apart without relying on color alone.
export const TYPE_LOOKS: Record<ValueType, TypeLook> = {
    number: { shape: 'pill', fill: 'bg-sky-100', border: 'border-sky-400', edge: 'bg-sky-400', ink: 'text-sky-950', word: 'number', sample: '42' },
    string: { shape: 'box', fill: 'bg-rose-100', border: 'border-rose-400', edge: 'bg-rose-400', ink: 'text-rose-950', word: 'text', sample: '"hi"' },
    boolean: { shape: 'hexagon', fill: 'bg-violet-100', border: 'border-transparent', edge: 'bg-violet-400', ink: 'text-violet-950', word: 'true or false', sample: 'true' },
    undefined: { shape: 'dashed', fill: 'bg-white', border: 'border-slate-400', edge: 'bg-slate-400', ink: 'text-slate-500', word: 'no value yet', sample: 'undefined' },
    null: { shape: 'box', fill: 'bg-slate-200', border: 'border-slate-400', edge: 'bg-slate-400', ink: 'text-slate-600', word: 'nothing, on purpose', sample: 'null' },
    symbol: { shape: 'box', fill: 'bg-amber-100', border: 'border-amber-500', edge: 'bg-amber-500', ink: 'text-amber-950', word: 'one of a kind', sample: 'Symbol()' },
    function: { shape: 'tab', fill: 'bg-teal-50', border: 'border-teal-500', edge: 'bg-teal-500', ink: 'text-teal-900', word: 'function', sample: 'function' },
    object: { shape: 'link', fill: 'bg-white', border: 'border-slate-400', edge: 'bg-slate-400', ink: 'text-slate-800', word: 'link to an object', sample: 'object' },
    array: { shape: 'link', fill: 'bg-white', border: 'border-slate-400', edge: 'bg-slate-400', ink: 'text-slate-800', word: 'link to an array', sample: 'array' },
    promise: { shape: 'link', fill: 'bg-white', border: 'border-slate-400', edge: 'bg-slate-400', ink: 'text-slate-800', word: 'link to a promise', sample: 'promise' },
}

// The order in which the key lists the types.
export const TYPE_ORDER: ValueType[] = ['number', 'string', 'boolean', 'undefined', 'null', 'symbol', 'function', 'object', 'array', 'promise']

const BADGE_SHAPES = ['circle', 'triangle', 'square', 'star', 'diamond', 'hexagon', 'heart'] as const
export type BadgeShape = typeof BADGE_SHAPES[number]

const BADGE_COLORS = ['#ea580c', '#2563eb', '#c026d3', '#65a30d', '#0891b2']

// Every object and array gets a badge of its own: a shape in a color. The badge is on the object
// and on every value that points to it, so the viewer can see when two names share one object.
// Five colors and seven shapes give 35 different badges before one repeats.
export const getObjectBadge = (ref: number): { color: string, shape: BadgeShape } => ({
    color: BADGE_COLORS[ref % BADGE_COLORS.length],
    shape: BADGE_SHAPES[ref % BADGE_SHAPES.length],
})

const WAX_COLORS = ['#9f1239', '#1e40af', '#0f766e', '#7e22ce', '#9a3412']

// The color of the wax a function's symbol is pressed in. The symbol says which function it is;
// the color helps to find the same one again.
export const getSealColor = (mark: string) => WAX_COLORS[placeOfMark(mark) % WAX_COLORS.length]

const KEPT_COLORS = ['#0891b2', '#c026d3', '#ea580c', '#2563eb', '#65a30d']

// Memory that lives on after its call or block has ended gets a color of its own, by its number
// (MemoryCell.kept). The variables kept there and every function that can still use them carry a
// backpack in that color, so the viewer can see which function remembers what.
export const getKeptColor = (kept: number) => KEPT_COLORS[kept % KEPT_COLORS.length]

// The path a value took: amber for what this step moves, green for an answer on its way back.
export const TRAIL_COLORS: Record<FlightKind, string> = {
    read: '#d97706',
    write: '#d97706',
    argument: '#d97706',
    answer: '#059669',
}
