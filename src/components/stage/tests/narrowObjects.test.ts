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

// With a few objects the new one stands far under the code: too far to see both.
describe('an object that is made far under the code', () => {
    const FAR = `const cat = { name: "Tom", age: 3 }
const copy = { ...cat, name: "Kit" }
const dog = { name: "Rex", age: 5, color: "brown" }
const bird = { name: "Pip", age: 1, color: "blue" }
const list = [1, 2]
const more = [0, ...list, 3]
const n = 1
`
    // a phone: the header and the legend over the stage, the player under it
    const tall: Size = { width: 390, height: 660 }
    const around = { x: 12, top: 100, bottom: 140 }
    const farViews = createStepViews(runEngine(FAR), FAR)
    const farCanvas = layoutCanvas(farViews, FAR, true)
    const find = (start: string) => {
        for (let index = 0; index < farViews.length; index++) if (farViews.at(index)?.sentence.startsWith(start)) return index
        throw new Error(`no step says "${start}"`)
    }
    const rectOf = (index: number, position: number): Rect => {
        const rect = layoutShelf(farViews.at(index)?.objects ?? [])[position]
        return { ...rect, x: rect.x + farCanvas.shelfPlace.x, y: rect.y + farCanvas.shelfPlace.y }
    }
    const sees = (camera: Camera, rect: Rect) => {
        const middle = camera.y + (around.top - around.bottom) / 2 / camera.zoom
        const halfHeight = (tall.height - around.top - around.bottom) / 2 / camera.zoom
        return rect.y >= middle - halfHeight && rect.y + rect.height <= middle + halfHeight
    }

    it('comes into view at the step that makes it', () => {
        const made = find('A new array is made: [0, 1, 2, 3]')
        expect(sees(getCameraAt(farCanvas, made, tall, around), rectOf(made, 5))).toBe(true)
    })

    it('is as big as the card was: the view moves, it does not zoom', () => {
        const next = find('Next: put the array [0, ...list, 3] in more')
        const made = find('A new array is made: [0, 1, 2, 3]')
        expect(sees(getCameraAt(farCanvas, next, tall, around), rectOf(made, 5))).toBe(false)
        expect(getCameraAt(farCanvas, made, tall, around).zoom).toBeCloseTo(getCameraAt(farCanvas, next, tall, around).zoom)
    })

    it('lets the view go back to the code for a step that is about no object', () => {
        const next = find('Next: put the array [0, ...list, 3] in more')
        const plain = find('Next: put 1 in n')
        expect(getCameraAt(farCanvas, plain, tall, around)).toEqual(getCameraAt(farCanvas, next, tall, around))
    })
})

// pop takes an item out: its row is still there, leaving. The view goes to the array at that
// step, and not again one step later, when the row is gone.
describe('an item that is taken out of an array under the code', () => {
    const POP = `const cat = { name: "Tom", age: 3 }
const dog = { name: "Rex", age: 5, color: "brown" }
const bird = { name: "Pip", age: 1, color: "blue" }
const nums = [1, 9, 10]
const last = nums.pop()
const more = last + 1
`
    const phone: Size = { width: 390, height: 660 }
    const phoneMargins = { x: 12, top: 100, bottom: 140 }
    const popViews = createStepViews(runEngine(POP), POP)
    const popCanvas = layoutCanvas(popViews, POP, true)
    const find = (start: string) => {
        for (let index = 0; index < popViews.length; index++) if (popViews.at(index)?.sentence.startsWith(start)) return index
        throw new Error(`no step says "${start}"`)
    }
    const arrayRect = (index: number): Rect => {
        const view = popViews.at(index)
        const position = view?.objects.findIndex(object => object.type === 'array') ?? -1
        if (!view || position < 0) throw new Error(`no array at step ${index}`)
        const rect = layoutShelf(view.objects)[position]
        return { ...rect, x: rect.x + popCanvas.shelfPlace.x, y: rect.y + popCanvas.shelfPlace.y }
    }
    const bottomOf = (camera: Camera) => camera.y + (phone.height / 2 - phoneMargins.bottom) / camera.zoom

    it('shows the row that leaves at the step of the pop', () => {
        const pop = find('nums.pop() takes the last item out')
        const rect = arrayRect(pop)
        expect(bottomOf(getCameraAt(popCanvas, pop, phone, phoneMargins))).toBeGreaterThanOrEqual(rect.y + rect.height - 1)
    })

    it('does not go to the array again when the row is gone', () => {
        const pop = find('nums.pop() takes the last item out')
        const held = find('last now holds 10')
        expect(held).toBe(pop + 1)
        const rect = arrayRect(held)
        expect(bottomOf(getCameraAt(popCanvas, held, phone, phoneMargins))).toBeLessThan(rect.y + rect.height)
    })
})

