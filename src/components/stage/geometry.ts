import { HeapItem, Layer, Shown, Sub } from '@/core/stepViews'

// Sizes and positions on the canvas, in design pixels. No rendering here.
//
// The whole run is laid out on one endless canvas. Every call is a card. The calls a card made
// stand under it, smaller, so going into a call means zooming in. A camera moves over the canvas:
// it follows the call that is running, and the viewer can drag and zoom it freely.

// JetBrains Mono: every character is 0.6 of the font size wide.
const CHAR_RATIO = 0.6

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
    // A card whose call is over is drawn this much smaller, around its middle (see LayerCard's OVER_LOOK).
    stepBack: 0.96,
}

export const MEMORY = {
    // Memory beside the code is this wide, and wider when long names or values need it.
    width: 208,
    maxWidth: 276,
    head: 36,
    // A variable is a low box: the part you look into, and its front with the name. A row is
    // both, and the gap under them.
    boxOpen: 30,
    boxFront: 22,
    row: 58,
    padBottom: 10,
    gap: 14,
    maxRows: 10,
    // On a narrow screen memory is one row under the code, or two for a call with many variables.
    narrowHeight: 98,
    narrowRows: 2,
}

export const TREE = {
    // A call's card is this much smaller than the card of its caller.
    shrink: 0.66,
    // the room between a card, with the roll of its paper, and the calls it made, and between
    // those calls, in the caller's pixels
    drop: 88,
    between: 36,
    // The calls one caller made stand in rows of this many.
    perRow: 4,
    // the tab on top of a card: the line of its caller that waits for it
    tab: 48,
    // how far that tab stands out above the card
    rise: 44,
}

export const SHELF = {
    width: 232,
    // between the main program and the objects: wires from memory cross this gap
    gap: 64,
    // the line over the objects that are shown again beside a call
    head: 28,
    between: 18,
    // sizes of one object: its title, one entry, and the room under the entries
    title: 30,
    // An entry is a box like a variable, a little smaller: the part you look into, its front,
    // and the gap under them.
    boxOpen: 24,
    boxFront: 18,
    row: 46,
    pad: 6,
    // room at the right of the objects for the wires that run between them
    arcs: 64,
    // on a narrow screen the objects stand under the main program, moved in to leave lanes for wires
    indent: 46,
    lane: 6,
    lanes: 5,
}

export type Range = [number, number]

export type Metrics = {
    font: number
    char: number
    line: number
    cardWidth: number
    // how wide memory is beside the code, on a wide screen
    memoryWidth: number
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

export type Size = { width: number, height: number }

export type Point = { x: number, y: number }

export type Rect = Point & Size

// Where something stands on the canvas: its top left corner, and how big it is drawn.
export type Place = Point & { scale: number }

export type CallPlace = {
    card: Place
    // the room on the canvas of the call and of all the calls under it
    box: Rect
}

// The camera: the point of the canvas in the middle of the screen, and how big things are drawn.
export type Camera = Point & { zoom: number }

export const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

// Long names and values are cut short so they fit on a card.
export const shorten = (text: string, max: number) => text.length > max ? `${text.slice(0, max - 1)}…` : text

// A value's text, cut to fit. Only numbers and text can be long. Every other value is one word,
// such as `true`, `undefined` or `function`, and stays whole.
export const fitValue = (value: Shown, max: number) =>
    value.type === 'number' || value.type === 'string' ? shorten(value.text, max) : value.text

const isWithin = (start: number, end: number, focus: Range | null) =>
    !!focus && start >= focus[0] && end <= focus[1]

// The room memory takes beside the code. On a narrow screen memory stands under the code.
export const getMemoryRoom = (metrics: Pick<Metrics, 'isNarrow' | 'memoryWidth'>) => metrics.isNarrow ? 0 : MEMORY.gap + metrics.memoryWidth

// On a narrow screen two variables fit in a row. A call that ever holds more gets a second row.
export const getNarrowRows = (cellCount: number) => cellCount > 2 ? MEMORY.narrowRows : 1

// how tall memory is on a narrow screen, with this many rows
export const getNarrowHeight = (rows: number) => MEMORY.narrowHeight + (rows - 1) * MEMORY.row

// The room memory takes under the code, on a narrow screen.
export const getMemoryDrop = (isNarrow: boolean, cellCount = 0) => isNarrow ? MEMORY.gap + getNarrowHeight(getNarrowRows(cellCount)) : 0

// The code font is as big as the longest line allows, and the card is as wide as the code needs.
export const getMetrics = (code: string, isNarrow: boolean, memoryWidth: number = MEMORY.width): Metrics => {
    const longest = Math.max(16, ...code.split('\n').map(line => line.length)) + 3
    const beside = 2 * CARD.pad + getMemoryRoom({ isNarrow, memoryWidth })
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
        memoryWidth,
        isNarrow,
    }
}

// The main program opens its memory, still empty, at the step that makes its scope: until then
// its card is only its code. A call gets its card and its scope in one step, so its memory is
// open from the start.
export const isMemoryOpen = (layer: Layer) => layer.depth > 0 || !!layer.hasScope

// How wide a card is drawn: `metrics.cardWidth` with memory, and only as wide as its code without.
export const getCardWidth = (metrics: Metrics, hasMemory: boolean) =>
    metrics.cardWidth - (hasMemory ? 0 : getMemoryRoom(metrics))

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
                value: { text: sub.text, type: sub.type, ref: sub.ref, ...(sub.mark ? { mark: sub.mark } : null), keeps: sub.keeps },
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
// Where the part in focus runs over several lines, the indent of each line is a piece of its own
// that is not in focus, so the mark on every line starts at the code.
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
            const indent = index > 0 && piece.inFocus ? segment.length - segment.trimStart().length : 0
            const line = lines[lines.length - 1]
            if (indent > 0) line.pieces.push({ ...piece, text: segment.slice(0, indent), range: [position, position + indent], inFocus: false })
            if (segment.length > indent) line.pieces.push({ ...piece, text: segment.slice(indent), range: [position + indent, position + segment.length] })
            position += segment.length
        })
    }
    return lines
}

// The line a card stays on while nothing on it is in focus: the last line it ran, counted
// from the first line of its code. So a finished program keeps the page it ended on.
export const getRestLine = (code: string, layer: Pick<Layer, 'codeRange' | 'lineRange'>) =>
    layer.lineRange ? countLines(code, [layer.codeRange[0], layer.lineRange[0]]) - 1 : 0

// Long code is shown one page at a time: the page that holds the line in focus, or else the
// line the card rests on.
export const pageLines = (lines: CodeLine[], restLine = 0) => {
    const count = Math.min(lines.length, CODE.maxLines)
    const inFocus = lines.findIndex(line => line.pieces.some(piece => piece.inFocus))
    const focusLine = inFocus >= 0 ? inFocus : clamp(restLine, 0, Math.max(0, lines.length - 1))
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

export const getCodeHeight = (lineCount: number, metrics: Metrics) =>
    2 * CODE.padY + Math.min(lineCount, CODE.maxLines) * metrics.line

const getMemoryHeight = (cellCount: number) =>
    MEMORY.head + clamp(cellCount, 1, MEMORY.maxRows) * MEMORY.row + MEMORY.padBottom

// The room under a card's header: the code with memory beside it, or under it on a narrow
// screen. `hasMemory` is false for a card on a narrow screen that has no memory under its code.
const getBodyHeight = (lineCount: number, cellCount: number, metrics: Metrics, hasMemory = true) => {
    const codeHeight = getCodeHeight(lineCount, metrics)
    if (metrics.isNarrow) return codeHeight + (hasMemory ? getMemoryDrop(true, cellCount) : 0)
    return Math.max(codeHeight, getMemoryHeight(cellCount))
}

// A card's height depends only on the code as written and on how many variables the layer will
// ever hold, so a card keeps its room while the program runs.
export const getCardHeight = (lineCount: number, cellCount: number, metrics: Metrics, hasMemory = true) =>
    CARD.header + 2 * CARD.pad + getBodyHeight(lineCount, cellCount, metrics, hasMemory)

// How tall a card is drawn: `height`, the room it has. On a narrow screen a card whose memory
// is shut ends under its code.
export const getCardHeightAt = (height: number, lineCount: number, metrics: Metrics, hasMemory: boolean) =>
    metrics.isNarrow && !hasMemory ? getCardHeight(lineCount, 0, metrics, false) : height

// How many rows memory has under the code of a card on a narrow screen. `height` is the room
// of the card, which was made for them.
export const getNarrowRowsIn = (height: number, lineCount: number, metrics: Metrics) => {
    const memoryHeight = height - CARD.header - 2 * CARD.pad - getCodeHeight(lineCount, metrics) - MEMORY.gap
    return clamp(1 + Math.round((memoryHeight - MEMORY.narrowHeight) / MEMORY.row), 1, MEMORY.narrowRows)
}

type Room = Size & { ownHeight: number, rows: { ids: number[], width: number, height: number }[] }

// Lays out the whole run. Every call gets its card, and under it rows with the calls it made,
// each drawn `TREE.shrink` times smaller. `getSize` gives the room a call needs for itself.
export const layoutCalls = (
    rootId: number,
    getChildren: (id: number) => number[],
    getSize: (id: number) => Size,
): Map<number, CallPlace> => {
    const rooms = new Map<number, Room>()
    const measure = (id: number): Room => {
        const known = rooms.get(id)
        if (known) return known
        const own = getSize(id)
        const ownHeight = own.height + (id === rootId ? 0 : TREE.tab)
        const children = getChildren(id)
        const rows: Room['rows'] = []
        for (let start = 0; start < children.length; start += TREE.perRow) {
            const ids = children.slice(start, start + TREE.perRow)
            const sizes = ids.map(measure)
            rows.push({
                ids,
                width: sizes.reduce((sum, size) => sum + size.width * TREE.shrink, 0) + (ids.length - 1) * TREE.between,
                height: Math.max(...sizes.map(size => size.height * TREE.shrink)),
            })
        }
        const below = rows.reduce((sum, row) => sum + row.height, 0) + Math.max(0, rows.length - 1) * TREE.between
        const room = {
            width: Math.max(own.width, ...rows.map(row => row.width)),
            height: ownHeight + (rows.length > 0 ? TREE.drop + below : 0),
            ownHeight,
            rows,
        }
        rooms.set(id, room)
        return room
    }

    const places = new Map<number, CallPlace>()
    const place = (id: number, x: number, y: number, scale: number) => {
        const room = measure(id)
        const own = getSize(id)
        places.set(id, {
            card: { x: x + ((room.width - own.width) / 2) * scale, y: y + (room.ownHeight - own.height) * scale, scale },
            box: { x, y, width: room.width * scale, height: room.height * scale },
        })
        let rowY = y + (room.ownHeight + TREE.drop) * scale
        for (const row of room.rows) {
            let childX = x + ((room.width - row.width) / 2) * scale
            for (const child of row.ids) {
                place(child, childX, rowY, scale * TREE.shrink)
                childX += (measure(child).width * TREE.shrink + TREE.between) * scale
            }
            rowY += (row.height + TREE.between) * scale
        }
    }
    place(rootId, 0, 0, 1)
    return places
}

// What the camera shows when it follows a call: the card, the tab of its caller above it, and
// the top of the calls it made under it.
export const getFocusRect = (place: Place, size: Size, hasCaller: boolean, hasCalls: boolean): Rect => {
    const pad = 16
    const above = hasCaller ? TREE.tab + pad : pad
    const below = hasCalls ? TREE.drop + (TREE.tab + CARD.header) * TREE.shrink + pad : pad
    return {
        x: place.x - pad * place.scale,
        y: place.y - above * place.scale,
        width: (size.width + 2 * pad) * place.scale,
        height: (above + size.height + below) * place.scale,
    }
}

export const uniteRects = (rects: Rect[]): Rect => {
    const x = Math.min(...rects.map(rect => rect.x))
    const y = Math.min(...rects.map(rect => rect.y))
    return {
        x,
        y,
        width: Math.max(...rects.map(rect => rect.x + rect.width)) - x,
        height: Math.max(...rects.map(rect => rect.y + rect.height)) - y,
    }
}

// `right` is more room kept free at the right side only, for a list that stands there.
// `minFont`: the camera that follows the run keeps the code at least this big on the screen, in
// pixels, and shows only a part of a card that is too tall for that.
export type Margins = { x: number, top: number, bottom: number, right?: number, minFont?: number }

// How wide the free part of the screen is.
export const getFreeWidth = (stage: Size, margins: Margins) => Math.max(1, stage.width - 2 * margins.x - (margins.right ?? 0))

// The camera that shows all of `rect`, as big as the screen and `maxZoom` allow.
export const fitCamera = (rect: Rect, stage: Size, margins: Margins, maxZoom: number): Camera => {
    const width = getFreeWidth(stage, margins)
    const height = Math.max(1, stage.height - margins.top - margins.bottom)
    const zoom = Math.min(width / rect.width, height / rect.height, maxZoom)
    // The free part of the screen is not in its middle when the margins differ.
    const shift = (margins.top - margins.bottom) / 2
    const side = (margins.right ?? 0) / 2
    return { x: rect.x + rect.width / 2 + side / zoom, y: rect.y + rect.height / 2 - shift / zoom, zoom }
}

// The camera on its way from one view to another. It zooms around one fixed point of the screen,
// so the thing it flies to grows from where it already is, instead of sliding in from the side.
export const moveCamera = (from: Camera, to: Camera, amount: number): Camera => {
    if (amount <= 0) return from
    if (amount >= 1) return to
    const zoom = from.zoom * Math.pow(to.zoom / from.zoom, amount)
    const ratio = from.zoom / to.zoom
    const along = Math.abs(1 - ratio) < 1e-6 ? amount : (1 - from.zoom / zoom) / (1 - ratio)
    return { x: from.x + (to.x - from.x) * along, y: from.y + (to.y - from.y) * along, zoom }
}

// The canvas as the camera sees it: moved so that the camera's point is in the middle of the
// screen, and scaled by the camera's zoom.
export const toCameraTransform = (camera: Camera, stage: Size) =>
    `translate(${stage.width / 2 - camera.x * camera.zoom}px, ${stage.height / 2 - camera.y * camera.zoom}px) scale(${camera.zoom})`

// A call is drawn smaller than its caller, so a call deep in a run is thousands of times smaller
// than the main program, and the camera zooms in that much to show it. A browser can't place
// things millions of pixels away, so the canvas is not always drawn from its own corner at its
// own size. It is drawn from an origin: a place near the camera, at a size near what the camera
// shows. Places and the camera are worked out as the canvas has them, and seen from the origin
// only to draw them.
export type Origin = Place

// The canvas as it is laid out: from its corner, at its own size.
export const MAIN_ORIGIN: Origin = { x: 0, y: 0, scale: 1 }

// An origin can stay while the camera is no further from it than `reach` pixels on the screen and
// shows things no more than `zoom` times bigger or smaller. The `easy` numbers leave room for
// one more step, so that an origin is not changed in the middle of one.
export const ORIGIN = { zoom: 16, reach: 100000, easyZoom: 4, easyReach: 20000 }

export const seePlaceFrom = (place: Place, origin: Origin): Place => origin === MAIN_ORIGIN ? place : {
    x: (place.x - origin.x) / origin.scale,
    y: (place.y - origin.y) / origin.scale,
    scale: place.scale / origin.scale,
}

export const seeCameraFrom = (camera: Camera, origin: Origin): Camera => origin === MAIN_ORIGIN ? camera : {
    x: (camera.x - origin.x) / origin.scale,
    y: (camera.y - origin.y) / origin.scale,
    zoom: camera.zoom * origin.scale,
}

export const isNearOrigin = (camera: Camera, origin: Origin, zoom = ORIGIN.zoom, reach = ORIGIN.reach) => {
    const seen = seeCameraFrom(camera, origin)
    return seen.zoom <= zoom && seen.zoom >= 1 / zoom && Math.abs(seen.x * seen.zoom) <= reach && Math.abs(seen.y * seen.zoom) <= reach
}

// The origin right where the camera is.
export const getOriginAt = (camera: Camera): Origin => ({ x: camera.x, y: camera.y, scale: 1 / camera.zoom })

// A browser places nothing further away than about 33 million pixels. What reaches past half
// of that, seen from the origin, is far off the screen and is not drawn.
const DRAW_REACH = 2 ** 24

export const canDraw = (place: Place, size: Size) =>
    [place.x, place.y, place.x + size.width * place.scale, place.y + size.height * place.scale].every(edge => Math.abs(edge) <= DRAW_REACH)

// Zooms the camera while the canvas point under `point` stays where it is on the screen.
// `point` is measured from the middle of the screen.
export const zoomCamera = (camera: Camera, point: Point, zoom: number): Camera => ({
    x: camera.x + point.x / camera.zoom - point.x / zoom,
    y: camera.y + point.y / camera.zoom - point.y / zoom,
    zoom,
})

// Every entry of an object has a row of its own, like a variable in memory.
// A card that counts objects that are not drawn is as tall as a title.
export const getObjectHeight = (object: HeapItem) =>
    SHELF.title + (object.more !== undefined ? 0 : Math.max(1, object.entries.length) * SHELF.row) + SHELF.pad

// The objects stand in one column. Where each one is, from the column's corner. `head` is the
// room over the first one.
export const layoutShelf = (objects: HeapItem[], head = 0): Rect[] => {
    let y = head
    return objects.map(object => {
        const rect = { x: 0, y, width: SHELF.width, height: getObjectHeight(object) }
        y += rect.height + SHELF.between
        return rect
    })
}

// The room the objects need, with the wires at their right: from how many objects there are and
// how many rows they have together. An object with nothing in it still has one row.
export const getShelfSize = (objects: number, rows: number): Size => objects <= 0
    ? { width: 0, height: 0 }
    : {
        width: SHELF.width + SHELF.arcs,
        height: objects * (SHELF.title + SHELF.pad) + rows * SHELF.row + (objects - 1) * SHELF.between,
    }

export type Wire = { path: string, end: Point }

type WireOptions = {
    // true when the link is an entry of an object, not a variable of a call
    isFromObject: boolean
    // wires that run side by side each take a lane: one lane per object
    lane: number
    // where the objects begin, from the top
    zoneTop: number
    // What stands between a variable and the objects under it: the variables of the rows below
    // it, as memory has on a narrow screen. The wire goes around them.
    under?: Rect[]
    // The variables beside the code, for a link in the code: they stand between it and the objects.
    // The wire goes through the nearest gap between them, or under them all.
    beside?: Rect[]
    // Where a wire leaves the box its link lies in: at the box's right side. It goes straight
    // over that side before it bends, so it never runs over a name, or over the next box.
    exit?: number
}

// How far a wire stays from a variable it passes: half the gap between two variables.
const WIRE_CLEARANCE = 4

export const roundTo = (value: number) => Math.round(value * 10) / 10

// The start of a wire: from the link, and straight on to where it may bend.
const toStart = (from: Point, out: Point) => `M ${roundTo(from.x)} ${roundTo(from.y)}${out.x > from.x ? ` L ${roundTo(out.x)} ${roundTo(out.y)}` : ''}`

// A soft bend to the right, level at both ends.
const toBend = (from: Point, to: Point) => {
    const middle = (from.x + to.x) / 2
    return `C ${roundTo(middle)} ${roundTo(from.y)} ${roundTo(middle)} ${roundTo(to.y)} ${roundTo(to.x)} ${roundTo(to.y)}`
}

// The height at which a wire gets past a column of blocks without running over one: its own
// height where that is free, or else the nearest gap, or just over or under them all.
const findPass = (y: number, blocks: Rect[]) => {
    const column = [...blocks].sort((a, b) => a.y - b.y)
    const isFree = (at: number) => column.every(block => at < block.y || at > block.y + block.height)
    if (isFree(y)) return y
    const last = column[column.length - 1]
    const gaps = column.slice(1).map((block, index) => (column[index].y + column[index].height + block.y) / 2)
    return [column[0].y - WIRE_CLEARANCE, ...gaps, last.y + last.height + WIRE_CLEARANCE]
        .filter(isFree)
        .reduce((best, at) => Math.abs(at - y) < Math.abs(best - y) ? at : best, Infinity)
}

// A wire from a link to the object it points at. `link` and `object` are their boxes on the canvas.
// - An object links to an object: the wire leaves at the right, bends around and comes in from the right.
// - A variable beside the objects: the wire crosses the gap and comes in from the left.
// - A variable above or under the objects: the wire runs along a lane at their left and comes in from the left.
// So wires never run over an object, and the two sides tell the two kinds of link apart.
export const routeWire = (link: Rect, object: Rect, { isFromObject, lane, zoneTop, under = [], beside = [], exit }: WireOptions): Wire => {
    const y = object.y + Math.min(SHELF.title / 2, object.height / 2)
    const middle = link.y + link.height / 2

    if (isFromObject) {
        const from = { x: link.x + link.width, y: middle }
        const end = { x: object.x + object.width, y }
        const out = exit === undefined ? from : { x: exit, y: middle }
        // The further apart the two ends are, the further out the wire bends, so wires fan out.
        const side = Math.max(out.x, end.x) + 16 + (SHELF.arcs - 16) * (1 - Math.exp(-Math.abs(end.y - from.y) / 280))
        return { end, path: `${toStart(from, out)} C ${roundTo(side)} ${roundTo(out.y)} ${roundTo(side)} ${roundTo(end.y)} ${roundTo(end.x)} ${roundTo(end.y)}` }
    }

    const end = { x: object.x, y }
    const reach = end.x - (link.x + link.width)
    if (reach >= 24) {
        const from = { x: link.x + link.width, y: middle }
        if (exit !== undefined) return { end, path: `${toStart(from, { x: exit, y: middle })} ${toBend({ x: exit, y: middle }, end)}` }
        if (beside.length === 0) return { end, path: `${toStart(from, from)} ${toBend(from, end)}` }
        const passY = findPass(middle, beside)
        const before = { x: Math.max(from.x, Math.min(...beside.map(block => block.x)) - WIRE_CLEARANCE), y: passY }
        const after = { x: Math.max(...beside.map(block => block.x + block.width)) + WIRE_CLEARANCE, y: passY }
        return { end, path: `${toStart(from, from)} ${toBend(from, before)} L ${roundTo(after.x)} ${roundTo(after.y)} ${toBend(after, end)}` }
    }

    const step = (lane % SHELF.lanes) * SHELF.lane
    const laneX = object.x - 10 - step
    const isAbove = link.y + link.height <= zoneTop
    if (!isAbove) return { end, path: toRoundedPath([[link.x, middle], [laneX, middle], [laneX, y], [end.x, y]], 8) }
    const startX = exit ?? link.x + link.width / 2
    const bottom = exit === undefined ? link.y + link.height : middle
    const out: Dot[] = exit === undefined ? [] : [[link.x + link.width, middle]]
    const turnY = zoneTop - 14 - step
    // Straight down, unless a variable of a row below is in the way: then the wire turns in
    // the gap over that row and goes down through the nearest gap between two variables.
    const isOver = (x: number, block: Rect) => x > block.x - WIRE_CLEARANCE / 2 && x < block.x + block.width + WIRE_CLEARANCE / 2
    const below = under.filter(block => block.y >= bottom)
    const crossed = below.filter(block => isOver(startX, block))
    const free = below
        .flatMap(block => [block.x - WIRE_CLEARANCE, block.x + block.width + WIRE_CLEARANCE])
        .filter(x => !below.some(block => isOver(x, block)))
        .sort((a, b) => Math.abs(a - startX) - Math.abs(b - startX))[0] as number | undefined
    const down: [number, number][] = crossed.length > 0 && free !== undefined
        ? [[startX, bottom], [startX, Math.min(...crossed.map(block => block.y)) - WIRE_CLEARANCE], [free, Math.min(...crossed.map(block => block.y)) - WIRE_CLEARANCE], [free, turnY]]
        : [[startX, bottom], [startX, turnY]]
    return { end, path: toRoundedPath([...out, ...down, [laneX, turnY], [laneX, y], [end.x, y]], 8) }
}

type Dot = [number, number]

const fix = (value: number) => Math.round(value * 100) / 100

// The line between a call, as it is written in its caller's code, and the card of that call:
// from under the call, down to the top of the card. It comes in straight for the last `drop`,
// which is the room the tab on top of the card takes. `via`: the gaps it goes through on its
// way, when rows of other calls stand in between.
export const routeCall = (from: Point, to: Point, drop = 0, via: Detour[] = []) => {
    const top = { x: to.x, y: to.y - drop }
    let path = `M ${fix(from.x)} ${fix(from.y)}`
    let at = from
    for (const part of via) {
        path += ` ${bendTo(at, { x: part.x, y: part.top })} L ${fix(part.x)} ${fix(part.bottom)}`
        at = { x: part.x, y: part.bottom }
    }
    path += ` ${bendTo(at, top)}`
    return drop > 0 ? `${path} L ${fix(to.x)} ${fix(to.y)}` : path
}

// How round a bend is: the radius of its two arcs, as a share of its height.
const ROUNDNESS = 0.42

// A bend from one point to another that leaves and arrives straight up or down: an arc, a
// straight part that touches both arcs, and the same arc the other way round. The arcs are parts
// of circles, so a thick line has no kink in them, however far it goes to the side. The way back
// is the same line.
const bendTo = (from: Point, to: Point) => {
    const [width, height] = [Math.abs(to.x - from.x), Math.abs(to.y - from.y)]
    const [toSide, onward] = [Math.sign(to.x - from.x), Math.sign(to.y - from.y)]
    const radius = height * ROUNDNESS
    // from the middle of one circle to the middle of the other, and the straight part between them
    const across = width - 2 * radius
    const apart = across ** 2 + height ** 2
    const straight = Math.sqrt(Math.max(0, apart - 4 * radius ** 2))
    // how far the line turns to the side
    const turn = apart > 0 ? Math.atan2(straight * across + 2 * radius * height, straight * height - 2 * radius * across) : 0
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
    // how far the handles of a curve reach that draws such an arc
    const reach = (4 / 3) * Math.tan(turn / 4) * radius
    const at = (point: Point, x: number, y: number) => `${fix(point.x + x * toSide)} ${fix(point.y + y * onward)}`
    const arc = { x: radius * (1 - cos), y: radius * sin }
    return [
        `C ${at(from, 0, reach)} ${at(from, arc.x - reach * sin, arc.y - reach * cos)} ${at(from, arc.x, arc.y)}`,
        `L ${at(to, -arc.x, -arc.y)}`,
        `C ${at(to, reach * sin - arc.x, reach * cos - arc.y)} ${at(to, 0, -reach)} ${at(to, 0, 0)}`,
    ].join(' ')
}

// A part of a call's line that runs straight down through a gap in a row of cards: the calls
// of the same caller that stand between the caller and this call.
export type Detour = { x: number, top: number, bottom: number }

// The way of each call's line round the rows above its own: through the gap nearest to the
// call, so the line never runs under the card of another call. `rows` are the rooms of the
// calls of one caller, row by row. `center` is the middle of the caller: of two gaps as near,
// the one on its side wins. Lines that share a gap run `lane` apart.
export const findDetours = (rows: (Rect & { id: number, to: number })[][], center: number, gap: number, lane: number): Map<number, Detour[]> => {
    const picks: { id: number, to: number, row: number, x: number }[] = []
    rows.forEach((row, index) => {
        for (const call of row) {
            rows.slice(0, index).forEach((above, position) => {
                const gaps = [above[0].x - gap / 2, ...above.slice(1).map((next, at) => (above[at].x + above[at].width + next.x) / 2), above[above.length - 1].x + above[above.length - 1].width + gap / 2]
                const x = gaps.reduce((best, item) => {
                    const [far, bestFar] = [Math.abs(item - call.to), Math.abs(best - call.to)]
                    return far < bestFar - 0.5 || (Math.abs(far - bestFar) <= 0.5 && Math.abs(item - center) < Math.abs(best - center)) ? item : best
                })
                picks.push({ id: call.id, to: call.to, row: position, x })
            })
        }
    })
    const detours = new Map<number, Detour[]>()
    for (const pick of picks) {
        const above = rows[pick.row]
        const sharing = picks.filter(item => item.row === pick.row && Math.abs(item.x - pick.x) <= 0.5).sort((a, b) => a.to - b.to || a.id - b.id)
        const shift = (sharing.indexOf(pick) - (sharing.length - 1) / 2) * lane
        const part = { x: pick.x + shift, top: Math.min(...above.map(item => item.y)), bottom: Math.max(...above.map(item => item.y + item.height)) }
        detours.set(pick.id, [...(detours.get(pick.id) ?? []), part])
    }
    return detours
}

// The way an answer takes back to its caller: along the top of its own card, round a wide corner
// and up the very line of the call, to where that line starts under the call (`end`). `turn` is
// where the straight part of the line above the card starts, and `bottom` is where the line
// leaves the caller's paper. `via` as in routeCall.
export const routeAnswer = (start: Point, turn: Point, bottom: Point, end: Point, via: Detour[] = []) => {
    const radius = Math.max(0, Math.min(Math.abs(start.x - turn.x), (start.y - turn.y) * 0.8))
    const corner = turn.x + Math.sign(start.x - turn.x) * radius
    // the handles of a curve that draws a quarter of a circle
    const reach = radius * (1 - 0.5523)
    const parts = [
        `M ${fix(start.x)} ${fix(start.y)}`,
        `L ${fix(corner)} ${fix(start.y)}`,
        `C ${fix(turn.x + Math.sign(start.x - turn.x) * reach)} ${fix(start.y)} ${fix(turn.x)} ${fix(start.y - reach)} ${fix(turn.x)} ${fix(start.y - radius)}`,
        `L ${fix(turn.x)} ${fix(turn.y)}`,
    ]
    let at = turn
    for (const part of [...via].reverse()) {
        parts.push(bendTo(at, { x: part.x, y: part.bottom }), `L ${fix(part.x)} ${fix(part.top)}`)
        at = { x: part.x, y: part.top }
    }
    parts.push(bendTo(at, bottom), `L ${fix(end.x)} ${fix(end.y)}`)
    return parts.join(' ')
}

// The arrow a call's line ends in, in widths of the line: how long its head is, how far the
// head stands out at each side, and how far above the head the line comes in straight.
export const ARROW = { length: 3.6, half: 2.2, lead: 3 }

// The line of a call with its arrow. The arrow points at the tab on top of the card while the
// caller's line stands there (`hasTab`), and at the card itself after. The line comes in
// straight above the arrow and ends inside its head: the arrow is as straight as its head, and
// its tip stays sharp. `turn` is how high the straight part starts. `from` is where the line
// leaves the paper of the caller; it starts `rod` higher, and runs straight over the rod there.
export const routeCallLine = (from: Point & { rod?: number }, to: Point, drop: number, hasTab: boolean, width: number, via: Detour[] = []) => {
    const tip = { x: to.x, y: hasTab ? to.y - drop : to.y }
    const end = { x: to.x, y: tip.y - (width * ARROW.length) / 2 }
    const top = to.y - drop
    // the last bend starts under the last row the line went round
    const start = via.length > 0 ? via[via.length - 1].bottom : from.y
    // never more than half of the way down: the line needs room to bend
    const turn = Math.min(end.y, Math.max(top - width * (ARROW.length + ARROW.lead), (start + top) / 2))
    const path = routeCall(from, end, end.y - turn, via)
    return { tip, turn, path: from.rod ? path.replace('M', `M ${fix(from.x)} ${fix(from.y - from.rod)} L`) : path }
}

// The head of the arrow a call's line ends in: it points down at `tip`. `size` is the width of the line.
export const routeArrowHead = (tip: Point, size: number) => {
    const half = size * ARROW.half
    const top = tip.y - size * ARROW.length
    return `M ${fix(tip.x)} ${fix(tip.y)} L ${fix(tip.x - half)} ${fix(top)} L ${fix(tip.x + half)} ${fix(top)} Z`
}

// A value is thrown from one place to another: it rises, crosses over, and drops in. `scale` is
// how big the card is drawn, so that a throw looks the same on a small card as on a big one.
export const routeThrow = (from: Point, to: Point, scale = 1) => {
    const lift = Math.min(64, 16 + (Math.hypot(to.x - from.x, to.y - from.y) / scale) * 0.1) * scale
    return `M ${fix(from.x)} ${fix(from.y)} Q ${fix((from.x + to.x) / 2)} ${fix(Math.min(from.y, to.y) - lift)} ${fix(to.x)} ${fix(to.y)}`
}

const getPathLength = (dots: Dot[]) =>
    dots.slice(1).reduce((sum, dot, index) => sum + Math.hypot(dot[0] - dots[index][0], dot[1] - dots[index][1]), 0)

// Draws a path through the dots as an SVG path, with its corners rounded.
const toRoundedPath = (dots: Dot[], radius = 10) => {
    if (dots.length < 2) return ''
    const round = (value: number) => Math.round(value * 10) / 10
    let path = `M ${round(dots[0][0])} ${round(dots[0][1])}`
    for (let index = 1; index < dots.length - 1; index++) {
        const [before, corner, after] = [dots[index - 1], dots[index], dots[index + 1]]
        const into = getPathLength([before, corner])
        const out = getPathLength([corner, after])
        const cut = Math.min(radius, into / 2, out / 2)
        if (cut <= 0) continue
        const start = [corner[0] + ((before[0] - corner[0]) / into) * cut, corner[1] + ((before[1] - corner[1]) / into) * cut]
        const end = [corner[0] + ((after[0] - corner[0]) / out) * cut, corner[1] + ((after[1] - corner[1]) / out) * cut]
        path += ` L ${round(start[0])} ${round(start[1])} Q ${round(corner[0])} ${round(corner[1])} ${round(end[0])} ${round(end[1])}`
    }
    const last = dots[dots.length - 1]
    return `${path} L ${round(last[0])} ${round(last[1])}`
}
