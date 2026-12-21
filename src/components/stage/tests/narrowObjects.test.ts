import { describe, expect, it } from 'vitest'
import { runEngine } from '@/core/tests/run'
import { createStepViews } from '@/core/stepViews'
import { getCameraAt, layoutCanvas } from '@/components/stage/canvas'
import { Camera, Rect, Size, layoutShelf } from '@/components/stage/geometry'

// On a narrow screen the objects stand under the main program. The camera brings the object
// a step is about into view, also when the step only reads the link to it.

const CODE = `function addItem(cart, name) {
  cart.items.push(name)
  return cart.items.length
}
let cart = { items: [] }
let a = 1
let b = 2
let c = 3
let d = 4
let first = addItem(cart, "book")
let copy = cart
`

const stage: Size = { width: 390, height: 520 }
const margins = { x: 12, top: 12, bottom: 12 }

const views = createStepViews(runEngine(CODE), CODE)
const canvas = layoutCanvas(views, CODE, true)

const stepThat = (start: string, from = 0) => {
    for (let index = from; index < views.length; index++) if (views.at(index)?.sentence.startsWith(start)) return index
    throw new Error(`no step says "${start}"`)
}

// the place of an object on the canvas at a step, by the name of a variable that links to it
const objectRect = (index: number, name: string): Rect => {
    const view = views.at(index)
    const ref = view?.layers[0].memory.find(cell => cell.name === name)?.ref
    const position = view?.objects.findIndex(object => object.ref === ref) ?? -1
    if (!view || position < 0) throw new Error(`${name} links to no object at step ${index}`)
    const rect = layoutShelf(view.objects)[position]
    return { ...rect, x: rect.x + canvas.shelfPlace.x, y: rect.y + canvas.shelfPlace.y }
}

// Whether all of `rect` is on the screen.
const shows = (camera: Camera, rect: Rect) => {
    const halfWidth = stage.width / 2 / camera.zoom
    const halfHeight = stage.height / 2 / camera.zoom
    return rect.x >= camera.x - halfWidth && rect.x + rect.width <= camera.x + halfWidth
        && rect.y >= camera.y - halfHeight && rect.y + rect.height <= camera.y + halfHeight
}

describe('the camera and the objects on a narrow screen', () => {
    it('shows the object a step reads the link to', () => {
        const made = stepThat('cart now holds')
        const read = stepThat('cart is a link', made)
        expect(shows(getCameraAt(canvas, read, stage, margins), objectRect(read, 'cart'))).toBe(true)
    })

    it('shows an object when it is made', () => {
        const made = stepThat('cart now holds')
        expect(shows(getCameraAt(canvas, made, stage, margins), objectRect(made, 'cart'))).toBe(true)
    })

    it('does not move for a step that has nothing to do with objects', () => {
        const plain = stepThat('b now holds 2')
        expect(getCameraAt(canvas, plain, stage, margins)).toEqual(getCameraAt(canvas, plain + 1, stage, margins))
    })
})
