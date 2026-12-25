import { ScrollItem } from '@/core/stepViews'
import { Rect, Size, Wire, clamp, countLines, roundTo } from '@/components/stage/geometry'

// The papers of the stage: a script as it was written, and the card that runs a copy of it. How
// they look, and how big a scroll is and where it stands. No rendering here (see Paper.tsx and ScrollShelf.tsx).

// Each kind of script has a paper of its own: the main program the grandest, a module of the
// program a cooler one, and every function a plain one.
export type PaperKind = 'main' | 'module' | 'function'

type PaperLook = {
    // the sheet, from its edges to its middle
    edge: string
    sheet: string
    // the line drawn around the sheet, inside its edge. Plain paper has none.
    trim: string | null
    // the rolls at the top and the bottom, and the knobs at their ends
    roll: string
    knob: string
    ink: string
    // quiet words: the line numbers, and what is not there yet
    faint: string
}

const cylinder = (dark: string, light: string, middle: string) =>
    `linear-gradient(180deg, ${dark}, ${light} 32%, ${middle} 62%, ${dark})`

export const PAPERS: Record<PaperKind, PaperLook> = {
    main: {
        edge: '#e3bf7a', sheet: '#fbedc8', trim: '#b8862b',
        roll: cylinder('#a8742a', '#fbe6ae', '#d9a94f'), knob: cylinder('#5c1a1b', '#c2504a', '#8c2a2a'), ink: '#4a2c0a', faint: '#8a6016',
    },
    module: {
        edge: '#b4c6cd', sheet: '#e8f0f1', trim: '#7f9aa5',
        roll: cylinder('#7d959f', '#f1f6f7', '#b9cad0'), knob: cylinder('#33454e', '#8ea5af', '#566c77'), ink: '#22343d', faint: '#5f7a85',
    },
    function: {
        edge: '#e2d5b8', sheet: '#f8f2e2', trim: null,
        roll: cylinder('#b9a57c', '#fdf8ea', '#dccba4'), knob: cylinder('#5b4128', '#a98660', '#7a5a3a'), ink: '#43301c', faint: '#7d6943',
    },
}

// How far the rolls stand out over the sheet: at its sides, with their knobs, and above and under it.
export const ROLL = { height: 16, side: 9, knob: 7 }

// The paper of a script that runs: the main program, or a call of a function.
export const getCardPaper = (depth: number): PaperKind => depth === 0 ? 'main' : 'function'

// The fibers of the paper, over a sheet that is darker at its edges.
export const getSheetFill = (kind: PaperKind) => {
    const { edge, sheet } = PAPERS[kind]
    return `repeating-linear-gradient(2deg, rgba(120, 80, 20, 0.035) 0 1px, transparent 1px 5px), linear-gradient(90deg, ${edge}, ${sheet} 9%, ${sheet} 91%, ${edge})`
}

// The paper of a card is this much bigger than the card, on every side. On a call its rolls lie
// on the card's own edges, so the line of the caller still shows over it.
const MAIN_PAPER = { side: 12, end: 14 }
const NARROW_MAIN_PAPER = { side: 2, end: 14 }
const CALL_PAPER = { side: 0, end: ROLL.height / 2 }
export const getPaperReach = (kind: PaperKind, isNarrow: boolean) =>
    kind !== 'main' ? CALL_PAPER : isNarrow ? NARROW_MAIN_PAPER : MAIN_PAPER

export const SCROLL = {
    // between the scrolls and the main program, whose paper reaches into it
    gap: 66,
    between: 20,
    title: 34,
    padX: 16,
    padY: 12,
    minWidth: 184,
    maxWidth: 330,
    minFont: 9,
    maxFont: 13,
    lineRatio: 1.6,
    // Longer code shows its first lines, and says how many more there are.
    maxLines: 10,
    // The camera keeps this much free around the scrolls, for their rolls and for the ring of the one in use.
    pad: 14,
    // the paper that counts the functions that are not drawn
    more: 44,
}

const CHAR_RATIO = 0.6

// A line of a function's code: where it is in the code, without the room every line of the
// function has in front.
type ScrollLine = [number, number]

// The code of a scroll line by line, moved to the left as far as all of it can go.
export const getScrollLines = (code: string, range: [number, number]): ScrollLine[] => {
    let at = range[0]
    const lines = code.slice(...range).split('\n').map((text): ScrollLine => {
        const start = at
        at += text.length + 1
        return [start, start + text.length]
    })
    const indentOf = ([start, end]: ScrollLine) => /^\s*/.exec(code.slice(start, end))?.[0].length ?? 0
    const written = lines.slice(1).filter(line => code.slice(...line).trim() !== '')
    const indent = written.length > 0 ? Math.min(...written.map(indentOf)) : 0
    return lines.map(([start, end], index) => index === 0 ? [start, end] : [Math.min(start + indent, end), end])
}

// The lines of a scroll that are drawn, and how many are left out.
export const cutScrollLines = (lines: ScrollLine[]) => lines.length <= SCROLL.maxLines
    ? { lines, more: 0 }
    : { lines: lines.slice(0, SCROLL.maxLines - 1), more: lines.length - SCROLL.maxLines + 1 }

const getLongest = (code: string, scroll: ScrollItem) =>
    Math.max(1, ...cutScrollLines(getScrollLines(code, scroll.range)).lines.map(([start, end]) => end - start))

// The code of a scroll is as big as its longest line allows.
export const getScrollFont = (code: string, scroll: ScrollItem, width: number) =>
    clamp((width - 2 * SCROLL.padX) / (getLongest(code, scroll) * CHAR_RATIO), SCROLL.minFont, SCROLL.maxFont)

// All scrolls of a run are as wide as the widest one needs.
export const getScrollWidth = (code: string, scrolls: ScrollItem[]) => clamp(
    Math.ceil(Math.max(0, ...scrolls.filter(scroll => !scroll.more).map(scroll => Math.max(getLongest(code, scroll) * SCROLL.maxFont * CHAR_RATIO, 60 + scroll.name.length * 9)))) + 2 * SCROLL.padX,
    SCROLL.minWidth,
    SCROLL.maxWidth,
)

const getScrollHeight = (code: string, scroll: ScrollItem, width: number) => scroll.more
    ? SCROLL.more
    : ROLL.height + SCROLL.title + Math.min(countLines(code, scroll.range), SCROLL.maxLines) * getScrollFont(code, scroll, width) * SCROLL.lineRatio + SCROLL.padY + ROLL.height

// The scrolls stand in one column. Where each one is, from the column's corner. On a narrow screen the column stands over the main program and grows upward, so that
// a new scroll never moves the others: its corner is the lower one there.
export const layoutScrolls = (code: string, scrolls: ScrollItem[], width: number, isNarrow: boolean): Rect[] => {
    let y = 0
    return scrolls.map(scroll => {
        const height = getScrollHeight(code, scroll, width)
        if (isNarrow) y -= height
        const rect = { x: 0, y, width, height }
        y += isNarrow ? -SCROLL.between : height + SCROLL.between
        return rect
    })
}

// The room the scrolls take, when these are the ones there are.
export const getScrollsSize = (code: string, scrolls: ScrollItem[], width: number, isNarrow: boolean): Size => {
    const rects = layoutScrolls(code, scrolls, width, isNarrow)
    if (rects.length === 0) return { width: 0, height: 0 }
    const last = rects[rects.length - 1]
    return { width, height: isNarrow ? -last.y : last.y + last.height }
}

// A line from the seal of a function to the scroll of that function. The scrolls stand at the
// left of the main program: the line leaves at the left and comes in at the scroll's right side,
// by its title. On a narrow screen they stand over it, and the line goes up.
export const routeSeal = (link: Rect, scroll: Rect): Wire => {
    if (scroll.x + scroll.width <= link.x) {
        const from = { x: link.x, y: link.y + link.height / 2 }
        const end = { x: scroll.x + scroll.width, y: scroll.y + Math.min((ROLL.height + SCROLL.title) / 2, scroll.height / 2) }
        const bend = Math.max(30, (from.x - end.x) / 2)
        return { end, path: `M ${roundTo(from.x)} ${roundTo(from.y)} C ${roundTo(from.x - bend)} ${roundTo(from.y)} ${roundTo(end.x + bend)} ${roundTo(end.y)} ${roundTo(end.x)} ${roundTo(end.y)}` }
    }
    const from = { x: link.x + link.width / 2, y: link.y }
    const end = { x: clamp(from.x, scroll.x + 12, scroll.x + scroll.width - 12), y: scroll.y + scroll.height }
    const middle = (from.y + end.y) / 2
    return { end, path: `M ${roundTo(from.x)} ${roundTo(from.y)} C ${roundTo(from.x)} ${roundTo(middle)} ${roundTo(end.x)} ${roundTo(middle)} ${roundTo(end.x)} ${roundTo(end.y)}` }
}
