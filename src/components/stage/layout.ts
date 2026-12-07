import { Anchor, HeapItem, Layer, MemoryCell, ObjectEntry, Sub } from '@/core/stepViews'

// Where everything sits in the 3D scene. No rendering here, only sizes and positions.
//
// Every layer is a slab lying flat. Slabs are stacked like stairs: each new slab sits on the one
// below, pushed back just enough to leave the front edge (the "lip") of the older slab in view.
// The lip carries the layer's name and its memory, so both stay visible while the layer waits.
//
// A slab has its own flat 2D space: u goes right, v goes from the back edge toward the viewer.

export const SLAB = {
    width: 12,
    lip: 1.05,
    thickness: 0.42,
    padX: 0.4,
}

const CODE = {
    maxFont: 0.42,
    minFont: 0.2,
    gutter: 1,
    padRight: 0.5,
    padTop: 0.34,
    padBottom: 0.3,
    pitch: 1.72,
    // Longer code shows this many lines at a time, around the line that is running.
    maxLines: 14,
}

// JetBrains Mono: every character is 0.6 of the font size wide.
export const CHAR_RATIO = 0.6
// A value tile is one character wider than its text, half on each side.
const TILE_PAD_COLS = 1

export const LIP_FONT = {
    title: 0.34,
    summary: 0.29,
    minSummary: 0.15,
    name: 0.26,
    value: 0.36,
    word: 0.22,
}

const MAX_TITLE_LENGTH = 20
const MAX_VALUE_LENGTH = 12

const BOX = {
    minWidth: 0.8,
    maxWidth: 2.3,
    depth: 0.66,
    labelGap: 0.14,
    gap: 0.42,
    // With many variables the boxes shrink, down to this much, and then the oldest are left out.
    minScale: 0.5,
}

export type Vec3 = [number, number, number]

export type Metrics = {
    font: number
    char: number
    pitch: number
}

export type Piece = {
    text: string
    range: [number, number]
    isValue: boolean
    inFocus: boolean
    // true when this piece is exactly the part in focus: the value that was just worked out
    isFresh: boolean
    ref?: number
}

export type Run = Piece & {
    line: number
    col: number
    cols: number
    // true when the text is the source code as written, so each character maps to one source position
    isVerbatim: boolean
}

export type Rect = { u: number, v: number, width: number }

export type CodeLayout = {
    runs: Run[]
    lineCount: number
    firstLineNumber: number
    hasLinesAbove: boolean
    hasLinesBelow: boolean
    depth: number
}

export type MemoryBox = {
    cell: MemoryCell
    text: string
    labelU: number
    boxU: number
    boxWidth: number
    boxDepth: number
    nameFont: number
    valueFont: number
}

export type SummaryLayout = {
    runs: Run[]
    u: number
    font: number
    char: number
}

export type LipLayout = {
    v: number
    title: string
    titleU: number
    afterTitleU: number
    // free room between the title and the memory boxes, for the status or the waiting line
    room: number
    boxes: MemoryBox[]
    // variables left out because the lip is full, and where to say so
    hiddenCount: number
    hiddenU: number
    summary: SummaryLayout | null
}

export type SlabLayout = {
    depth: number
    code: CodeLayout
    lip: LipLayout
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max)

// Long names and values are cut short so they fit on a slab.
export const shorten = (text: string, max: number) => text.length > max ? `${text.slice(0, max - 1)}…` : text

const isWithin = (start: number, end: number, focus: [number, number] | null) =>
    !!focus && start >= focus[0] && end <= focus[1]

export const getMetrics = (code: string): Metrics => {
    const longest = Math.max(1, ...code.split('\n').map(line => line.length))
    const usable = SLAB.width - CODE.gutter - CODE.padRight
    const font = clamp(usable / ((longest + 4) * CHAR_RATIO), CODE.minFont, CODE.maxFont)
    return { font, char: font * CHAR_RATIO, pitch: font * CODE.pitch }
}

// Splits the code into plain parts, parts that already have a value, and the part in focus.
export const toPieces = (code: string, range: [number, number], subs: Sub[], focus: [number, number] | null): Piece[] => {
    const pieces: Piece[] = []
    const sorted = subs
        .filter(sub => sub.range[0] >= range[0] && sub.range[1] <= range[1])
        .sort((a, b) => a.range[0] - b.range[0])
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
                ref: sub.ref,
            })
            cursor = sub.range[1]
            continue
        }
        const stops = [range[1], sub?.range[0] ?? range[1]]
        if (focus && focus[0] > cursor) stops.push(focus[0])
        if (focus && focus[1] > cursor) stops.push(focus[1])
        const next = Math.min(...stops)
        pieces.push({ text: code.slice(cursor, next), range: [cursor, next], isValue: false, inFocus: isWithin(cursor, next, focus), isFresh: false })
        cursor = next
    }
    return pieces
}

// Gives every piece a line and a column. Value tiles take the room of their text plus padding.
const placePieces = (pieces: Piece[], isSingleLine: boolean): Run[] => {
    const runs: Run[] = []
    let line = 0
    let col = 0

    for (const piece of pieces) {
        if (piece.isValue) {
            const cols = piece.text.length + TILE_PAD_COLS
            runs.push({ ...piece, line, col, cols, isVerbatim: false })
            col += cols
            continue
        }
        if (isSingleLine) {
            const text = piece.text.replace(/\s+/g, ' ')
            const trimmed = col === 0 ? text.trimStart() : text
            if (trimmed) runs.push({ ...piece, text: trimmed, line, col, cols: trimmed.length, isVerbatim: trimmed === piece.text })
            col += trimmed.length
            continue
        }
        let offset = 0
        piece.text.split('\n').forEach((segment, index) => {
            if (index > 0) {
                line++
                col = 0
                offset++
            }
            const start = piece.range[0] + offset
            if (segment) {
                runs.push({ ...piece, text: segment, range: [start, start + segment.length], line, col, cols: segment.length, isVerbatim: true })
            }
            col += segment.length
            offset += segment.length
        })
    }
    return runs
}

const countLines = (code: string, range: [number, number]) => code.slice(range[0], range[1]).split('\n').length

const getCodeDepth = (lineCount: number, metrics: Metrics) => CODE.padTop + lineCount * metrics.pitch + CODE.padBottom

// How deep (front to back) the slab for this code is. It depends only on the code as written,
// so a slab keeps its size while values replace parts of the code.
export const getSlabDepth = (code: string, codeRange: [number, number], metrics: Metrics) =>
    getCodeDepth(Math.min(countLines(code, codeRange), CODE.maxLines), metrics) + SLAB.lip

const layoutCode = (layer: Layer, code: string, metrics: Metrics): CodeLayout => {
    const allRuns = placePieces(toPieces(code, layer.codeRange, layer.subs, layer.focus), false)
    const totalLines = countLines(code, layer.codeRange)
    const lineCount = Math.min(totalLines, CODE.maxLines)

    // Long code is shown one page at a time: the page that holds the line in focus.
    const focusLine = allRuns.find(run => run.inFocus)?.line ?? 0
    const page = CODE.maxLines - 2
    const firstLine = clamp(Math.floor(focusLine / page) * page, 0, totalLines - lineCount)
    const runs = allRuns
        .filter(run => run.line >= firstLine && run.line < firstLine + lineCount)
        .map(run => ({ ...run, line: run.line - firstLine }))

    return {
        runs,
        lineCount,
        firstLineNumber: code.slice(0, layer.codeRange[0]).split('\n').length + firstLine,
        hasLinesAbove: firstLine > 0,
        hasLinesBelow: firstLine + lineCount < totalLines,
        depth: getCodeDepth(lineCount, metrics),
    }
}

// The size a variable wants on the lip: its name, then a box wide enough for its value.
const measureCell = (cell: MemoryCell) => {
    const isWord = cell.kind === 'function' || cell.kind === 'object'
    const font = isWord ? LIP_FONT.word : LIP_FONT.value
    const text = shorten(cell.value, MAX_VALUE_LENGTH)
    const boxWidth = clamp((text.length + 1.4) * font * CHAR_RATIO, BOX.minWidth, BOX.maxWidth)
    const valueFont = Math.min(font, (boxWidth - 0.2) / (Math.max(text.length, 1) * CHAR_RATIO))
    const labelWidth = cell.name.length * LIP_FONT.name * CHAR_RATIO
    return { cell, text, boxWidth, valueFont, labelWidth, width: labelWidth + BOX.labelGap + boxWidth }
}

const layoutLip = (layer: Layer, code: string, depth: number): LipLayout => {
    const title = shorten(layer.title, MAX_TITLE_LENGTH)
    const titleU = SLAB.padX
    const afterTitleU = titleU + title.length * LIP_FONT.title * CHAR_RATIO + 0.5

    // Memory boxes are packed against the right edge, in the order the variables were made.
    // If they don't fit they shrink; if that is not enough, the oldest ones are left out.
    const available = SLAB.width - SLAB.padX - afterTitleU - 0.3
    const getNeeded = (cells: ReturnType<typeof measureCell>[]) =>
        cells.reduce((total, cell) => total + cell.width, 0) + Math.max(cells.length - 1, 0) * BOX.gap
    let measured = layer.memory.map(measureCell)
    while (measured.length > 1 && getNeeded(measured) * BOX.minScale > available) measured = measured.slice(1)
    const scale = clamp(available / Math.max(getNeeded(measured), 0.001), BOX.minScale, 1)

    const boxes: MemoryBox[] = []
    let right = SLAB.width - SLAB.padX
    for (const { cell, text, boxWidth, valueFont, labelWidth } of [...measured].reverse()) {
        const boxU = right - boxWidth * scale
        const labelU = boxU - (BOX.labelGap + labelWidth) * scale
        boxes.unshift({
            cell,
            text,
            labelU,
            boxU,
            boxWidth: boxWidth * scale,
            boxDepth: BOX.depth * Math.max(scale, 0.7),
            nameFont: LIP_FONT.name * scale,
            valueFont: valueFont * scale,
        })
        right = labelU - BOX.gap * scale
    }
    const hiddenCount = layer.memory.length - measured.length
    const room = right - afterTitleU - (hiddenCount > 0 ? 0.6 : 0)

    let summary: SummaryLayout | null = null
    if (layer.status === 'waiting' && layer.lineRange) {
        const runs = placePieces(toPieces(code, layer.lineRange, layer.subs, layer.focus), true)
        const cols = runs.reduce((total, run) => Math.max(total, run.col + run.cols), 0)
        const font = Math.min(LIP_FONT.summary, room / (Math.max(cols, 1) * CHAR_RATIO))
        if (font >= LIP_FONT.minSummary) summary = { runs, u: afterTitleU, font, char: font * CHAR_RATIO }
    }

    return { v: depth - SLAB.lip / 2, title, titleU, afterTitleU, room, boxes, hiddenCount, hiddenU: right, summary }
}

export const layoutSlab = (layer: Layer, code: string, metrics: Metrics): SlabLayout => {
    const codeLayout = layoutCode(layer, code, metrics)
    const depth = codeLayout.depth + SLAB.lip
    return { depth, code: codeLayout, lip: layoutLip(layer, code, depth) }
}

export const CODE_GUTTER = CODE.gutter
export const CODE_PAD_TOP = CODE.padTop

export const getRunRect = (run: Run, metrics: Metrics): Rect => ({
    u: CODE.gutter + run.col * metrics.char,
    v: CODE.padTop + (run.line + 0.5) * metrics.pitch,
    width: run.cols * metrics.char,
})

export const getSummaryRunRect = (run: Run, lip: LipLayout): Rect => ({
    u: (lip.summary?.u ?? 0) + run.col * (lip.summary?.char ?? 0),
    v: lip.v,
    width: run.cols * (lip.summary?.char ?? 0),
})

// The part of the code that is in focus, one rectangle per line, without the spaces around it.
export const getFocusRects = (runs: Run[], toRect: (run: Run) => Rect): Rect[] => {
    const byLine = new Map<number, { start: number, end: number, sample: Run }>()
    for (const run of runs) {
        if (!run.inFocus) continue
        const lead = run.isValue ? 0 : run.text.length - run.text.trimStart().length
        const tail = run.isValue ? 0 : run.text.length - run.text.trimEnd().length
        if (!run.isValue && !run.text.trim()) continue
        const start = run.col + lead
        const end = run.col + run.cols - tail
        const current = byLine.get(run.line)
        byLine.set(run.line, current
            ? { start: Math.min(current.start, start), end: Math.max(current.end, end), sample: current.sample }
            : { start, end, sample: run })
    }
    return [...byLine.values()].map(({ start, end, sample }) => {
        const rect = toRect({ ...sample, col: start, cols: end - start })
        return rect
    })
}

// Where the slab of the layer at `depth` sits: the back left corner of its top face.
export const getSlabOrigin = (depth: number, slabDepth: number): Vec3 => [
    -SLAB.width / 2,
    depth * SLAB.thickness,
    -depth * SLAB.lip - slabDepth,
]

export const toWorld = (depth: number, slabDepth: number, u: number, v: number, height = 0): Vec3 => {
    const [x, y, z] = getSlabOrigin(depth, slabDepth)
    return [x + u, y + height, z + v]
}

const centerOf = (rects: Rect[]): { u: number, v: number } | null => {
    if (rects.length === 0) return null
    const left = Math.min(...rects.map(rect => rect.u))
    const right = Math.max(...rects.map(rect => rect.u + rect.width))
    const top = Math.min(...rects.map(rect => rect.v))
    const bottom = Math.max(...rects.map(rect => rect.v))
    return { u: (left + right) / 2, v: (top + bottom) / 2 }
}

// The rectangles that show the source `range`, among placed runs.
const getRangeRects = (runs: Run[], range: [number, number], toRect: (run: Run) => Rect): Rect[] => {
    const rects: Rect[] = []
    for (const run of runs) {
        const start = Math.max(run.range[0], range[0])
        const end = Math.min(run.range[1], range[1])
        if (start >= end) continue
        if (!run.isVerbatim) {
            rects.push(toRect(run))
            continue
        }
        rects.push(toRect({ ...run, col: run.col + (start - run.range[0]), cols: end - start }))
    }
    return rects
}

// The spot on a slab (in its flat space) that an anchor points at, or null if it isn't shown.
export const resolveAnchor = (anchor: Anchor, layout: SlabLayout, metrics: Metrics): { u: number, v: number } | null => {
    if (anchor.place === 'memory') {
        // The newest variable with this name: an inner one hides an outer one.
        const box = [...layout.lip.boxes].reverse().find(item => item.cell.name === anchor.name)
        return box ? { u: box.boxU + box.boxWidth / 2, v: layout.lip.v } : null
    }
    if (anchor.place === 'summary') {
        if (!layout.lip.summary) return { u: layout.lip.afterTitleU, v: layout.lip.v }
        return centerOf(getRangeRects(layout.lip.summary.runs, anchor.range, run => getSummaryRunRect(run, layout.lip)))
            ?? { u: layout.lip.afterTitleU, v: layout.lip.v }
    }
    return centerOf(getRangeRects(layout.code.runs, anchor.range, run => getRunRect(run, metrics)))
}

// The plain text of each line, with empty room left where value tiles go.
export const getLineTexts = (runs: Run[], lineCount: number): string[] => {
    const lines: string[] = Array.from({ length: lineCount }, () => '')
    for (const run of runs) {
        const padded = lines[run.line].padEnd(run.col, ' ')
        lines[run.line] = padded + (run.isValue ? ' '.repeat(run.cols) : run.text)
    }
    return lines
}

// How far the stack reaches when `layers` are stacked: used to aim the camera.
export const getStackBounds = (layers: { depth: number, slabDepth: number }[]) => {
    const back = Math.max(0, ...layers.map(layer => layer.depth * SLAB.lip + layer.slabDepth))
    const top = Math.max(0, ...layers.map(layer => layer.depth * SLAB.thickness))
    return {
        min: [-SLAB.width / 2, -SLAB.thickness, -back] as Vec3,
        max: [SLAB.width / 2, top, 0] as Vec3,
    }
}

// ----- Objects and arrays -----
// They belong to no single layer, so they lie on the floor beside the stack, one card each.

const CARD = {
    width: 4.6,
    thickness: 0.2,
    gap: 0.45,
    aisle: 1.1,
    header: 0.62,
    row: 0.66,
    padBottom: 0.16,
    padX: 0.26,
    keyFont: 0.24,
    valueFont: 0.26,
    wordFont: 0.2,
}

export const CARD_STYLE = CARD

export type CardRow = {
    entry: ObjectEntry
    v: number
    boxU: number
    boxWidth: number
    valueFont: number
    text: string
}

export type ObjectCard = {
    item: HeapItem
    origin: Vec3
    depth: number
    rows: CardRow[]
}

const layoutCardRows = (item: HeapItem, heapKinds: Map<number, HeapItem['kind']>): CardRow[] =>
    item.entries.map((entry, position) => {
        const text = entry.ref !== undefined ? (heapKinds.get(entry.ref) ?? 'object') : entry.value
        const isWord = entry.ref !== undefined || entry.value === 'function'
        const font = isWord ? CARD.wordFont : CARD.valueFont
        const keyWidth = entry.key.length * CARD.keyFont * CHAR_RATIO
        const maxWidth = CARD.width - CARD.padX * 2 - keyWidth - 0.3
        const boxWidth = clamp((text.length + 1.4) * font * CHAR_RATIO, 0.7, Math.max(maxWidth, 0.7))
        return {
            entry,
            text,
            v: CARD.header + (position + 0.5) * CARD.row,
            boxU: CARD.width - CARD.padX - boxWidth,
            boxWidth,
            valueFont: Math.min(font, (boxWidth - 0.2) / (Math.max(text.length, 1) * CHAR_RATIO)),
        }
    })

// Cards fill a column from the back toward the viewer, then start a new column further right.
// So they read like a page: first made at the top left.
export const layoutObjects = (objects: HeapItem[], columnDepth: number): ObjectCard[] => {
    const heapKinds = new Map(objects.map(item => [item.ref, item.kind]))
    const cards: ObjectCard[] = []
    let column = 0
    let used = 0

    for (const item of objects) {
        const rows = layoutCardRows(item, heapKinds)
        const depth = CARD.header + Math.max(rows.length, 1) * CARD.row + CARD.padBottom
        if (used > 0 && used + depth > columnDepth) {
            column++
            used = 0
        }
        const x = SLAB.width / 2 + CARD.aisle + column * (CARD.width + CARD.gap)
        cards.push({ item, origin: [x, -SLAB.thickness + CARD.thickness, -columnDepth + used], depth, rows })
        used += depth + CARD.gap
    }
    return cards
}

export const getObjectsBounds = (cards: ObjectCard[]) => {
    if (cards.length === 0) return null
    return {
        min: [SLAB.width / 2, -SLAB.thickness, Math.min(...cards.map(card => card.origin[2]))] as Vec3,
        max: [Math.max(...cards.map(card => card.origin[0] + CARD.width)), 0, Math.max(...cards.map(card => card.origin[2] + card.depth))] as Vec3,
    }
}

export const mergeBounds = (a: { min: Vec3, max: Vec3 }, b: { min: Vec3, max: Vec3 } | null) => {
    if (!b) return a
    return {
        min: a.min.map((value, axis) => Math.min(value, b.min[axis])) as Vec3,
        max: a.max.map((value, axis) => Math.max(value, b.max[axis])) as Vec3,
    }
}
