import { describe, expect, it } from 'vitest'
import { runEngine } from '@/core/tests/run'
import { createStepViews } from '@/core/stepViews'
import { getCameraAt, layoutCanvas } from '@/components/stage/canvas'
import { Camera, Rect, Size } from '@/components/stage/geometry'

// The camera follows the call that runs. Memory that was kept for a function comes into view
// with the call that uses it, and at the step it is kept.

const COUNTER = `function makeCounter() {
  let count = 0
  return function () {
    count = count + 1
    return count
  }
}

const counter = makeCounter()
counter()
`

const stage: Size = { width: 1280, height: 720 }
const margins = { x: 24, top: 24, bottom: 24 }

const steps = runEngine(COUNTER)
const views = createStepViews(steps, COUNTER)
const canvas = layoutCanvas(views, COUNTER, false)
const calls = [...views.tree.calls.values()]
const maker = calls.find(call => call.title === 'makeCounter()')
const user = calls.find(call => call.title === 'counter()')

const rectOf = (id: number): Rect => {
    const place = canvas.places.get(id)?.card
    const size = canvas.sizes.get(id)
    if (!place || !size) throw new Error(`Call ${id} has no place`)
    return { x: place.x, y: place.y, width: size.width * place.scale, height: size.height * place.scale }
}

// Whether all of `rect` is on the screen.
const shows = (camera: Camera, rect: Rect) => {
    const halfWidth = stage.width / 2 / camera.zoom
    const halfHeight = stage.height / 2 / camera.zoom
    return rect.x >= camera.x - halfWidth && rect.x + rect.width <= camera.x + halfWidth
        && rect.y >= camera.y - halfHeight && rect.y + rect.height <= camera.y + halfHeight
}

describe('the camera and kept memory', () => {
    it('shows the call whose memory is kept while the function that uses it runs', () => {
        if (!maker || !user) throw new Error('The calls are missing')
        for (let index = user.firstStep; index <= user.lastStep; index++) {
            const camera = getCameraAt(canvas, index, stage, margins)
            expect(shows(camera, rectOf(user.id))).toBe(true)
            expect(shows(camera, rectOf(maker.id))).toBe(true)
        }
    })

    it('shows the call at the step it closes and its memory stays alive', () => {
        if (!maker) throw new Error('The call is missing')
        const closing = maker.lastStep + 1
        expect(views.at(closing)?.leaving?.keptFor).toBeDefined()
        expect(shows(getCameraAt(canvas, closing, stage, margins), rectOf(maker.id))).toBe(true)
        expect(shows(getCameraAt(canvas, closing + 1, stage, margins), rectOf(maker.id))).toBe(false)
    })

    it('leaves a call without kept memory alone', () => {
        if (!maker) throw new Error('The call is missing')
        const running = getCameraAt(canvas, maker.lastStep, stage, margins)
        expect(shows(running, rectOf(maker.id))).toBe(true)
        expect(running.zoom).toBeGreaterThan(getCameraAt(canvas, maker.lastStep + 1, stage, margins).zoom)
    })
})
