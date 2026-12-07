import { describe, expect, it } from 'vitest'
import { buildStepViews, HeapItem, StepView } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import {
    CODE,
    MEMORY,
    SHELF,
    STACK,
    centerStack,
    countLines,
    describeRange,
    fitValue,
    frameStage,
    getCardHeight,
    getCardPosition,
    getMetrics,
    getShelfSize,
    getSpacing,
    getTrailLength,
    getVisibleHeight,
    layoutShelf,
    pageLines,
    routeTrail,
    toLines,
    toPieces,
    toRoundedPath,
    toSummary,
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

    it('says what a part showed before, for the value that grows out of it', () => {
        const code = 'return fib(n - 1) + 2'
        const before = describeRange(code, [7, 17], [{ range: [11, 16], text: '3', type: 'number' }], metrics)
        expect(before.text).toBe('fib(3)')
        expect(before.width).toBeGreaterThan(5 * metrics.char)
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
})

describe('the header of a waiting layer', () => {
    it('shows the line the layer stopped on, with the call it waits for in focus', () => {
        const view = findView('fib(3) gets its own memory: n = 3.')
        const summary = toSummary(FIBONACCI, view.layers[1])
        expect(summary.map(piece => piece.text).join('')).toBe('return fib(3) + fib(n - 2)')
        expect(summary.filter(piece => piece.inFocus).map(piece => piece.text).join('')).toBe('fib(3)')
    })
})

describe('the stack of cards', () => {
    const frame = frameStage({ width: 1400, height: 800 }, { cardWidth: metrics.cardWidth, cardHeight: 400, maxLayers: 5, shelf: { width: 0, height: 0 } }, margins)
    const spacing = getSpacing(0)

    it('puts each older layer one step behind the one in front, and a little higher', () => {
        const front = getCardPosition(0, spacing, frame)
        const behind = getCardPosition(1, spacing, frame)
        expect(behind.x).toBe(front.x)
        expect(front.y - behind.y).toBe(STACK.rise)
        expect(front.z - behind.z).toBe(STACK.gap)
    })

    it('packs layers tightly once the stack is deeper than the view can show', () => {
        const last = getCardPosition(STACK.framed - 1, spacing, frame)
        const deeper = getCardPosition(STACK.framed, spacing, frame)
        expect(last.y - deeper.y).toBeCloseTo(STACK.rise * STACK.packed)
    })

    it('fans the layers out when the viewer turns the stack', () => {
        const turned = getSpacing(STACK.fanTurn)
        expect(turned.gap).toBe(STACK.fanGap)
        expect(turned.rise).toBe(STACK.fanRise)
        expect(getSpacing(-STACK.fanTurn / 2).gap).toBeGreaterThan(STACK.gap)
    })

    it('cuts a card behind the front one off at the bottom of the front card', () => {
        expect(getVisibleHeight(400, 300, 1, spacing)).toBe(300 + STACK.rise)
        expect(getVisibleHeight(200, 300, 1, spacing)).toBe(200)
    })

    it('fits the deepest stack inside the stage, in the middle', () => {
        expect(frame.height).toBe(400 + 4 * STACK.rise)
        expect(frame.height * frame.scale).toBeLessThanOrEqual(800 - margins.top - margins.bottom)
        expect(frame.left).toBe(-metrics.cardWidth / 2)
        expect(frame.top).toBe(-frame.height / 2 + 4 * STACK.rise)
    })

    it('keeps the layers that stand now in the middle', () => {
        const frame = frameStage({ width: 1400, height: 800 }, { cardWidth: metrics.cardWidth, cardHeight: 400, maxLayers: 5, shelf: { width: 0, height: 0 } }, margins)
        const spacing = getSpacing(0)
        // One layer: lifted by half of the room kept for the four layers to come.
        expect(centerStack(frame, 1, spacing)).toEqual({ lift: 2 * STACK.rise, pivot: 0 })
        // The deepest stack fills the room, so nothing moves.
        expect(centerStack(frame, 5, spacing)).toEqual({ lift: 0, pivot: 2 * STACK.gap })
        // The stack itself is then centered on the frame.
        const top = getCardPosition(2, spacing, frame).y - centerStack(frame, 3, spacing).lift
        const bottom = getCardPosition(0, spacing, frame).y + 400 - centerStack(frame, 3, spacing).lift
        expect(top + bottom).toBeCloseTo(0)
    })

    it('makes room for objects beside the cards', () => {
        const withShelf = frameStage({ width: 1400, height: 800 }, { cardWidth: metrics.cardWidth, cardHeight: 400, maxLayers: 1, shelf: { width: SHELF.width, height: 0 } }, margins)
        expect(withShelf.width).toBe(metrics.cardWidth + SHELF.gap + SHELF.width)
    })
})

describe('the objects beside the stack', () => {
    const toObject = (ref: number, entryCount: number): HeapItem => ({
        ref,
        type: 'object',
        entries: Array.from({ length: entryCount }, (_, index) => ({ key: `k${index}`, text: String(index), type: 'number' as const, changed: false })),
    })

    it('starts a new column when a column would be taller than the cards', () => {
        const objects = [toObject(1, 2), toObject(2, 2), toObject(3, 3), toObject(4, 3), toObject(5, 2)]
        const columns = layoutShelf(objects, 400)
        expect(columns.length).toBeGreaterThan(1)
        expect(columns.flat().map(object => object.ref)).toEqual([1, 2, 3, 4, 5])
        expect(getShelfSize(objects, 400, false).width).toBe(columns.length * SHELF.width + (columns.length - 1) * SHELF.between)
    })

    it('needs no room when there are no objects', () => {
        expect(getShelfSize([], 400, false)).toEqual({ width: 0, height: 0 })
        expect(getShelfSize([toObject(1, 1)], 400, true).width).toBe(0)
        expect(getShelfSize([toObject(1, 1)], 400, true).height).toBeGreaterThan(0)
    })
})

describe('the trail a value leaves', () => {
    const box = { x: 400, y: 100, width: 40, height: 30 }
    const tile = { x: 100, y: 110, width: 20, height: 28 }

    it('starts and ends at the edges of the two places, not in their middles', () => {
        const dots = routeTrail(box, tile, null)
        expect(dots).toHaveLength(2)
        expect(dots[0][0]).toBeLessThan(box.x - box.width / 2)
        expect(dots[1][0]).toBeGreaterThan(tile.x + tile.width / 2)
    })

    it('runs in the gap between two lines of code, so it does not cross out the code', () => {
        const channel = tile.y - 21
        const dots = routeTrail(box, tile, channel)
        const sideways = dots.filter(dot => dot[1] === channel)
        expect(sideways.length).toBeGreaterThanOrEqual(2)
        const last = dots[dots.length - 1]
        expect(last[0]).toBe(tile.x)
        expect(last[1]).toBeLessThan(tile.y - tile.height / 2)
        expect(getTrailLength(dots)).toBeGreaterThan(250)
    })

    it('draws the path with rounded corners', () => {
        const path = toRoundedPath([[0, 0], [0, 50], [80, 50]])
        expect(path).toBe('M 0 0 L 0 40 Q 0 50 10 50 L 80 50')
        expect(toRoundedPath([[0, 0]])).toBe('')
    })
})
