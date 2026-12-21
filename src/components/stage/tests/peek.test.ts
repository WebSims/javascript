import { describe, expect, it } from 'vitest'
import { createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import { getCameraAt, getPeekAt, layoutCanvas } from '@/components/stage/canvas'
import { Margins, SHELF } from '@/components/stage/geometry'

const CODE = `const cart = { items: 0 }
const prices = [4, 10, 6, 1]
const names = ["tea", "milk", "juice", "water"]
const sizes = { small: 1, big: 2, huge: 3 }

function helper() {
  return 1
}

function add(n) {
  cart.items = cart.items + n
  helper()
  cart.items = cart.items + 1
}

function double(n) {
  return n * 2
}

// more lines, so the calls stand far under the objects
// ...
// ...
// ...
// ...
// ...
add(2)
double(4)
`

const steps = runEngine(CODE)
const views = createStepViews(steps, CODE)
const wide = layoutCanvas(views, CODE, false)
const narrow = layoutCanvas(views, CODE, true)
const desk = { width: 1440, height: 750 }
const phone = { width: 390, height: 560 }
const margins: Margins = { x: 24, top: 60, bottom: 24 }

const callOf = (title: string) => {
    const call = [...views.tree.calls.values()].find(item => item.title.startsWith(title))
    if (!call) throw new Error(`No call starts with: ${title}`)
    return call
}
const add = callOf('add')
const helper = callOf('helper')
const cartRef = views.at(views.length - 1)?.layers[0].memory.find(cell => cell.name === 'cart')?.ref as number

// what a camera shows between the margins
const getWindow = (camera: { x: number, y: number, zoom: number }, stage: { width: number, height: number }) => {
    const width = (stage.width - 2 * margins.x) / camera.zoom
    const height = (stage.height - margins.top - margins.bottom) / camera.zoom
    const middle = camera.y + (margins.top - margins.bottom) / 2 / camera.zoom
    return { left: camera.x - width / 2, right: camera.x + width / 2, top: middle - height / 2, bottom: middle + height / 2 }
}

describe('a peek at the objects a call uses', () => {
    it('stands beside the card of the call on a wide screen, as big as the card', () => {
        const peek = getPeekAt(wide, add.firstStep + 1, desk, margins)
        const place = wide.places.get(add.id)!.card
        const size = wide.sizes.get(add.id)!
        expect(peek?.callId).toBe(add.id)
        expect(peek?.refs).toEqual([cartRef])
        expect(peek?.place.scale).toBe(place.scale)
        expect(peek?.place.y).toBe(place.y)
        expect(peek?.place.x).toBeGreaterThan(place.x + size.width * place.scale)
    })

    it('is in the view of the camera with the card', () => {
        const index = add.firstStep + 1
        const peek = getPeekAt(wide, index, desk, margins)!
        const view = getWindow(getCameraAt(wide, index, desk, margins), desk)
        const place = wide.places.get(add.id)!.card
        expect(view.left).toBeLessThanOrEqual(place.x + 0.01)
        expect(view.right).toBeGreaterThanOrEqual(peek.place.x + SHELF.width * peek.place.scale - 0.01)
        expect(view.top).toBeLessThanOrEqual(peek.rect.y + 0.01)
    })

    it('stays from the first step of the call to its last', () => {
        expect(getPeekAt(wide, add.firstStep, desk, margins)?.refs).toEqual([cartRef])
        expect(getPeekAt(wide, add.lastStep, desk, margins)?.refs).toEqual([cartRef])
        expect(getPeekAt(wide, add.firstStep - 1, desk, margins)).toBeNull()
    })

    it('is not there for the main program or for a call that uses no object', () => {
        expect(getPeekAt(wide, 3, desk, margins)).toBeNull()
        expect(getPeekAt(wide, callOf('double').firstStep + 1, desk, margins)).toBeNull()
        expect(getPeekAt(wide, helper.firstStep + 1, desk, margins)).toBeNull()
    })

    it('is not there when the objects themselves fit in the view', () => {
        const huge = { width: 9000, height: 6000 }
        const index = add.firstStep + 1
        expect(getPeekAt(wide, index, huge, margins)).toBeNull()
        const view = getWindow(getCameraAt(wide, index, huge, margins), huge)
        expect(view.right).toBeGreaterThanOrEqual(wide.shelfRect!.x + SHELF.width)
        expect(view.top).toBeLessThanOrEqual(wide.shelfRect!.y + SHELF.head)
    })

    it('stands under the card on a narrow screen, until the call makes a call of its own', () => {
        const place = narrow.places.get(add.id)!.card
        const size = narrow.sizes.get(add.id)!
        const peek = getPeekAt(narrow, add.firstStep + 1, phone, margins)
        expect(peek?.refs).toEqual([cartRef])
        expect(peek?.place.y).toBeGreaterThan(place.y + size.height * place.scale)
        expect(peek?.place.x).toBeGreaterThan(place.x)
        expect(getPeekAt(narrow, helper.firstStep - 1, phone, margins)).not.toBeNull()
        expect(getPeekAt(narrow, helper.lastStep + 2, phone, margins)).toBeNull()
        // on a wide screen it stays: there the calls it makes stand under the card, not beside it
        expect(getPeekAt(wide, helper.lastStep + 2, desk, margins)?.refs).toEqual([cartRef])
    })
})
