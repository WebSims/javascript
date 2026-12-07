import { HeapItem, Layer, Shown, Sub } from '@/core/stepViews'

// Sizes and positions on the stage, in design pixels. No rendering here.
//
// Every layer is a card that stands upright and faces the viewer. Cards are stacked in depth:
// the layer that is running stands in front, and each older layer stands one step behind it and
// a little higher, so its header stays in view. The whole stack is scaled to fit the screen.

// JetBrains Mono: every character is 0.6 of the font size wide.
export const CHAR_RATIO = 0.6

export const CODE = {
    maxFont: 18,
    minFont: 12,
    lineRatio: 2,
    gutter: 44,
    padY: 12,
    padRight: 20,
    // Longer code shows this many lines at a time, around the line that is running.
    maxLines: 14,
}

export const CARD = {
    header: 56,
    pad: 14,
    wideMin: 620,
    wideMax: 940,
    narrowMin: 340,
    narrowMax: 560,
}

export const MEMORY = {
    width: 208,
    head: 36,
    row: 44,
    padBottom: 10,
    gap: 14,
    maxRows: 7,
    // How far the memory panel floats in front of its card.
    lift: 30,
    // On a narrow screen memory is one row under the code.
    narrowHeight: 86,
}

export const STACK = {
    // Each older layer stands this much higher and this much further back.
    rise: 60,
    gap: 130,
    // When the viewer turns the stack, the layers fan out so each one can be seen.
    fanRise: 24,
    fanGap: 250,
    fanTurn: 40,
    // This many layers get a full step. Older ones are packed tightly behind them.
    framed: 6,
    packed: 0.1,
}

export const SHELF = {
    width: 220,
    gap: 32,
    head: 28,
    between: 12,
    // sizes of one object on the shelf: its title, a row of entries, and the room around them
    title: 30,
    row: 54,
    pad: 22,
    entriesPerRow: 2,
    narrowPerRow: 3,
}

// A value tile is about this much wider than its text.
export const TILE_PAD = 18

const MAX_SCALE = 1.5
const MIN_SCALE = 0.2

export type Range = [number, number]

export type Metrics = {
    font: number
    char: number
    line: number
    cardWidth: number
    isNarrow: boolean
}

export type Piece = {
    text: string
    range: Range
    isValue: boolean
    inFocus: boolean
    // true when this piece is exactly the part in focus: the value that was just worked out
    isFresh: boolean
    // the value that stands here, when `isValue`
    value?: Shown
}

export type CodeLine = {
    number: number
    pieces: Piece[]
}

export type Spacing = {
    rise: number
    gap: number
}

export type Point = { x: number, y: number, z: number }

export type Frame = {
    scale: number
    // Where the front card's top left corner is, measured from the middle of the stage.
    left: number
    top: number
    width: number
    height: number
    // How many steps back the oldest layer can stand.
    steps: number
}

export const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

const lerp = (from: number, to: number, amount: number) => from + (to - from) * amount

// Long names and values are cut short so they fit on a card.
export const shorten = (text: string, max: number) => text.length > max ? `${text.slice(0, max - 1)}…` : text

// A value's text, cut to fit. Only numbers and text can be long. Every other value is one word,
// such as `true`, `undefined` or `function`, and stays whole.
export const fitValue = (value: Shown, max: number) =>
    value.type === 'number' || value.type === 'string' ? shorten(value.text, max) : value.text

const isWithin = (start: number, end: number, focus: Range | null) =>
    !!focus && start >= focus[0] && end <= focus[1]

// The code font is as big as the longest line allows, and the card is as wide as the code needs.
export const getMetrics = (code: string, isNarrow: boolean): Metrics => {
    const longest = Math.max(16, ...code.split('\n').map(line => line.length)) + 3
    const beside = 2 * CARD.pad + (isNarrow ? 0 : MEMORY.gap + MEMORY.width)
    const minWidth = isNarrow ? CARD.narrowMin : CARD.wideMin
    const maxWidth = isNarrow ? CARD.narrowMax : CARD.wideMax
    const room = maxWidth - beside - CODE.gutter - CODE.padRight
    const font = Math.floor(clamp(room / (longest * CHAR_RATIO), CODE.minFont, CODE.maxFont))
    const char = font * CHAR_RATIO
    const codeWidth = CODE.gutter + longest * char + CODE.padRight
    return {
        font,
        char,
        line: font * CODE.lineRatio,
        cardWidth: clamp(Math.ceil(codeWidth + beside), minWidth, maxWidth),
        isNarrow,
    }
}

// Splits the code into plain parts, parts that already have a value, and the part in focus.
// `marks` are extra ranges that must become parts of their own, so a value can fly to or from them.
export const toPieces = (code: string, range: Range, subs: Sub[], focus: Range | null, marks: Range[] = []): Piece[] => {
    const pieces: Piece[] = []
    // Where one value sits inside another, the outer one comes first and hides the inner one.
    const sorted = subs
        .filter(sub => sub.range[0] >= range[0] && sub.range[1] <= range[1])
        .sort((a, b) => a.range[0] - b.range[0] || b.range[1] - a.range[1])
    const edges = [...(focus ? [focus] : []), ...marks].flat()
    let cursor = range[0]

    while (cursor < range[1]) {
        const sub = sorted.find(item => item.range[0] >= cursor)
        if (sub && sub.range[0] === cursor) {
            pieces.push({
                text: sub.text,
                range: sub.range,
                isValue: true,
                inFocus: isWithin(sub.range[0], sub.range[1], focus),
                isFresh: !!focus && sub.range[0] === focus[0] && sub.range[1] === focus[1],
                value: { text: sub.text, type: sub.type, ref: sub.ref },
            })
            cursor = sub.range[1]
            continue
        }
        const limit = Math.min(range[1], sub?.range[0] ?? range[1])
        const next = Math.min(limit, ...edges.filter(edge => edge > cursor))
        pieces.push({ text: code.slice(cursor, next), range: [cursor, next], isValue: false, inFocus: isWithin(cursor, next, focus), isFresh: false })
        cursor = next
    }
    return pieces
}

export const countLines = (code: string, range: Range) => code.slice(range[0], range[1]).split('\n').length

const lineNumberAt = (code: string, position: number) => code.slice(0, position).split('\n').length

// Puts the pieces on lines. A value that replaced several lines of code sits on the first of them.
export const toLines = (code: string, pieces: Piece[]): CodeLine[] => {
    if (pieces.length === 0) return []
    const lines: CodeLine[] = [{ number: lineNumberAt(code, pieces[0].range[0]), pieces: [] }]

    for (const piece of pieces) {
        if (piece.isValue) {
            lines[lines.length - 1].pieces.push(piece)
            continue
        }
        let position = piece.range[0]
        piece.text.split('\n').forEach((segment, index) => {
            if (index > 0) {
                position++
                lines.push({ number: lineNumberAt(code, position), pieces: [] })
            }
            if (segment) lines[lines.length - 1].pieces.push({ ...piece, text: segment, range: [position, position + segment.length] })
            position += segment.length
        })
    }
    return lines
}

// Long code is shown one page at a time: the page that holds the line in focus.
export const pageLines = (lines: CodeLine[]) => {
    const count = Math.min(lines.length, CODE.maxLines)
    const focusLine = Math.max(0, lines.findIndex(line => line.pieces.some(piece => piece.inFocus)))
    const page = CODE.maxLines - 2
    const first = clamp(Math.floor(focusLine / page) * page, 0, lines.length - count)
    return {
        lines: lines.slice(first, first + count),
        hasLinesAbove: first > 0,
        hasLinesBelow: first + count < lines.length,
    }
}

// The line a waiting layer stopped on, as one row of pieces for its header.
export const toSummary = (code: string, layer: Layer, marks: Range[] = []): Piece[] => {
    if (!layer.lineRange) return []
    const pieces = toPieces(code, layer.lineRange, layer.subs, layer.focus, marks)
    return pieces
        .map((piece, index) => {
            if (piece.isValue) return piece
            const text = piece.text.replace(/\s+/g, ' ')
            return { ...piece, text: index === 0 ? text.trimStart() : text }
        })
        .filter(piece => piece.text.length > 0)
}

// What a part of the code showed with the given values in place: its text, and how wide that was.
export const describeRange = (code: string, range: Range, subs: Sub[], metrics: Metrics) => {
    const pieces = toPieces(code, range, subs, null)
    const text = pieces.map(piece => piece.text).join('').replace(/\s+/g, ' ').trim()
    const width = pieces.reduce(
        (sum, piece) => sum + piece.text.replace(/\s+/g, ' ').length * metrics.char + (piece.isValue ? TILE_PAD : 0),
        0,
    )
    return { text, width }
}

export const getCodeHeight = (lineCount: number, metrics: Metrics) =>
    2 * CODE.padY + Math.min(lineCount, CODE.maxLines) * metrics.line

const getMemoryHeight = (cellCount: number) =>
    MEMORY.head + clamp(cellCount, 1, MEMORY.maxRows) * MEMORY.row + MEMORY.padBottom

// The room under a card's header: the code with memory beside it, or under it on a narrow screen.
export const getBodyHeight = (lineCount: number, cellCount: number, metrics: Metrics) => {
    const codeHeight = getCodeHeight(lineCount, metrics)
    if (metrics.isNarrow) return codeHeight + MEMORY.gap + MEMORY.narrowHeight
    return Math.max(codeHeight, getMemoryHeight(cellCount))
}

// A card's height depends only on the code as written and on how many variables the layer will
// ever hold, so a card keeps its size while the program runs.
export const getCardHeight = (lineCount: number, cellCount: number, metrics: Metrics) =>
    CARD.header + 2 * CARD.pad + getBodyHeight(lineCount, cellCount, metrics)

// Turning the stack fans the layers out: further apart in depth, closer in height.
export const getSpacing = (turn: number): Spacing => {
    const fan = clamp(Math.abs(turn) / STACK.fanTurn, 0, 1)
    return { rise: lerp(STACK.rise, STACK.fanRise, fan), gap: lerp(STACK.gap, STACK.fanGap, fan) }
}

// How many steps back a layer stands. `distance` is 0 for the layer in front.
export const getStackSteps = (distance: number) => {
    const near = Math.min(distance, STACK.framed - 1)
    const far = Math.max(0, distance - (STACK.framed - 1))
    return near + far * STACK.packed
}

export const getCardPosition = (distance: number, spacing: Spacing, frame: Frame): Point => {
    const steps = getStackSteps(distance)
    return { x: frame.left, y: frame.top - steps * spacing.rise, z: -steps * spacing.gap }
}

// A card behind the front one is cut off at the bottom of the front card, so nothing sticks out under it.
export const getVisibleHeight = (height: number, frontHeight: number, distance: number, spacing: Spacing) =>
    Math.min(height, frontHeight + getStackSteps(distance) * spacing.rise)

const getObjectHeight = (object: HeapItem) =>
    SHELF.title + Math.max(1, Math.ceil(object.entries.length / SHELF.entriesPerRow)) * SHELF.row + SHELF.pad

// Objects stand in columns beside the cards. A column is never taller than the cards.
export const layoutShelf = (objects: HeapItem[], maxHeight: number): HeapItem[][] => {
    const columns: HeapItem[][] = [[]]
    let height = SHELF.head
    for (const object of objects) {
        const needed = getObjectHeight(object) + SHELF.between
        if (height + needed > maxHeight && columns[columns.length - 1].length > 0) {
            columns.push([])
            height = SHELF.head
        }
        columns[columns.length - 1].push(object)
        height += needed
    }
    return columns
}

// The room the objects need: beside the cards, or under them in rows on a narrow screen.
export const getShelfSize = (objects: HeapItem[], cardHeight: number, isNarrow: boolean) => {
    if (objects.length === 0) return { width: 0, height: 0 }
    if (isNarrow) {
        const tallest = Math.max(...objects.map(getObjectHeight))
        const rows = Math.ceil(objects.length / SHELF.narrowPerRow)
        return { width: 0, height: SHELF.head + rows * (tallest + SHELF.between) }
    }
    const columns = layoutShelf(objects, cardHeight).length
    return { width: columns * SHELF.width + (columns - 1) * SHELF.between, height: 0 }
}

type Content = {
    cardWidth: number
    cardHeight: number
    maxLayers: number
    // extra room for the objects: beside the cards (width) or under them (height)
    shelf: { width: number, height: number }
}

type Margins = { x: number, top: number, bottom: number }

// Frames everything the program will ever show, so the view stays still while the stack grows.
export const frameStage = (stage: { width: number, height: number }, content: Content, margins: Margins): Frame => {
    const steps = getStackSteps(Math.max(0, content.maxLayers - 1))
    const width = content.cardWidth + (content.shelf.width > 0 ? SHELF.gap + content.shelf.width : 0)
    const height = content.cardHeight + steps * STACK.rise + (content.shelf.height > 0 ? SHELF.gap + content.shelf.height : 0)
    const scale = clamp(
        Math.min((stage.width - 2 * margins.x) / width, (stage.height - margins.top - margins.bottom) / height),
        MIN_SCALE,
        MAX_SCALE,
    )
    return { scale, left: -width / 2, top: -height / 2 + steps * STACK.rise, width, height, steps }
}

// The frame keeps room for the deepest stack. This says where the layers that stand now are in
// that room: how far to lift them so they are in the middle of the screen, and how deep their
// own middle is, so the viewer turns them around it.
export const centerStack = (frame: Frame, layerCount: number, spacing: Spacing) => {
    const steps = getStackSteps(Math.max(0, layerCount - 1))
    return { lift: (frame.steps * STACK.rise - steps * spacing.rise) / 2, pivot: (steps * spacing.gap) / 2 }
}

// A place on the stage with a size: `x` and `y` are its middle.
export type Area = { x: number, y: number, width: number, height: number }

type Dot = [number, number]

const TRAIL_PAD = 2

const isInArea = (area: Area, [x, y]: Dot) =>
    Math.abs(x - area.x) <= area.width / 2 + TRAIL_PAD && Math.abs(y - area.y) <= area.height / 2 + TRAIL_PAD

// Cuts the start of a path so that it begins at the edge of `area`, not in its middle.
const leaveArea = (dots: Dot[], area: Area): Dot[] => {
    const rest = [...dots]
    while (rest.length >= 2 && isInArea(area, rest[1])) rest.shift()
    if (rest.length < 2) return []
    const [[ax, ay], [bx, by]] = rest
    const reach = (from: number, to: number, middle: number, half: number) =>
        to === from ? Infinity : (half + TRAIL_PAD - Math.sign(to - from) * (from - middle)) / Math.abs(to - from)
    const amount = clamp(Math.min(reach(ax, bx, area.x, area.width / 2), reach(ay, by, area.y, area.height / 2)), 0, 1)
    return [[ax + (bx - ax) * amount, ay + (by - ay) * amount], ...rest.slice(1)]
}

// The path a trail takes from one area to another. With a `channel`, it runs sideways at that
// height: the gap between two lines of code, so the trail never crosses out the code itself.
export const routeTrail = (from: Area, to: Area, channel: number | null): Dot[] => {
    const dots: Dot[] = channel === null
        ? [[from.x, from.y], [to.x, to.y]]
        : [[from.x, from.y], [from.x, channel], [to.x, channel], [to.x, to.y]]
    const leaving = leaveArea(dots, from)
    return leaveArea([...leaving].reverse(), to).reverse()
}

export const getTrailLength = (dots: Dot[]) =>
    dots.slice(1).reduce((sum, dot, index) => sum + Math.hypot(dot[0] - dots[index][0], dot[1] - dots[index][1]), 0)

// Draws a path through the dots as an SVG path, with its corners rounded.
export const toRoundedPath = (dots: Dot[], radius = 10) => {
    if (dots.length < 2) return ''
    const round = (value: number) => Math.round(value * 10) / 10
    let path = `M ${round(dots[0][0])} ${round(dots[0][1])}`
    for (let index = 1; index < dots.length - 1; index++) {
        const [before, corner, after] = [dots[index - 1], dots[index], dots[index + 1]]
        const into = getTrailLength([before, corner])
        const out = getTrailLength([corner, after])
        const cut = Math.min(radius, into / 2, out / 2)
        if (cut <= 0) continue
        const start = [corner[0] + ((before[0] - corner[0]) / into) * cut, corner[1] + ((before[1] - corner[1]) / into) * cut]
        const end = [corner[0] + ((after[0] - corner[0]) / out) * cut, corner[1] + ((after[1] - corner[1]) / out) * cut]
        path += ` L ${round(start[0])} ${round(start[1])} Q ${round(corner[0])} ${round(corner[1])} ${round(end[0])} ${round(end[1])}`
    }
    const last = dots[dots.length - 1]
    return `${path} L ${round(last[0])} ${round(last[1])}`
}
