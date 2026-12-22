import { describe, expect, it } from 'vitest'
import { createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import { getCameraAt, layoutCanvas } from '@/components/stage/canvas'
import { Camera, Margins, Size } from '@/components/stage/geometry'

// On a narrow screen a card stands over the calls it made. Once a call is over, the card the
// camera goes back to is as big as it was before the call: it does not shrink to show the
// closed card under it.

const stage: Size = { width: 390, height: 660 }
const margins: Margins = { x: 12, top: 100, bottom: 140 }

const cameraOf = (code: string, isNarrow = true, size = stage) => {
    const views = createStepViews(runEngine(code), code)
    const canvas = layoutCanvas(views, code, isNarrow)
    const stepThat = (start: string) => {
        for (let index = 0; index < views.length; index++) if (views.at(index)?.sentence.startsWith(start)) return index
        throw new Error(`no step says "${start}"`)
    }
    return {
        canvas,
        at: (start: string): Camera => getCameraAt(canvas, stepThat(start), size, margins),
    }
}

// the top and the bottom of what a camera shows between the margins
const seenBy = (camera: Camera) => {
    const free = stage.height - margins.top - margins.bottom
    const top = camera.y + ((margins.top - margins.bottom) / 2 - free / 2) / camera.zoom
    return { top, bottom: top + free / camera.zoom }
}

const STARTER = 'function double(n) {\n  return n * 2\n}\nconst jam = double(5)\nconsole.log(jam)\n'

describe('the camera on a narrow screen after a call', () => {
    it('keeps the main program as big as before the call', () => {
        const { at } = cameraOf(STARTER)
        const before = at('Next: put the value of double(5) in jam')
        expect(at('Back in the main program').zoom).toBeCloseTo(before.zoom)
        expect(at('jam now holds 10').zoom).toBeCloseTo(before.zoom)
        expect(at('Done!').zoom).toBeCloseTo(before.zoom)
    })

    it('still has the whole card in view', () => {
        const { at, canvas } = cameraOf(STARTER)
        const card = canvas.places.get(canvas.tree.rootId as number)!.card
        const size = canvas.sizes.get(canvas.tree.rootId as number)!
        const seen = seenBy(at('jam now holds 10'))
        expect(seen.top).toBeLessThanOrEqual(card.y)
        expect(seen.bottom).toBeGreaterThanOrEqual(card.y + size.height)
    })

    it('shows the top of the closed card where there is room left under the card', () => {
        // a tall screen: the card is as wide as the screen, and room is left under it
        const tall: Size = { width: 390, height: 900 }
        const { at, canvas } = cameraOf(STARTER, true, tall)
        const before = at('Next: put the value of double(5) in jam')
        const after = at('jam now holds 10')
        expect(after.zoom).toBeCloseTo(before.zoom)
        const closed = [...canvas.places.entries()].find(([id]) => id !== canvas.tree.rootId)![1].card
        const free = tall.height - margins.top - margins.bottom
        const bottom = after.y + ((margins.top - margins.bottom) / 2 + free / 2) / after.zoom
        expect(bottom).toBeGreaterThan(closed.y)
    })

    it('keeps the size with objects under the card too', () => {
        const code = 'const prices = [4, 9, 2]\nfunction label(sum) {\n  return "Total: " + sum\n}\nconst text = label(13)\nconsole.log(text)\n'
        const { at } = cameraOf(code)
        expect(at('text now holds').zoom).toBeCloseTo(at('Next: put the value of label(13) in text').zoom)
    })

    it('keeps the size of a call that made a call of its own', () => {
        const code = 'function inner() {\n  return 1\n}\nfunction outer() {\n  const a = inner()\n  return a + 1\n}\nouter()\n'
        const { at } = cameraOf(code)
        expect(at('a now holds 1').zoom).toBeCloseTo(at('Next: put the value of inner() in a').zoom)
    })

    it('leaves the wide screen as it was: the calls under the card are in view', () => {
        const wide = cameraOf(STARTER, false, { width: 1280, height: 800 })
        expect(wide.at('jam now holds 10').zoom).toBeLessThan(wide.at('Next: put the value of double(5) in jam').zoom)
    })
})
