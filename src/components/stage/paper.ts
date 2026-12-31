import { ScrollItem } from '@/core/stepViews'
import { CARD, Dot, MEMORY, Metrics, Place, Point, Rect, Size, Wire, clamp, countLines, roundTo, toRoundedPath } from '@/components/stage/geometry'

// The papers of the stage. A scroll is a script as it was written: only its code. It never runs
// and never changes; what runs is a copy of it, on a card with its own memory (LayerCard.tsx).
// How the papers look, and how big a scroll is and where it stands. No rendering here (see
// Paper.tsx and ScrollShelf.tsx).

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
}

const cylinder = (dark: string, light: string, middle: string) =>
    `linear-gradient(180deg, ${dark}, ${light} 32%, ${middle} 62%, ${dark})`

export const PAPERS: Record<PaperKind, PaperLook> = {
    main: {
        edge: '#e3bf7a', sheet: '#fbedc8', trim: '#b8862b',
        roll: cylinder('#a8742a', '#fbe6ae', '#d9a94f'), knob: cylinder('#5c1a1b', '#c2504a', '#8c2a2a'), ink: '#4a2c0a',
    },
    module: {
        edge: '#b4c6cd', sheet: '#e8f0f1', trim: '#7f9aa5',
        roll: cylinder('#7d959f', '#f1f6f7', '#b9cad0'), knob: cylinder('#33454e', '#8ea5af', '#566c77'), ink: '#22343d',
    },
    function: {
        edge: '#e2d5b8', sheet: '#f8f2e2', trim: null,
        roll: cylinder('#b9a57c', '#fdf8ea', '#dccba4'), knob: cylinder('#5b4128', '#a98660', '#7a5a3a'), ink: '#43301c',
    },
}

// How far the rolls stand out over the sheet: at its sides, with their knobs, and above and under it.
export const ROLL = { height: 16, side: 9, knob: 7 }

// The fibers of the paper, over a sheet that is darker at its edges.
export const getSheetFill = (kind: PaperKind) => {
    const { edge, sheet } = PAPERS[kind]
    return `repeating-linear-gradient(2deg, rgba(120, 80, 20, 0.035) 0 1px, transparent 1px 5px), linear-gradient(90deg, ${edge}, ${sheet} 9%, ${sheet} 91%, ${edge})`
}

export const SCROLL = {
    // between the scrolls and the card of the main program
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
    // the same for the main program, whose scroll is the biggest
    main: { maxWidth: 400, maxFont: 14, maxLines: 18 },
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

// The code on a scroll: of a function, or of the main program, which has more room.
export type Script = { range: [number, number], isMain?: boolean }

export const getMainScript = (code: string): Script => ({ range: [0, code.trimEnd().length], isMain: true })

const getLimits = (script: Script) => script.isMain ? SCROLL.main : SCROLL

// The lines of a scroll that are drawn, and how many are left out.
export const cutScrollLines = (code: string, script: Script) => {
    const lines = getScrollLines(code, script.range)
    const { maxLines } = getLimits(script)
    return lines.length <= maxLines
        ? { lines, more: 0 }
        : { lines: lines.slice(0, maxLines - 1), more: lines.length - maxLines + 1 }
}

const getLongest = (code: string, script: Script) =>
    Math.max(1, ...cutScrollLines(code, script).lines.map(([start, end]) => end - start))

// The code of a scroll is as big as its longest line allows.
export const getScrollFont = (code: string, script: Script, width: number) =>
    clamp((width - 2 * SCROLL.padX) / (getLongest(code, script) * CHAR_RATIO), SCROLL.minFont, getLimits(script).maxFont)

// All scrolls of a run are as wide as the widest one needs: the one of the main program, and
// the ones of the functions.
export const getScrollWidth = (code: string, scrolls: ScrollItem[]) => Math.max(...[
    { script: getMainScript(code), name: 'Main program' },
    ...scrolls.filter(scroll => !scroll.more).map(scroll => ({ script: scroll as Script, name: scroll.name })),
].map(({ script, name }) => clamp(
    Math.ceil(Math.max(getLongest(code, script) * getLimits(script).maxFont * CHAR_RATIO, 60 + name.length * 9)) + 2 * SCROLL.padX,
    SCROLL.minWidth,
    script.isMain ? SCROLL.main.maxWidth : SCROLL.maxWidth,
)))

export const getScriptHeight = (code: string, script: Script, width: number) =>
    ROLL.height + SCROLL.title + Math.min(countLines(code, script.range), getLimits(script).maxLines) * getScrollFont(code, script, width) * SCROLL.lineRatio + SCROLL.padY + ROLL.height

const getScrollHeight = (code: string, scroll: ScrollItem, width: number) => scroll.more ? SCROLL.more : getScriptHeight(code, scroll, width)

// The scrolls of the functions stand in one column with the scroll of the main program: under
// it, or on a narrow screen over it. Where each one is, from the column's corner. Over it, the
// column grows upward, so that a new scroll never moves the others: its corner is the lower one there.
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

// The room a line keeps from the card it goes round, and where it goes down beside the spirit.
const AROUND = 16
export type Around = { card: Rect, lane: number }

// A line from the spirit of a function to its scroll. It goes round the card the spirit is on,
// not over its code: down in `lane`, along under the card, and up to the scroll. The scrolls stand
// at the left of the main program: the line comes in at the scroll's right side, by its title. On
// a narrow screen they stand over it, and the line comes in at the left side. Without a card in
// the way it goes straight there.
export const routeSpirit = (link: Rect, scroll: Rect, isNarrow: boolean, around?: Around): Wire => {
    const middle = { x: link.x + link.width / 2, y: link.y + link.height / 2 }
    const title = scroll.y + Math.min((ROLL.height + SCROLL.title) / 2, scroll.height / 2)
    const end = { x: isNarrow ? scroll.x : scroll.x + scroll.width, y: title }
    if (!around) {
        const height = (middle.y + end.y) / 2
        return { end, path: `M ${roundTo(middle.x)} ${roundTo(middle.y)} C ${roundTo(middle.x)} ${roundTo(height)} ${roundTo(end.x + (isNarrow ? -1 : 1) * AROUND * 4)} ${roundTo(end.y)} ${roundTo(end.x)} ${roundTo(end.y)}` }
    }
    const { card, lane } = around
    const bottom = card.y + card.height + AROUND
    const side = isNarrow ? Math.min(card.x, scroll.x) - AROUND : end.x + AROUND * 2
    const start: Dot[] = isNarrow ? [[middle.x, link.y + link.height]] : [[link.x, middle.y], [lane, middle.y]]
    const down = start[start.length - 1][0]
    return { end, path: toRoundedPath([...start, [down, bottom], [side, bottom], [side, end.y], [end.x, end.y]], 14) }
}

// The way from the play button of a call to the scroll it runs: down to `low`, the gap under the
// line of the call, out of the card at its left side, and up or down beside the scrolls to the
// title of the scroll. No code is in the way there.
export const routePress = (button: Point, low: number, card: Rect, scroll: Rect, isNarrow: boolean, scale: number): string => {
    const title = scroll.y + Math.min((ROLL.height + SCROLL.title) / 2, scroll.height / 2)
    const end = isNarrow ? scroll.x : scroll.x + scroll.width
    const side = isNarrow ? Math.min(card.x, scroll.x) - AROUND : end + AROUND * 2
    return toRoundedPath([[button.x, button.y], [button.x, low], [side, low], [side, title], [end, title]], 12 * scale)
}

// The way round a card for a line from its memory: in the gap between the code and memory, or
// at the right edge of the card on a narrow screen, where memory is under the code.
export const getAround = (place: Place, size: Size, metrics: Metrics): Around => ({
    card: { x: place.x, y: place.y, width: size.width * place.scale, height: size.height * place.scale },
    lane: place.x + (size.width - (metrics.isNarrow ? CARD.pad / 2 : CARD.pad + metrics.memoryWidth + MEMORY.gap / 2)) * place.scale,
})
