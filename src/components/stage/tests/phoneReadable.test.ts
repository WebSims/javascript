import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import { getCameraAt, layoutCanvas } from '@/components/stage/canvas'
import { CARD, CODE, Camera, Margins, Rect, Size, layoutShelf } from '@/components/stage/geometry'

// A phone in the playground: a program of a dozen lines would come out at 8 pixels, and at 6
// with its objects in view. The camera keeps the code at 10 pixels and shows the part of the
// canvas the step is about.

const stage: Size = { width: 390, height: 430 }
const margins: Margins = { x: 10, top: 42, bottom: 60, minFont: 10 }
const plain: Margins = { x: 10, top: 42, bottom: 60 }

const CODE_LINES = [
    'const cat = { name: "Tom", age: 3 }',
    'const same = cat',
    'same.age = 4',
    'let a = 1',
    'let b = 2',
    'let c = 3',
    'let d = 4',
    'let e = 5',
    'let f = 6',
    'let g = 7',
    'const kit = { name: "Kit" }',
    'a = a + b',
]
const code = `${CODE_LINES.join('\n')}\n`

const views = createStepViews(runEngine(code), code)
const canvas = layoutCanvas(views, code, true)

const stepThat = (start: string) => {
    for (let index = 0; index < views.length; index++) if (views.at(index)?.sentence.startsWith(start)) return index
    throw new Error(`no step says "${start}"`)
}

// what a camera shows between the margins, from top to bottom
const seenBy = (camera: Camera) => {
    const free = stage.height - margins.top - margins.bottom
    const top = camera.y + ((margins.top - margins.bottom) / 2 - free / 2) / camera.zoom
    return { top, bottom: top + free / camera.zoom }
}

const lineRect = (index: number) => {
    const place = canvas.places.get(canvas.tree.rootId as number)!.card
    const top = place.y + CARD.header + CARD.pad + CODE.padY + index * canvas.metrics.line
    return { top, bottom: top + canvas.metrics.line }
}

// the place of the object a variable links to, at a step
const objectRect = (index: number, name: string): Rect => {
    const view = views.at(index)
    const ref = view?.layers[0].memory.find(cell => cell.name === name)?.ref
    const position = view?.objects.findIndex(object => object.ref === ref) ?? -1
    if (!view || position < 0) throw new Error(`${name} links to no object at step ${index}`)
    const rect = layoutShelf(view.objects)[position]
    return { ...rect, x: rect.x + canvas.shelfPlace.x, y: rect.y + canvas.shelfPlace.y }
}

describe('the camera on a phone, with a program of a dozen lines', () => {
    it('would show the code too small to read without the rule', () => {
        const camera = getCameraAt(canvas, stepThat('Next: put 1 in a'), stage, plain)
        expect(camera.zoom * canvas.metrics.font).toBeLessThan(9)
    })

    it('keeps the code at 10 pixels at every step', () => {
        for (let index = 1; index < views.length; index++) {
            expect(getCameraAt(canvas, index, stage, margins).zoom * canvas.metrics.font, `step ${index}`).toBeGreaterThanOrEqual(9.99)
        }
    })

    it('has the line that runs in view when the step is about a variable', () => {
        for (const [start, line] of [['Next: put 1 in a', 3], ['c now holds 3', 5], ['Next: put 7 in g', 9], ['Next: a gets a new value', 11]] as const) {
            const seen = seenBy(getCameraAt(canvas, stepThat(start), stage, margins))
            expect(seen.top, start).toBeLessThanOrEqual(lineRect(line).top)
            expect(seen.bottom, start).toBeGreaterThanOrEqual(lineRect(line).bottom)
        }
    })

    it('goes down to an object when the step makes it', () => {
        for (const [start, name] of [['A new object is made: { name: "Tom"', 'cat'], ['A new object is made: { name: "Kit"', 'kit']] as const) {
            const made = stepThat(start)
            // the variable gets its link one step later: find the object by it there
            const rect = objectRect(made + 1, name)
            const seen = seenBy(getCameraAt(canvas, made, stage, margins))
            expect(seen.top, start).toBeLessThanOrEqual(rect.y)
            expect(seen.bottom, start).toBeGreaterThanOrEqual(rect.y + rect.height)
        }
    })

    it('goes down to an object when the step changes it', () => {
        const changed = stepThat('same.age now holds 4')
        const rect = objectRect(changed, 'cat')
        const seen = seenBy(getCameraAt(canvas, changed, stage, margins))
        expect(seen.top).toBeLessThanOrEqual(rect.y)
        expect(seen.bottom).toBeGreaterThanOrEqual(rect.y + rect.height)
    })

    it('goes down to an array when the step takes an item out of it', () => {
        const pops = 'const list = [1, 2, 3]\nlet a = 1\nlet b = 2\nlet c = 3\nlet d = 4\nlet e = 5\nlet f = 6\nlet g = 7\nlet h = 8\nlet i = 9\nlet j = 10\nlist.pop()\n'
        const popViews = createStepViews(runEngine(pops), pops)
        const popCanvas = layoutCanvas(popViews, pops, true)
        let popped = 0
        while (!popViews.at(popped)?.sentence.startsWith('list.pop() takes')) popped++
        const [rect] = layoutShelf(popViews.at(popped)!.objects)
        const seen = seenBy(getCameraAt(popCanvas, popped, stage, margins))
        expect(seen.bottom).toBeGreaterThanOrEqual(rect.y + popCanvas.shelfPlace.y + rect.height)
        expect(seen.top).toBeLessThanOrEqual(rect.y + popCanvas.shelfPlace.y)
    })

    it('stays on the line when the step only reads a link', () => {
        const read = stepThat('cat is a link to')
        const seen = seenBy(getCameraAt(canvas, read, stage, margins))
        expect(seen.top).toBeLessThanOrEqual(lineRect(1).top)
        expect(seen.bottom).toBeGreaterThanOrEqual(lineRect(1).bottom)
    })
})

describe('the camera on a phone, with a short program', () => {
    const short = 'let a = 1\nlet b = a + 1\n'
    const shortViews = createStepViews(runEngine(short), short)
    const shortCanvas = layoutCanvas(shortViews, short, true)

    it('shows the whole card, as without the rule', () => {
        for (let index = 1; index < shortViews.length; index++) {
            expect(getCameraAt(shortCanvas, index, stage, margins)).toEqual(getCameraAt(shortCanvas, index, stage, plain))
        }
    })
})

describe('the camera on a phone, with memory that is kept beside the card', () => {
    const closure = 'function makeCounter() {\n  let count = 0\n  return function () {\n    count = count + 1\n    return count\n  }\n}\nconst counter = makeCounter()\ncounter()\ncounter()\n'
    const closureViews = createStepViews(runEngine(closure), closure)
    const closureCanvas = layoutCanvas(closureViews, closure, true)

    it('never cuts the card that runs at its sides', () => {
        for (let index = 1; index < closureViews.length; index++) {
            const view = closureViews.at(index)!
            const layer = view.layers[view.layers.length - 1]
            const place = closureCanvas.places.get(layer.id)!.card
            const size = closureCanvas.sizes.get(layer.id)!
            const camera = getCameraAt(closureCanvas, index, stage, margins)
            const half = stage.width / 2 / camera.zoom
            expect(camera.x - half, `left side at step ${index}`).toBeLessThanOrEqual(place.x + 0.5)
            expect(camera.x + half, `right side at step ${index}`).toBeGreaterThanOrEqual(place.x + size.width * place.scale - 0.5)
        }
    })
})

describe('the camera on a phone, in every example', () => {
    it('never cuts the card that runs at its sides', () => {
        const cut: string[] = []
        for (const name of readdirSync('src/examples')) {
            for (const file of readdirSync(`src/examples/${name}`).filter(item => item.endsWith('.js'))) {
                const example = readFileSync(`src/examples/${name}/${file}`, 'utf8')
                const exampleViews = createStepViews(runEngine(example), example)
                if (exampleViews.length > 2000) continue
                const exampleCanvas = layoutCanvas(exampleViews, example, true)
                for (let index = 1; index < exampleViews.length; index++) {
                    const view = exampleViews.at(index)
                    const layer = view?.layers[view.layers.length - 1]
                    const place = layer && exampleCanvas.places.get(layer.id)?.card
                    const size = layer && exampleCanvas.sizes.get(layer.id)
                    if (!place || !size) continue
                    const camera = getCameraAt(exampleCanvas, index, stage, margins)
                    const half = stage.width / 2 / camera.zoom
                    if (camera.x - half > place.x + 1 || camera.x + half < place.x + size.width * place.scale - 1) cut.push(`${name} step ${index}`)
                }
            }
        }
        expect(cut).toEqual([])
    }, 120000)
})
