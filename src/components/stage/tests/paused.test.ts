import { describe, expect, it } from 'vitest'
import { runEngine } from '@/core/tests/run'
import { createStepViews } from '@/core/stepViews'
import { getCameraAt, layoutCanvas } from '@/components/stage/canvas'
import { Camera, Rect, Size } from '@/components/stage/geometry'

// The camera follows the call that runs. A call that pauses is not on the stack any more, so
// at the step it pauses its card stays in view with the code its value goes to.

const COUNT = `function* count() {
  let n = 1
  while (n < 3) {
    yield n
    n++
  }
}

const it = count()
const first = it.next()
`

const stage: Size = { width: 1280, height: 720 }
const margins = { x: 24, top: 24, bottom: 24 }

const steps = runEngine(COUNT)
const views = createStepViews(steps, COUNT)
const canvas = layoutCanvas(views, COUNT, false)
const generator = [...views.tree.calls.values()].find(call => call.title === 'count()')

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

describe('the camera and a call that pauses', () => {
    it('shows the card that pauses at the step it pauses', () => {
        if (!generator?.pauses) throw new Error('The generator is missing')
        expect(generator.pauses).toHaveLength(2)
        for (const index of generator.pauses) {
            expect(shows(getCameraAt(canvas, index, stage, margins), rectOf(generator.id))).toBe(true)
        }
    })

    it('goes back to the call that runs at the next step', () => {
        if (!generator?.pauses) throw new Error('The generator is missing')
        const [, atYield] = generator.pauses
        const after = getCameraAt(canvas, atYield + 1, stage, margins)
        expect(after).not.toEqual(getCameraAt(canvas, atYield, stage, margins))
        expect(shows(after, rectOf(generator.id))).toBe(false)
    })

    it('follows the card while it runs again', () => {
        if (!generator?.pauses) throw new Error('The generator is missing')
        const [atStart, atYield] = generator.pauses
        const woken = views.at(atYield - 1)
        expect(woken?.layers[woken.layers.length - 1].id).toBe(generator.id)
        expect(atYield - 1).toBeGreaterThan(atStart)
        expect(shows(getCameraAt(canvas, atYield - 1, stage, margins), rectOf(generator.id))).toBe(true)
    })
})
