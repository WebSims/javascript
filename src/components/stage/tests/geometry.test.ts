import { describe, expect, it } from 'vitest'
import { buildStepViews, createStepViews, HeapItem, StepView } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import {
    CODE,
    CallPlace,
    MEMORY,
    SHELF,
    TREE,
    countLines,
    fitCamera,
    fitValue,
    getCardHeight,
    getMemoryDrop,
    getNarrowRows,
    getNarrowRowsIn,
    getFocusRect,
    getMetrics,
    getObjectHeight,
    getShelfSize,
    layoutShelf,
    layoutCalls,
    findDetours,
    moveCamera,
    getRestLine, pageLines,
    routeAnswer,
    ARROW,
    routeArrowHead,
    routeCall,
    routeCallLine,
    routeThrow,
    routeWire,
    toLines,
    toPieces,
    toSummary,
    uniteRects,
    zoomCamera,
} from '@/components/stage/geometry'

const FIBONACCI = `function fib(n) {
  if (n <= 1) {
    return n
  }
  return fib(n - 1) + fib(n - 2)
}

let result = fib(4)
`

const views = buildStepViews(runEngine(FIBONACCI), FIBONACCI)
const metrics = getMetrics(FIBONACCI, false)
const margins = { x: 20, top: 40, bottom: 20 }

const findView = (sentence: string): StepView => {
    const view = views.find(item => item.sentence === sentence)
    if (!view) throw new Error(`No step says: ${sentence}`)
    return view
}

const topOf = (view: StepView) => view.layers[view.layers.length - 1]

const textOf = (view: StepView, layerIndex: number) => {
    const layer = view.layers[layerIndex]
    return toLines(FIBONACCI, toPieces(FIBONACCI, layer.codeRange, layer.subs, layer.focus))
        .map(line => line.pieces.map(piece => piece.text).join(''))
}

describe('the size of the code and the cards', () => {
    it('uses the biggest font when the code is short, and a smaller one for long lines', () => {
        expect(metrics.font).toBe(CODE.maxFont)
        const long = getMetrics(`const total = ${'a + '.repeat(40)}b`, false)
        expect(long.font).toBeLessThan(CODE.maxFont)
        expect(long.font).toBeGreaterThanOrEqual(CODE.minFont)
    })

    it('makes the card narrower on a narrow screen, where memory goes under the code', () => {
        const narrow = getMetrics(FIBONACCI, true)
        expect(narrow.cardWidth).toBeLessThan(metrics.cardWidth)
        expect(getCardHeight(6, 1, narrow)).toBe(getCardHeight(6, 1, metrics) + MEMORY.gap + MEMORY.narrowHeight)
    })

    it('gives memory a second row on a narrow screen when the call holds more than two variables', () => {
        const narrow = getMetrics(FIBONACCI, true)
        expect(getNarrowRows(2)).toBe(1)
        expect(getNarrowRows(3)).toBe(2)
        expect(getNarrowRows(30)).toBe(2)
        expect(getCardHeight(6, 2, narrow)).toBe(getCardHeight(6, 1, narrow))
        expect(getCardHeight(6, 3, narrow) - getCardHeight(6, 2, narrow)).toBe(MEMORY.narrowRow)
        expect(getMemoryDrop(true, 3) - getMemoryDrop(true)).toBe(MEMORY.narrowRow)
        expect(getNarrowRowsIn(getCardHeight(6, 2, narrow), 6, narrow)).toBe(1)
        expect(getNarrowRowsIn(getCardHeight(6, 5, narrow), 6, narrow)).toBe(2)
        // a card with no room for memory at all
        expect(getNarrowRowsIn(getCardHeight(6, 0, narrow, false), 6, narrow)).toBe(1)
    })

    it('makes a card as tall as its code, or as its memory when that needs more room', () => {
        expect(getCardHeight(8, 2, metrics) - getCardHeight(6, 2, metrics)).toBe(2 * metrics.line)
        expect(getCardHeight(1, 6, metrics)).toBeGreaterThan(getCardHeight(1, 1, metrics))
        expect(getCardHeight(1, 40, metrics)).toBe(getCardHeight(1, MEMORY.maxRows, metrics))
    })
})

describe('the code on a card', () => {
    it('shows the code as written before anything has a value', () => {
        const view = findView('fib(4) gets its own memory: n = 4.')
        expect(textOf(view, 1)).toEqual(FIBONACCI.split('\n').slice(0, 6))
    })

    it('replaces parts of a line with their values, in place', () => {
        const view = findView('4 - 1 is 3.')
        expect(textOf(view, 1)[4]).toBe('  return fib(3) + fib(n - 2)')
        const pieces = toPieces(FIBONACCI, topOf(view).codeRange, topOf(view).subs, topOf(view).focus)
        expect(pieces.find(piece => piece.isValue)).toMatchObject({ text: '3', isFresh: true, inFocus: true })
    })

    it('numbers the lines as in the whole program', () => {
        const view = findView('fib(4) gets its own memory: n = 4.')
        const main = view.layers[0]
        const lines = toLines(FIBONACCI, toPieces(FIBONACCI, main.codeRange, main.subs, main.focus))
        expect(lines.map(line => line.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
        expect(countLines(FIBONACCI, main.codeRange)).toBe(8)
    })

    it('gives a part its own piece when a value flies to or from it', () => {
        const view = findView('fib(4) gets its own memory: n = 4.')
        const main = view.layers[0]
        const start = FIBONACCI.indexOf('fib(4)') + 4
        const pieces = toPieces(FIBONACCI, main.codeRange, main.subs, main.focus, [[start, start + 1]])
        expect(pieces.find(piece => piece.range[0] === start)).toMatchObject({ text: '4', range: [start, start + 1], inFocus: true })
    })

    it('lets an outer value hide the values inside it', () => {
        const code = 'let a = add(1 + 2)'
        const pieces = toPieces(code, [0, code.length], [
            { range: [12, 17], text: '3', type: 'number' },
            { range: [8, 18], text: '9', type: 'number' },
        ], null)
        expect(pieces.map(piece => piece.text)).toEqual(['let a = ', '9'])
    })

    it('cuts long numbers and text short, but never a value that is one word', () => {
        expect(fitValue({ text: '"a long sentence"', type: 'string' }, 8)).toBe('"a long…')
        expect(fitValue({ text: 'function', type: 'function' }, 4)).toBe('function')
        expect(fitValue({ text: 'object', type: 'object', ref: 2 }, 4)).toBe('object')
        expect(fitValue({ text: 'undefined', type: 'undefined' }, 8)).toBe('undefined')
    })

    it('keeps the indent of a line out of a focus that runs over several lines', () => {
        const code = 'if (a) {\n    b\n\n    c\n}'
        const lines = toLines(code, toPieces(code, [0, code.length], [], [7, code.length]))
        expect(lines.map(line => line.pieces.filter(piece => piece.inFocus).map(piece => piece.text))).toEqual([['{'], ['b'], [], ['c'], ['}']])
        expect(lines[1].pieces[0]).toMatchObject({ text: '    ', range: [9, 13], inFocus: false })
        expect(lines.map(line => line.pieces.map(piece => piece.text).join(''))).toEqual(code.split('\n'))
    })

    it('shows long code one page at a time, on the page with the line in focus', () => {
        const code = Array.from({ length: 30 }, (_, index) => `let v${index} = ${index}`).join('\n')
        const focusStart = code.indexOf('let v20')
        const lines = toLines(code, toPieces(code, [0, code.length], [], [focusStart, focusStart + 12]))
        const page = pageLines(lines)
        expect(page.lines).toHaveLength(CODE.maxLines)
        expect(page.lines.some(line => line.pieces.some(piece => piece.inFocus))).toBe(true)
        expect(page.hasLinesAbove).toBe(true)
        expect(page.hasLinesBelow).toBe(true)
    })

    it('keeps the page of the last line that ran when nothing is in focus', () => {
        const code = Array.from({ length: 30 }, (_, index) => `let v${index} = ${index}`).join('\n')
        const lines = toLines(code, toPieces(code, [0, code.length], [], null))
        const last = code.indexOf('let v29')
        const rest = getRestLine(code, { codeRange: [0, code.length], lineRange: [last, code.length] })
        expect(rest).toBe(29)
        const page = pageLines(lines, rest)
        expect(page.lines[page.lines.length - 1].pieces.map(piece => piece.text).join('')).toBe('let v29 = 29')
        expect(page.hasLinesBelow).toBe(false)
        // a card that has run no line yet shows the first page
        expect(pageLines(lines, getRestLine(code, { codeRange: [0, code.length], lineRange: null })).hasLinesAbove).toBe(false)
    })
})

describe('the tab of a waiting call', () => {
    it('shows the line the layer stopped on, with the call it waits for in focus', () => {
        const view = findView('fib(3) gets its own memory: n = 3. fib(4) keeps its own n.')
        const summary = toSummary(FIBONACCI, view.layers[1])
        expect(summary.map(piece => piece.text).join('')).toBe('return fib(3) + fib(n - 2)')
        expect(summary.filter(piece => piece.inFocus).map(piece => piece.text).join('')).toBe('fib(3)')
    })
})

describe('the calls on the canvas', () => {
    const { tree } = createStepViews(runEngine(FIBONACCI), FIBONACCI)
    const rootId = tree.rootId as number
    const size = { width: metrics.cardWidth, height: 400 }
    const places = layoutCalls(rootId, id => tree.calls.get(id)?.children ?? [], () => size)
    const byTitle = (title: string) => [...tree.calls.values()].filter(call => call.title === title).map(call => places.get(call.id) as CallPlace)

    it('gives every call of the run a place', () => {
        expect(places.size).toBe(tree.calls.size)
        expect(places.get(rootId)?.card).toEqual({ x: expect.any(Number), y: 0, scale: 1 })
    })

    it('draws a call smaller than its caller, and puts it under its caller', () => {
        const main = places.get(rootId) as CallPlace
        const [fib4] = byTitle('fib(4)')
        const [fib3] = byTitle('fib(3)')
        expect(fib4.card.scale).toBeCloseTo(TREE.shrink)
        expect(fib3.card.scale).toBeCloseTo(TREE.shrink ** 2)
        // under the caller's card, with room for the line between them and for the tab
        expect(fib4.card.y).toBeCloseTo(main.card.y + size.height + TREE.drop + TREE.tab * TREE.shrink)
    })

    it('puts the calls one caller made side by side, in the order it made them', () => {
        const [fib3] = byTitle('fib(3)')
        // fib(2) is called twice: first by fib(3), then by fib(4).
        const [underFib3, underFib4] = byTitle('fib(2)')
        expect(underFib3.card.scale).toBeCloseTo(TREE.shrink ** 3)
        expect(underFib4.card.scale).toBeCloseTo(TREE.shrink ** 2)
        expect(underFib4.card.y).toBeCloseTo(fib3.card.y)
        expect(underFib4.card.x).toBeGreaterThan(fib3.card.x + size.width * fib3.card.scale)
    })

    it('keeps every call inside the room of its caller', () => {
        for (const call of tree.calls.values()) {
            if (call.parentId === null) continue
            const own = (places.get(call.id) as CallPlace).box
            const outer = (places.get(call.parentId) as CallPlace).box
            expect(own.x).toBeGreaterThanOrEqual(outer.x - 0.001)
            expect(own.x + own.width).toBeLessThanOrEqual(outer.x + outer.width + 0.001)
            expect(own.y + own.height).toBeLessThanOrEqual(outer.y + outer.height + 0.001)
        }
    })

    it('starts a new row when one caller made many calls', () => {
        const children = Array.from({ length: TREE.perRow + 1 }, (_, index) => index + 1)
        const rows = layoutCalls(0, id => id === 0 ? children : [], () => size)
        const first = rows.get(1) as CallPlace
        const last = rows.get(TREE.perRow + 1) as CallPlace
        expect(rows.get(TREE.perRow)?.card.y).toBeCloseTo(first.card.y)
        expect(last.card.y).toBeGreaterThan(first.card.y + size.height * TREE.shrink)
    })
})

describe('the camera', () => {
    const stage = { width: 1400, height: 800 }

    it('shows a call with the tab of its caller above and the top of its calls below', () => {
        const place = { x: 100, y: 200, scale: 0.5 }
        const size = { width: 800, height: 400 }
        const alone = getFocusRect(place, size, false, false)
        const between = getFocusRect(place, size, true, true)
        expect(alone.y).toBeLessThan(place.y)
        expect(between.y).toBeLessThan(alone.y)
        expect(between.y + between.height).toBeGreaterThan(alone.y + alone.height)
        expect(alone.width).toBeGreaterThan(size.width * place.scale)
    })

    it('fits a part of the canvas into the free part of the screen', () => {
        const rect = { x: 0, y: 0, width: 700, height: 370 }
        const camera = fitCamera(rect, stage, margins, 10)
        expect(camera.zoom).toBeCloseTo(Math.min((1400 - 40) / 700, (800 - 60) / 370))
        expect(camera.x).toBeCloseTo(350)
        // The free part starts lower than the screen does, so the canvas is shown a little lower.
        expect(camera.y).toBeLessThan(185)
    })

    it('keeps the right side of the screen free for a list that stands there', () => {
        const rect = { x: 0, y: 0, width: 700, height: 100 }
        const camera = fitCamera(rect, stage, { ...margins, right: 260 }, 10)
        expect(camera.zoom).toBeCloseTo((1400 - 40 - 260) / 700)
        // The rect is shown left of the middle of the screen: its right edge ends where the list starts.
        const rightEdge = stage.width / 2 + (rect.width - camera.x) * camera.zoom
        expect(rightEdge).toBeCloseTo(1400 - 20 - 260)
    })

    it('never zooms in further than allowed', () => {
        expect(fitCamera({ x: 0, y: 0, width: 10, height: 10 }, stage, margins, 1.5).zoom).toBe(1.5)
    })

    it('flies by zooming around one fixed point of the screen', () => {
        const from = { x: 0, y: 0, zoom: 1 }
        const to = { x: 300, y: 100, zoom: 4 }
        expect(moveCamera(from, to, 0)).toEqual(from)
        expect(moveCamera(from, to, 1)).toEqual(to)
        const middle = moveCamera(from, to, 0.5)
        expect(middle.zoom).toBeCloseTo(2)
        // The canvas point that stays put on the screen is the same during the whole flight.
        const fixed = { x: (to.x - from.x / 4) / (1 - 1 / 4), y: (to.y - from.y / 4) / (1 - 1 / 4) }
        const onScreen = (camera: typeof from) => (fixed.x - camera.x) * camera.zoom
        expect(onScreen(middle)).toBeCloseTo(onScreen(from))
        expect(onScreen(to)).toBeCloseTo(onScreen(from))
    })

    it('moves straight when the zoom stays the same', () => {
        expect(moveCamera({ x: 0, y: 0, zoom: 2 }, { x: 100, y: 40, zoom: 2 }, 0.25)).toEqual({ x: 25, y: 10, zoom: 2 })
    })

    it('zooms around the point under the pointer', () => {
        const camera = { x: 50, y: 50, zoom: 1 }
        const point = { x: 200, y: -100 }
        const zoomed = zoomCamera(camera, point, 2)
        const under = (view: typeof camera) => ({ x: view.x + point.x / view.zoom, y: view.y + point.y / view.zoom })
        expect(under(zoomed)).toEqual(under(camera))
    })

    it('finds the room that holds several parts of the canvas', () => {
        expect(uniteRects([{ x: 0, y: 0, width: 10, height: 10 }, { x: 30, y: -5, width: 10, height: 10 }])).toEqual({ x: 0, y: -5, width: 40, height: 15 })
    })
})

describe('the objects on the canvas', () => {
    const toObject = (ref: number, entryCount: number): HeapItem => ({
        ref,
        type: 'object',
        entries: Array.from({ length: entryCount }, (_, index) => ({ key: `k${index}`, text: String(index), type: 'number' as const, changed: false })),
    })

    it('gives the objects one column, with room for the wires at their right', () => {
        const objects = [toObject(1, 2), toObject(2, 3)]
        const size = getShelfSize(2, 5)
        expect(size.width).toBe(SHELF.width + SHELF.arcs)
        expect(size.height).toBe(getObjectHeight(objects[0]) + SHELF.between + getObjectHeight(objects[1]))
    })

    it('gives every entry of an object its own row', () => {
        expect(getObjectHeight(toObject(1, 3)) - getObjectHeight(toObject(1, 2))).toBe(SHELF.row)
        expect(getObjectHeight(toObject(1, 0))).toBe(getObjectHeight(toObject(1, 1)))
    })

    it('needs no room when there are no objects', () => {
        expect(getShelfSize(0, 0)).toEqual({ width: 0, height: 0 })
    })

    it('has room for every object where the shelf puts it', () => {
        const objects = [toObject(1, 2), toObject(2, 0), toObject(3, 5)]
        const last = layoutShelf(objects)[2]
        // an object with nothing in it still has one row
        expect(getShelfSize(3, 2 + 1 + 5).height).toBe(last.y + last.height)
    })
})

describe('the wire from a link to its object', () => {
    const object = { x: 500, y: 100, width: SHELF.width, height: 120 }
    const numbers = (path: string) => (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)
    const xs = (path: string) => numbers(path).filter((_, position) => position % 2 === 0)

    it('crosses the gap from a variable beside the objects and comes in from the left', () => {
        const wire = routeWire({ x: 300, y: 200, width: 60, height: 24 }, object, { isFromObject: false, lane: 0, zoneTop: 60 })
        expect(wire.end).toEqual({ x: 500, y: 100 + SHELF.title / 2 })
        expect(wire.path.startsWith('M 360 212 C')).toBe(true)
        expect(Math.max(...xs(wire.path))).toBeLessThanOrEqual(500)
    })

    describe('beside the variables', () => {
        const boxes = [100, 160, 220].map(y => ({ x: 380, y, width: 80, height: 54 }))
        // the height at which the straight part of the wire goes past the boxes
        const passOf = (y: number) => {
            const { path } = routeWire({ x: 200, y: y - 10, width: 40, height: 20 }, object, { isFromObject: false, lane: 0, zoneTop: 60, beside: boxes })
            const [, x, height] = path.match(/L ([\d.]+) ([\d.]+)/) as RegExpMatchArray
            expect(Number(x)).toBeGreaterThan(460)
            return Number(height)
        }

        it('goes straight on when no box is at its height', () => {
            expect(passOf(300)).toBe(300)
            expect(passOf(157)).toBe(157)
        })

        it('takes the nearest gap between two boxes, or goes over or under them all', () => {
            expect(passOf(180)).toBe(157)
            expect(passOf(200)).toBe(217)
            expect(passOf(265)).toBe(278)
            expect(passOf(110)).toBe(96)
        })

        it('finds no gap where two boxes touch', () => {
            const touching = [{ x: 380, y: 100, width: 80, height: 60 }, { x: 380, y: 160, width: 80, height: 60 }]
            const { path } = routeWire({ x: 200, y: 160, width: 40, height: 20 }, object, { isFromObject: false, lane: 0, zoneTop: 60, beside: touching })
            expect(path).toContain(' 224 ')
        })
    })

    it('leaves its own box straight, before it bends', () => {
        const link = { x: 380, y: 100, width: 40, height: 20 }
        expect(routeWire(link, object, { isFromObject: false, lane: 0, zoneTop: 60, exit: 460 }).path.startsWith('M 420 110 L 460 110 C')).toBe(true)
        expect(routeWire({ ...link, x: 600 }, object, { isFromObject: true, lane: 0, zoneTop: 60, exit: 710 }).path.startsWith('M 640 110 L 710 110 C')).toBe(true)
    })

    it('bends around the right side between two objects, and never runs over them', () => {
        const link = { x: 560, y: 320, width: 40, height: 22 }
        const wire = routeWire(link, object, { isFromObject: true, lane: 0, zoneTop: 60 })
        expect(wire.end).toEqual({ x: 500 + SHELF.width, y: 100 + SHELF.title / 2 })
        const [, , firstBendX] = numbers(wire.path)
        expect(firstBendX).toBeGreaterThan(500 + SHELF.width)
        expect(firstBendX).toBeLessThanOrEqual(500 + SHELF.width + SHELF.arcs)
    })

    it('runs down a lane at the left when the variable is above the objects', () => {
        const link = { x: 600, y: 20, width: 60, height: 24 }
        const first = routeWire(link, object, { isFromObject: false, lane: 0, zoneTop: 60 })
        const second = routeWire(link, { ...object, y: 300 }, { isFromObject: false, lane: 1, zoneTop: 60 })
        expect(first.end.x).toBe(500)
        expect(Math.min(...xs(first.path))).toBeLessThan(500)
        // every object has its own lane, so two wires do not run on top of each other
        expect(Math.min(...xs(second.path))).toBe(Math.min(...xs(first.path)) - SHELF.lane)
        expect(Math.min(...xs(second.path))).toBeGreaterThan(500 - SHELF.indent)
    })

    it('goes around a variable of the row below, through the nearest gap', () => {
        const link = { x: 600, y: 20, width: 60, height: 20 }
        // two variables in the row under the link: the first one stands right under it
        const under = [{ x: 560, y: 46, width: 120, height: 28 }, { x: 688, y: 46, width: 90, height: 28 }]
        const straight = routeWire(link, object, { isFromObject: false, lane: 0, zoneTop: 120 })
        const around = routeWire(link, object, { isFromObject: false, lane: 0, zoneTop: 120, under })
        expect(around.end).toEqual(straight.end)
        expect(around.path).not.toBe(straight.path)
        // it starts under the link, turns over the row, and goes down in the gap between the two
        expect(around.path.startsWith('M 630 40')).toBe(true)
        const [, , ...rest] = numbers(around.path)
        const points = rest.reduce<[number, number][]>((list, value, index) => index % 2 === 0 ? [...list, [value, rest[index + 1]]] : list, [])
        const inRow = points.filter(([, y]) => y > 46 && y < 74)
        for (const [x] of inRow) expect(under.every(block => x <= block.x || x >= block.x + block.width)).toBe(true)
        expect(points.some(([x]) => x === 684)).toBe(true)
    })

    it('goes straight down when no variable is in its way', () => {
        const link = { x: 600, y: 20, width: 60, height: 20 }
        const aside = [{ x: 700, y: 46, width: 90, height: 28 }]
        expect(routeWire(link, object, { isFromObject: false, lane: 0, zoneTop: 120, under: aside }))
            .toEqual(routeWire(link, object, { isFromObject: false, lane: 0, zoneTop: 120 }))
    })

    it('leaves over the side of the box its link lies in, so it never crosses the name on the front', () => {
        const link = { x: 600, y: 20, width: 60, height: 20 }
        const { path } = routeWire(link, object, { isFromObject: false, lane: 0, zoneTop: 120, exit: 680 })
        expect(path.startsWith('M 660 30')).toBe(true)
        expect(Math.max(...xs(path))).toBe(680)
    })
})

describe('the ways values travel', () => {
    const numbers = (path: string) => (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number)

    it('joins a call to its card from straight above', () => {
        const [x, y, handleX, handleY, ...rest] = numbers(routeCall({ x: 100, y: 50 }, { x: 300, y: 150 }))
        expect([x, y, handleX]).toEqual([100, 50, 100])
        expect(handleY).toBeGreaterThan(50)
        const [lastX, lastY, endX, endY] = rest.slice(-4)
        expect([lastX, endX, endY]).toEqual([300, 300, 150])
        expect(lastY).toBeLessThan(150)
    })

    it('bends round, however far to the side it goes: a thick line has no kink', () => {
        for (const width of [0, 8, 60, 100, 900, -900]) {
            const [startX, startY, , , , , arcX, arcY, lineX, lineY, , , , , endX, endY] = numbers(routeCall({ x: 0, y: 0 }, { x: width, y: 100 }))
            expect([startX, startY, endX, endY]).toEqual([0, 0, width, 100])
            // the two arcs are the same, turned round
            expect(lineX).toBeCloseTo(width - arcX, 1)
            expect(lineY).toBeCloseTo(100 - arcY, 1)
            // the arc is a part of a circle that is 42 around, whatever the width
            expect(Math.hypot(42 - Math.abs(arcX), arcY)).toBeCloseTo(42, 1)
        }
    })

    it('brings the line of a call in straight where the tab of the card stands', () => {
        // the bend ends at the top of the tab, 30 above the card
        expect(routeCall({ x: 100, y: 50 }, { x: 300, y: 180 }, 30)).toBe(`${routeCall({ x: 100, y: 50 }, { x: 300, y: 150 })} L 300 180`)
    })

    it('brings the line of a call in straight above its arrow, and ends it inside the head', () => {
        const from = { x: 100, y: 50 }
        const to = { x: 300, y: 280 }
        const width = 5
        // the caller's line stands on the tab: the arrow points at the tab
        const onTab = routeCallLine(from, to, 30, true, width)
        expect(onTab.tip).toEqual({ x: 300, y: 250 })
        const [turnX, turnY, endX, endY] = numbers(onTab.path).slice(-4)
        // straight down for the length of the head and more
        expect([turnX, endX]).toEqual([300, 300])
        expect(turnY).toBe(onTab.turn)
        expect(endY - turnY).toBeGreaterThan(width * ARROW.length)
        // the line stops inside the head: the tip is the head's alone
        expect(endY).toBeLessThan(onTab.tip.y)
        expect(endY).toBeGreaterThan(onTab.tip.y - width * ARROW.length)
        // the tab is gone: the arrow drops onto the card, and the line with it
        const onCard = routeCallLine(from, to, 30, false, width)
        expect(onCard.tip).toEqual({ x: 300, y: 280 })
        expect(onCard.turn).toBe(onTab.turn)
        expect(numbers(onCard.path).slice(-1)[0]).toBe(endY + 30)
    })

    it('keeps half of a short way for the bend', () => {
        const short = routeCallLine({ x: 100, y: 200 }, { x: 300, y: 270 }, 30, true, 5)
        expect(short.turn).toBe(220)
    })

    it('brings the line of a call straight down over the rod of its caller, in one piece', () => {
        const to = { x: 300, y: 280 }
        const plain = routeCallLine({ x: 100, y: 50 }, to, 30, true, 5)
        const line = routeCallLine({ x: 100, y: 50, rod: 16 }, to, 30, true, 5)
        expect(line.path).toBe(plain.path.replace('M 100 50', 'M 100 34 L 100 50'))
        expect(line.path.match(/M/g)).toHaveLength(1)
        expect(line.turn).toBe(plain.turn)
    })

    it('ends the line of a call in an arrow head that points down at the card', () => {
        const [tipX, tipY, leftX, leftY, rightX, rightY] = numbers(routeArrowHead({ x: 300, y: 150 }, 5))
        expect([tipX, tipY]).toEqual([300, 150])
        expect(leftY).toBe(rightY)
        expect(leftY).toBeLessThan(tipY)
        // as far to the left as to the right, and wider than the line
        expect(tipX - leftX).toBe(rightX - tipX)
        expect(rightX - leftX).toBeGreaterThan(5)
    })

    // the points of a route, last one first
    const pointsBack = (path: string) => {
        const all = numbers(path)
        return Array.from({ length: all.length / 2 }, (_, index) => [all[index * 2], all[index * 2 + 1]]).reverse()
    }

    it('sends an answer up the very line of its call, round a corner without a kink', () => {
        const line = routeCall({ x: 100, y: 50 }, { x: 300, y: 150 })
        const path = routeAnswer({ x: 480, y: 200 }, { x: 300, y: 150 }, { x: 100, y: 50 }, { x: 100, y: 20 })
        // out along the top of its card, a quarter of a circle, and straight up to the bend
        expect(path.startsWith('M 480 200 L 340 200 C 317.91 200 300 182.09 300 160 L 300 150 C')).toBe(true)
        // then the line of the call, backward, and on to where that starts
        expect(pointsBack(path).slice(1, 9)).toEqual(pointsBack(line).reverse())
        expect(numbers(path).slice(-2)).toEqual([100, 20])
    })

    it('starts an answer beside the line with a corner as wide as there is room for', () => {
        const path = routeAnswer({ x: 310, y: 200 }, { x: 300, y: 150 }, { x: 100, y: 50 }, { x: 100, y: 20 })
        expect(path.startsWith('M 310 200 L 310 200 C 304.48 200 300 195.52 300 190 L 300 150')).toBe(true)
    })

    it('takes the line of a call straight down through the gaps on its way', () => {
        const via = [{ x: 200, top: 100, bottom: 160 }]
        // a bend to the gap, straight through it, and a bend to the card
        const [first, second] = [routeCall({ x: 100, y: 50 }, { x: 200, y: 100 }), routeCall({ x: 200, y: 160 }, { x: 300, y: 200 })]
        expect(routeCall({ x: 100, y: 50 }, { x: 300, y: 200 }, 0, via)).toBe(`${first} ${second.replace('M', 'L')}`)
        // the bend above the arrow has half of the way from the last gap, not from the caller
        expect(routeCallLine({ x: 100, y: 50 }, { x: 300, y: 230 }, 30, true, 5, via).turn).toBe(180)
    })

    it('sends an answer back up through the same gaps', () => {
        const via = [{ x: 200, top: 100, bottom: 160 }]
        const path = routeAnswer({ x: 380, y: 220 }, { x: 300, y: 200 }, { x: 100, y: 50 }, { x: 100, y: 20 }, via)
        const line = pointsBack(routeCall({ x: 100, y: 50 }, { x: 300, y: 200 }, 0, via)).reverse()
        expect(pointsBack(path).slice(1, 1 + line.length)).toEqual(line)
    })

    it('throws a value in an arc that rises above both ends', () => {
        const [, , , bendY] = numbers(routeThrow({ x: 0, y: 100 }, { x: 200, y: 140 }))
        expect(bendY).toBeLessThan(100)
    })

    it('throws just as high on a card that is drawn smaller', () => {
        const lift = (scale: number) => 100 * scale - numbers(routeThrow({ x: 0, y: 100 * scale }, { x: 300 * scale, y: 100 * scale }, scale))[3]
        expect(lift(0.5)).toBeCloseTo(lift(1) / 2)
    })
})

describe('the lines of calls that stand in rows', () => {
    // two rows of two cards, 100 wide, 40 apart: the gaps of the first row are at -20, 120 and 260
    const room = (id: number, x: number, y: number) => ({ id, x, y, width: 100, height: 60, to: x + 50 })
    const rows = [[room(1, 0, 0), room(2, 140, 0)], [room(3, 0, 100), room(4, 140, 100)]]

    it('leaves the lines to the first row alone', () => {
        const detours = findDetours(rows, 120, 40, 8)
        expect(detours.get(1)).toBeUndefined()
        expect(detours.get(2)).toBeUndefined()
    })

    it('sends a line to the second row through the gap nearest to its card', () => {
        const [left, right] = [findDetours(rows, 120, 40, 8).get(3), findDetours(rows, 120, 40, 8).get(4)]
        // both cards are as near to the middle gap as to an outer one: the caller's side wins,
        // and the two lines run side by side, the left card's on the left
        expect(left).toEqual([{ x: 116, top: 0, bottom: 60 }])
        expect(right).toEqual([{ x: 124, top: 0, bottom: 60 }])
    })

    it('uses an outer gap when the caller stands on that side', () => {
        expect(findDetours(rows, -100, 40, 8).get(3)).toEqual([{ x: -20, top: 0, bottom: 60 }])
    })

    it('goes round every row above', () => {
        const three = [...rows, [room(5, 0, 200)]]
        expect(findDetours(three, 120, 40, 8).get(5)?.map(part => [part.top, part.bottom])).toEqual([[0, 60], [100, 160]])
    })
})
