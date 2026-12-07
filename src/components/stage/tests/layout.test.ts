import { describe, expect, it } from 'vitest'
import { buildStepViews, Layer, MemoryCell, StepView } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import {
    SLAB,
    getLineTexts,
    getMetrics,
    getSlabDepth,
    getSlabOrigin,
    getStackBounds,
    layoutObjects,
    layoutSlab,
    resolveAnchor,
    toWorld,
} from '@/components/stage/layout'

const FIBONACCI = `function fib(n) {
  if (n <= 1) {
    return n
  }
  return fib(n - 1) + fib(n - 2)
}

let result = fib(4)
`

const views = buildStepViews(runEngine(FIBONACCI), FIBONACCI)
const metrics = getMetrics(FIBONACCI)

const findView = (sentence: string): StepView => {
    const view = views.find(item => item.sentence === sentence)
    if (!view) throw new Error(`No step says: ${sentence}`)
    return view
}

const topOf = (view: StepView) => view.layers[view.layers.length - 1]

describe('the stack of slabs', () => {
    it('puts each new slab on the one below, pushed back to leave its front edge in view', () => {
        const view = findView('fib(1) gets its own memory: n = 1.')
        const fronts = view.layers.map(layer => {
            const depth = getSlabDepth(FIBONACCI, layer.codeRange, metrics)
            const [, y, z] = getSlabOrigin(layer.depth, depth)
            return { top: y, front: z + depth }
        })
        fronts.slice(1).forEach((slab, position) => {
            expect(slab.top - fronts[position].top).toBeCloseTo(SLAB.thickness)
            expect(fronts[position].front - slab.front).toBeCloseTo(SLAB.lip)
        })
    })

    it('keeps a slab the same size while values replace parts of its code', () => {
        const before = layoutSlab(topOf(findView('Next: check the if. Is n <= 1?')), FIBONACCI, metrics)
        const after = layoutSlab(topOf(findView('Is 4 less than or equal to 1? No, so it is false. Skip the code inside the if.')), FIBONACCI, metrics)
        expect(after.depth).toBe(before.depth)
    })

    it('reaches further back and higher as it grows', () => {
        const slabs = (view: StepView) => view.layers.map(layer => ({ depth: layer.depth, slabDepth: getSlabDepth(FIBONACCI, layer.codeRange, metrics) }))
        const one = getStackBounds(slabs(views[0]))
        const five = getStackBounds(slabs(findView('fib(1) gets its own memory: n = 1.')))
        expect(five.max[1]).toBeCloseTo(4 * SLAB.thickness)
        expect(five.min[2]).toBeLessThan(one.min[2])
    })
})

describe('code on a slab', () => {
    it('shows only the lines of the function that the layer runs', () => {
        const layout = layoutSlab(topOf(findView('fib(4) gets its own memory: n = 4.')), FIBONACCI, metrics)
        expect(layout.code.lineCount).toBe(6)
        expect(layout.code.firstLineNumber).toBe(1)
        expect(getLineTexts(layout.code.runs, layout.code.lineCount)[4]).toBe('  return fib(n - 1) + fib(n - 2)')
    })

    it('leaves room in the line where a value tile replaces code', () => {
        const layout = layoutSlab(topOf(findView('4 - 1 is 3.')), FIBONACCI, metrics)
        const tiles = layout.code.runs.filter(run => run.isValue)
        expect(tiles.map(run => run.text)).toEqual(['3'])
        expect(tiles[0].isFresh).toBe(true)
        expect(getLineTexts(layout.code.runs, layout.code.lineCount)[4]).toBe('  return fib(  ) + fib(n - 2)')
    })

    it('shows long code one page at a time, with the running line in view', () => {
        const longCode = Array.from({ length: 40 }, (_, line) => `let v${line} = ${line}`).join('\n')
        const longViews = buildStepViews(runEngine(longCode), longCode)
        const view = longViews.find(item => item.sentence === 'Next: put the value of 30 in v30.')
        if (!view) throw new Error('No step for line 31')
        const layout = layoutSlab(view.layers[0], longCode, getMetrics(longCode))
        expect(layout.code.lineCount).toBe(14)
        expect(layout.code.hasLinesAbove).toBe(true)
        const focusLine = layout.code.runs.find(run => run.inFocus)
        expect(focusLine && layout.code.firstLineNumber + focusLine.line).toBe(31)
    })
})

describe('the front edge of a slab', () => {
    it('shows where a waiting layer waits, with the call in focus', () => {
        const view = findView('A new layer for fib(3) goes on top. fib(4) waits underneath.')
        const fib4 = layoutSlab(view.layers[1], FIBONACCI, metrics)
        const summary = fib4.lip.summary
        expect(summary?.runs.map(run => run.text).join('|')).toBe('return |fib(|3|)| + fib(n - 2)')
        expect(summary?.runs.filter(run => run.inFocus).map(run => run.text)).toEqual(['fib(', '3', ')'])
        expect(layoutSlab(topOf(view), FIBONACCI, metrics).lip.summary).toBeNull()
    })

    it('packs memory boxes inside the slab, against the right edge', () => {
        const main = layoutSlab(views[views.length - 1].layers[0], FIBONACCI, metrics)
        expect(main.lip.boxes.map(box => box.cell.name)).toEqual(['fib', 'result'])
        const last = main.lip.boxes[1]
        expect(last.boxU + last.boxWidth).toBeCloseTo(SLAB.width - SLAB.padX)
        expect(main.lip.boxes[0].labelU).toBeGreaterThan(main.lip.afterTitleU)
    })

    it('shrinks the boxes, then leaves out the oldest, when there are too many variables', () => {
        const memory: MemoryCell[] = Array.from({ length: 30 }, (_, position) => (
            { name: `variable${position}`, value: '100', kind: 'primitive', changed: false, read: false }
        ))
        const layer: Layer = { ...views[views.length - 1].layers[0], memory }
        const { lip } = layoutSlab(layer, FIBONACCI, metrics)
        expect(lip.hiddenCount).toBeGreaterThan(0)
        expect(lip.boxes.length + lip.hiddenCount).toBe(30)
        expect(lip.boxes[lip.boxes.length - 1].cell.name).toBe('variable29')
        expect(lip.boxes[0].labelU).toBeGreaterThan(lip.afterTitleU)
    })
})

describe('values that fly', () => {
    const locate = (view: StepView, end: 'from' | 'to') => {
        const anchor = view.flights[0][end]
        const layer = [...view.layers, ...(view.leaving ? [view.leaving] : [])].find(item => item.id === anchor.layerId)
        if (!layer) throw new Error('The flight points at a layer that is not shown')
        const layout = layoutSlab(layer, FIBONACCI, metrics)
        const spot = resolveAnchor(anchor, layout, metrics)
        if (!spot) throw new Error('The flight points at nothing')
        return { layer, layout, spot, world: toWorld(layer.depth, layout.depth, spot.u, spot.v) }
    }

    it('fly from a memory box to the code that reads the variable', () => {
        const view = findView('n is 4.')
        const from = locate(view, 'from')
        const to = locate(view, 'to')
        const box = from.layout.lip.boxes[0]
        expect(from.spot.u).toBeCloseTo(box.boxU + box.boxWidth / 2)
        expect(to.spot.v).toBeLessThan(from.spot.v)
        expect(view.flights[0]).toMatchObject({ text: '4', stays: false })
    })

    it('fly from the call in the waiting layer up to the new layer\'s memory', () => {
        const view = findView('fib(3) gets its own memory: n = 3.')
        const from = locate(view, 'from')
        const to = locate(view, 'to')
        expect(from.layer.title).toBe('fib(4)')
        expect(to.layer.title).toBe('fib(3)')
        expect(to.world[1]).toBeGreaterThan(from.world[1])
        expect(view.flights[0].text).toBe('3')
    })

    it('drop from a finished layer down to the call that waited for the answer', () => {
        const view = findView('The fib(1) layer is removed. Its answer, 1, drops down to fib(2).')
        const from = locate(view, 'from')
        const to = locate(view, 'to')
        expect(from.layer.title).toBe('fib(1)')
        expect(to.layer.title).toBe('fib(2)')
        expect(to.world[1]).toBeLessThan(from.world[1])
        expect(view.flights[0]).toMatchObject({ text: '1', stays: true })
    })

    it('fly from the code into the memory box when a variable gets its value', () => {
        const view = findView('result now holds 3.')
        const to = locate(view, 'to')
        expect(view.flights[0]).toMatchObject({ text: '3', to: { place: 'memory', name: 'result' } })
        expect(to.layer.title).toBe('Main program')
    })

    it('happen in every step that moves a value, and in no other', () => {
        const flying = views.filter(view => view.flights.length > 0).map(view => view.sentence)
        const expected = views
            .map(view => view.sentence)
            .filter(sentence => /^n is \d\.$|gets its own memory|drops down to|now holds/.test(sentence))
        expect(flying).toEqual(expected)
    })
})

describe('objects beside the stack', () => {
    const code = 'const adam = { name: "Adam" }\nconst eve = { name: "Eve" }\nconst both = [adam, eve]\n'
    const objectViews = buildStepViews(runEngine(code), code)
    const last = objectViews[objectViews.length - 1]

    it('get one card each, to the right of the stack, first made at the back', () => {
        const cards = layoutObjects(last.objects, 8)
        expect(cards.map(card => card.item.kind)).toEqual(['object', 'object', 'array'])
        cards.forEach(card => expect(card.origin[0]).toBeGreaterThan(SLAB.width / 2))
        expect(cards[0].origin[2]).toBeLessThan(cards[1].origin[2])
    })

    it('start a new column when a column is full', () => {
        const cards = layoutObjects(last.objects, 3)
        expect(new Set(cards.map(card => card.origin[0])).size).toBeGreaterThan(1)
    })

    it('name what an entry points at instead of spelling it out', () => {
        const array = layoutObjects(last.objects, 8)[2]
        expect(array.rows.map(row => row.text)).toEqual(['object', 'object'])
    })
})
