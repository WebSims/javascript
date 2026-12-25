import { describe, expect, it } from 'vitest'
import { createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import { getCameraAt, layoutCanvas } from '@/components/stage/canvas'
import { CARD, CODE, Margins } from '@/components/stage/geometry'

// A lesson on a phone: the canvas is narrow and short.
const stage = { width: 390, height: 240 }
const whole: Margins = { x: 8, top: 58, bottom: 8 }
const readable: Margins = { ...whole, minFont: 11.5 }

const code = `let mine = "tea"
let yours = "milk"

let spare = mine
mine = yours
yours = spare
`

const steps = runEngine(code)
const canvas = layoutCanvas(createStepViews(steps, code), code, true)
const stepOn = (line: string) => steps.findIndex(step => step.type === 'executing' && code.slice(step.node.range![0], step.node.range![1]) === line)

// The part of the canvas a camera shows between the margins, from top to bottom.
const getWindow = (camera: { y: number, zoom: number }, margins: Margins) => {
    const free = stage.height - margins.top - margins.bottom
    const top = camera.y + ((margins.top - margins.bottom) / 2 - free / 2) / camera.zoom
    return { top, bottom: top + free / camera.zoom }
}

// Where a line of the main program's code stands on the canvas, from top to bottom.
const getLine = (index: number) => {
    const place = canvas.places.get(canvas.tree.rootId as number)!.card
    const top = place.y + CARD.header + CARD.pad + CODE.padY + index * canvas.metrics.line
    return { top, bottom: top + canvas.metrics.line }
}

describe('the camera on a short screen', () => {
    it('shows the whole card too small to read when nothing asks for more', () => {
        const camera = getCameraAt(canvas, stepOn('mine = yours'), stage, whole)
        expect(camera.zoom * canvas.metrics.font).toBeLessThan(11.5)
    })

    it('keeps the code big enough to read, with the line that runs in view', () => {
        for (const [line, index] of [['let mine = "tea"', 0], ['let spare = mine', 3], ['yours = spare', 5]] as const) {
            const camera = getCameraAt(canvas, stepOn(line), stage, readable)
            expect(camera.zoom * canvas.metrics.font).toBeCloseTo(11.5)
            const seen = getWindow(camera, readable)
            expect(seen.top).toBeLessThanOrEqual(getLine(index).top)
            expect(seen.bottom).toBeGreaterThanOrEqual(getLine(index).bottom)
        }
    })

    it('shows the bottom of the card, where memory is, once the line that runs is near it', () => {
        const all = getWindow(getCameraAt(canvas, stepOn('yours = spare'), stage, whole), whole)
        const seen = getWindow(getCameraAt(canvas, stepOn('yours = spare'), stage, readable), readable)
        // all of the card, but for the empty room under it
        expect(seen.bottom).toBeGreaterThan(all.bottom - 16)
        expect(seen.top).toBeGreaterThan(all.top)
    })

    it('starts at the top of the card for its first line', () => {
        const all = getWindow(getCameraAt(canvas, stepOn('let mine = "tea"'), stage, whole), whole)
        const seen = getWindow(getCameraAt(canvas, stepOn('let mine = "tea"'), stage, readable), readable)
        expect(seen.top).toBeGreaterThanOrEqual(all.top)
        expect(seen.top).toBeLessThan(getLine(0).top)
    })

    it('changes nothing on a screen with room for the whole card', () => {
        const tall = { width: 390, height: 900 }
        const index = stepOn('mine = yours')
        expect(getCameraAt(canvas, index, tall, readable)).toEqual(getCameraAt(canvas, index, tall, whole))
    })
})
