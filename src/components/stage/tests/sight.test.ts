import { describe, expect, it } from 'vitest'
import { Layer, createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import { getCameraAt, getOverview, layoutCanvas, seeCanvasFrom } from '@/components/stage/canvas'
import { FAR_LOOK, SIGHT, getFlightPath, getSight, getViewRect, uniteSights } from '@/components/stage/sight'
import { Camera, MAIN_ORIGIN, ORIGIN, Place, canDraw, getCardHeightAt, getCardWidth, getMemoryDrop, getMemoryRoom, getOriginAt, isMemoryOpen, isNearOrigin, seeCameraFrom, seePlaceFrom } from '@/components/stage/geometry'

const fibonacci = (n: number) => `function fib(n) {
  if (n <= 1) {
    return n
  }
  return fib(n - 1) + fib(n - 2)
}

let result = fib(${n})
`

const stage = { width: 1200, height: 800 }
const margins = { x: 20, top: 40, bottom: 20 }

const layOut = (code: string) => {
    const steps = runEngine(code)
    const views = createStepViews(steps, code)
    return { views, last: steps.length - 1, canvas: layoutCanvas(views, code, false) }
}

const { views, last, canvas } = layOut(fibonacci(8))
const callOf = (title: string) => [...views.tree.calls.values()].find(call => call.title === title)

describe('what the camera sees of a run', () => {
    it('sees every call from far enough away, the small ones without their cards', () => {
        const sight = getSight(canvas, [getOverview(canvas, stage, margins)], stage, last)
        expect(sight.size).toBe(views.tree.calls.size)
        expect(sight.get(views.tree.rootId as number)).toBe('card')
        // the deepest calls have the smallest cards
        const calls = [...views.tree.calls.values()]
        const deepest = Math.max(...calls.map(call => call.depth))
        expect(new Set(calls.filter(call => call.depth === deepest).map(call => sight.get(call.id)))).toEqual(new Set(['dot']))
    })

    it('sees the call it follows, and the calls around it, with their cards', () => {
        const fib6 = callOf('fib(6)')
        const sight = getSight(canvas, [getCameraAt(canvas, fib6?.lastStep ?? 0, stage, margins)], stage, last)
        expect(sight.get(fib6?.id ?? -1)).toBe('card')
        expect(fib6?.children.map(id => sight.get(id))).toEqual(['card', 'card'])
        // a few cards, not the whole run
        expect(sight.size).toBeLessThan(views.tree.calls.size / 3)
    })

    it('does not see what is off the screen', () => {
        const root = canvas.places.get(views.tree.rootId as number)
        const camera = { x: (root?.box.x ?? 0) - 100000, y: 0, zoom: 1 }
        expect(getSight(canvas, [camera], stage, last).size).toBe(0)
    })

    it('does not see a call before it is made', () => {
        const fib6 = callOf('fib(6)')
        const camera = getOverview(canvas, stage, margins)
        const before = getSight(canvas, [camera], stage, (fib6?.firstStep ?? 0) - 1)
        expect(before.has(fib6?.id ?? -1)).toBe(false)
        expect(before.has(views.tree.rootId as number)).toBe(true)
        expect(getSight(canvas, [camera], stage, fib6?.firstStep ?? 0).has(fib6?.id ?? -1)).toBe(true)
    })

    it('leaves out a call that is too small to see, with every call under it', () => {
        const overview = getOverview(canvas, stage, margins)
        // from so far away that only the main program is still a few pixels wide
        const width = canvas.sizes.get(views.tree.rootId as number)?.width ?? 0
        const sight = getSight(canvas, [{ ...overview, zoom: (SIGHT.minWidth + 0.5) / width }], stage, last)
        expect([...sight.keys()]).toEqual([views.tree.rootId])
    })

    it('draws a call the way the camera that sees it best needs it', () => {
        const fib2 = callOf('fib(2)')
        const near = getCameraAt(canvas, fib2?.lastStep ?? 0, stage, margins)
        const far = getOverview(canvas, stage, margins)
        expect(getSight(canvas, [far], stage, last).get(fib2?.id ?? -1)).not.toBe('card')
        expect(getSight(canvas, [far, near], stage, last).get(fib2?.id ?? -1)).toBe('card')
        expect(getSight(canvas, [near, far], stage, last).get(fib2?.id ?? -1)).toBe('card')
    })

    it('takes a card away only where the far look covers all of it', () => {
        expect(SIGHT.far).toBeLessThanOrEqual(FAR_LOOK.from - 1 / FAR_LOOK.rise)
        expect(SIGHT.dot).toBeLessThan(SIGHT.far)
    })

    it('draws what is near the screen too', () => {
        const camera = { x: 0, y: 0, zoom: 2 }
        const view = getViewRect(camera, stage)
        expect(view.width).toBe(stage.width * (1 + 2 * SIGHT.margin) / 2)
        expect(view.x + view.width / 2).toBe(0)
        expect(getViewRect(camera, stage, 0)).toEqual({ x: -300, y: -200, width: 600, height: 400 })
    })

    it('stays small for a run with very many calls', () => {
        const big = layOut(fibonacci(12))
        const follow = getSight(big.canvas, [getCameraAt(big.canvas, Math.floor(big.last / 2), stage, margins)], stage, big.last)
        expect(big.views.tree.calls.size).toBe(466)
        expect(follow.size).toBeLessThan(30)
    })
})

describe('two sights together', () => {
    const fib2 = callOf('fib(2)')
    const near = getSight(canvas, [getCameraAt(canvas, fib2?.lastStep ?? 0, stage, margins)], stage, last)
    const far = getSight(canvas, [getOverview(canvas, stage, margins)], stage, last)

    it('hold what either sees, each call in the better of the two ways', () => {
        const both = uniteSights(far, near)
        expect(both.size).toBe(far.size)
        expect(both.get(fib2?.id ?? -1)).toBe('card')
        expect(far.get(fib2?.id ?? -1)).not.toBe('card')
    })

    it('are the first sight itself when the second adds nothing', () => {
        const both = uniteSights(far, near)
        expect(uniteSights(both, near)).toBe(both)
        expect(uniteSights(both, far)).toBe(both)
    })
})

describe('the way of a flight of the camera', () => {
    it('starts where the camera is and ends where it goes', () => {
        const from = { x: 0, y: 0, zoom: 1 }
        const to = { x: 400, y: 100, zoom: 4 }
        const path = getFlightPath(from, to)
        expect(path[0]).toEqual(from)
        expect(path[path.length - 1]).toEqual(to)
        expect(path.every((camera, position) => position === 0 || camera.zoom > path[position - 1].zoom)).toBe(true)
    })
})

describe('the canvas seen from an origin', () => {
    // where a place is on the screen, and how big
    const onScreen = (place: Place, camera: Camera) => ({
        x: (place.x - camera.x) * camera.zoom,
        y: (place.y - camera.y) * camera.zoom,
        scale: place.scale * camera.zoom,
    })
    const deep = layOut(`function down(n) {
  if (n <= 0) {
    return 0
  }
  return down(n - 1) + 1
}

let result = down(30)
`)
    const deepest = [...deep.views.tree.calls.values()].find(call => call.title === 'down(0)')
    const camera = getCameraAt(deep.canvas, deepest?.firstStep ?? 0, stage, margins)

    it('is the canvas itself from the main origin', () => {
        const seen = seeCanvasFrom(canvas, MAIN_ORIGIN)
        expect(seen.places).toBe(canvas.places)
        expect(seen.shelf).toBe(canvas.shelfPlace)
        expect(seeCameraFrom(camera, MAIN_ORIGIN)).toBe(camera)
    })

    it('looks the same on the screen from any origin', () => {
        const origin = getOriginAt(camera)
        const seen = seeCanvasFrom(deep.canvas, origin)
        const view = seeCameraFrom(camera, origin)
        for (const id of [deepest?.id ?? -1, deepest?.parentId ?? -1]) {
            const real = onScreen(deep.canvas.places.get(id)?.card as Place, camera)
            const moved = onScreen(seen.places.get(id)?.card as Place, view)
            expect(moved.x).toBeCloseTo(real.x, 3)
            expect(moved.y).toBeCloseTo(real.y, 3)
            expect(moved.scale).toBeCloseTo(real.scale, 6)
        }
        expect(seen.places.get(-1)).toBeUndefined()
        // the same place again, not a new one: a card that gets it is not drawn again
        expect(seen.places.get(deepest?.id ?? -1)).toBe(seen.places.get(deepest?.id ?? -1))
    })

    it('keeps the numbers small near the camera', () => {
        const origin = getOriginAt(camera)
        expect(seeCameraFrom(camera, origin)).toEqual({ x: 0, y: 0, zoom: 1 })
        const place = seePlaceFrom(deep.canvas.places.get(deepest?.id ?? -1)?.card as Place, origin)
        expect(Math.abs(place.x)).toBeLessThan(stage.width)
        expect(Math.abs(place.y)).toBeLessThan(stage.height)
        expect(place.scale).toBeGreaterThan(0.5)
        // from the main origin the same card is far too small and the camera far too close
        expect(camera.zoom).toBeGreaterThan(10000)
    })

    it('says when the camera has gone too far from the origin', () => {
        const origin = getOriginAt(camera)
        expect(isNearOrigin(camera, origin)).toBe(true)
        expect(isNearOrigin(camera, MAIN_ORIGIN)).toBe(false)
        expect(isNearOrigin({ ...camera, zoom: camera.zoom * ORIGIN.zoom * 1.01 }, origin)).toBe(false)
        expect(isNearOrigin({ ...camera, zoom: camera.zoom / ORIGIN.zoom / 1.01 }, origin)).toBe(false)
        expect(isNearOrigin({ ...camera, x: camera.x + (ORIGIN.reach + 1) / camera.zoom }, origin)).toBe(false)
        expect(isNearOrigin({ ...camera, x: camera.x + (ORIGIN.reach - 1) / camera.zoom }, origin)).toBe(true)
        // one step of the camera stays within the easy numbers of a fresh origin
        const next = getCameraAt(deep.canvas, (deepest?.lastStep ?? 0) + 1, stage, margins)
        expect(isNearOrigin(next, origin, ORIGIN.easyZoom, ORIGIN.easyReach)).toBe(true)
    })

    it('does not draw what a browser can not place', () => {
        const origin = getOriginAt(camera)
        const size = deep.canvas.sizes.get(deepest?.id ?? -1) ?? { width: 0, height: 0 }
        const rootId = deep.views.tree.rootId as number
        expect(canDraw(seeCanvasFrom(deep.canvas, origin).places.get(deepest?.id ?? -1)?.card as Place, size)).toBe(true)
        expect(canDraw(seeCanvasFrom(deep.canvas, origin).places.get(rootId)?.card as Place, size)).toBe(false)
        expect(canDraw(deep.canvas.places.get(rootId)?.card as Place, size)).toBe(true)
    })

    it('leaves the objects out when they are too far away', () => {
        const withObjects = layOut(`const list = [1, 2]
function down(n) {
  if (n <= 0) {
    return list.length
  }
  return down(n - 1)
}

let result = down(30)
`)
        const bottom = [...withObjects.views.tree.calls.values()].find(call => call.title === 'down(0)')
        const far = getCameraAt(withObjects.canvas, bottom?.firstStep ?? 0, stage, margins)
        expect(seeCanvasFrom(withObjects.canvas, getOriginAt(far)).shelf).toBeNull()
        const near = getCameraAt(withObjects.canvas, 0, stage, margins)
        expect(seeCanvasFrom(withObjects.canvas, getOriginAt(near)).shelf).toMatchObject({ scale: near.zoom })
    })
})

describe('the main program in the middle of the screen', () => {
    const rootId = views.tree.rootId as number
    const card = canvas.places.get(rootId)?.card as Place
    const steps = runEngine(fibonacci(8))
    const firstWithMemory = steps.findIndex(step => step.type === 'push_scope')

    it('opens memory with nothing in it when the main program gets its scope, one step before its variables', () => {
        const mainAt = (index: number) => views.at(index)?.layers[0] as Layer
        expect([firstWithMemory - 1, firstWithMemory, firstWithMemory + 1].map(index => [isMemoryOpen(mainAt(index)), mainAt(index).memory.length])).toEqual([[false, 0], [true, 0], [true, 2]])
    })

    it('shows only the code in the middle until the main program has a memory', () => {
        const camera = getCameraAt(canvas, firstWithMemory - 1, stage, margins)
        expect(firstWithMemory).toBeGreaterThan(0)
        expect(camera.x).toBeCloseTo(card.x + getCardWidth(canvas.metrics, false) / 2)
    })

    it('moves over to the code with its memory when memory opens, and zooms no further in or out', () => {
        const shut = getCameraAt(canvas, firstWithMemory - 1, stage, margins)
        const open = getCameraAt(canvas, firstWithMemory, stage, margins)
        expect(open.x).toBeCloseTo(card.x + canvas.metrics.cardWidth / 2)
        expect(open.x - shut.x).toBeCloseTo(getMemoryRoom(canvas.metrics) / 2)
        expect(open.zoom).toBe(shut.zoom)
    })

    it('gives a main program that never holds a variable room for its empty memory', () => {
        const plain = layOut('1 + 2\n')
        const size = plain.canvas.sizes.get(plain.views.tree.rootId as number)
        expect(size?.width).toBe(plain.canvas.metrics.cardWidth)
        expect(isMemoryOpen(plain.views.at(plain.last)?.layers[0] as Layer)).toBe(true)
    })

    describe('on a narrow screen, where memory stands under the code', () => {
        const phone = { width: 390, height: 640 }
        const narrow = layoutCanvas(views, fibonacci(8), true)
        const place = narrow.places.get(rootId)?.card as Place
        const room = narrow.sizes.get(rootId)?.height as number

        it('ends the card under its code until the main program has a memory', () => {
            const shut = getCardHeightAt(room, 8, narrow.metrics, false)
            expect(room - shut).toBe(getMemoryDrop(true))
            expect(getCardHeightAt(room, 8, narrow.metrics, true)).toBe(room)
            const camera = getCameraAt(narrow, firstWithMemory - 1, phone, margins)
            expect(camera.y + (margins.top - margins.bottom) / 2 / camera.zoom).toBeCloseTo(place.y + shut / 2)
        })

        it('moves down to the code with its memory when memory opens, and zooms no further in or out', () => {
            const shut = getCameraAt(narrow, firstWithMemory - 1, phone, margins)
            const open = getCameraAt(narrow, firstWithMemory, phone, margins)
            expect(open.y - shut.y).toBeCloseTo(getMemoryDrop(true) / 2)
            expect(open.x).toBeCloseTo(shut.x)
            expect(open.zoom).toBe(shut.zoom)
        })

        it('gives a main program that never holds a variable room for its empty memory', () => {
            const plain = createStepViews(runEngine('1 + 2\n'), '1 + 2\n')
            const laidOut = layoutCanvas(plain, '1 + 2\n', true)
            const size = laidOut.sizes.get(plain.tree.rootId as number)
            expect(size?.height).toBe(getCardHeightAt(0, 1, laidOut.metrics, false) + getMemoryDrop(true))
        })

        it('keeps a wide card as tall as its room, with memory shut or open', () => {
            expect(getCardHeightAt(500, 8, canvas.metrics, false)).toBe(500)
            expect(getMemoryDrop(false)).toBe(0)
        })
    })

    it('brings the objects into view with the first of them', () => {
        const withObjects = layOut('1 + 2\n[1, 2].length\n')
        const { canvas: laidOut } = withObjects
        const middle = (laidOut.places.get(withObjects.views.tree.rootId as number)?.card.x ?? 0) + laidOut.metrics.cardWidth / 2
        const firstWithObjects = Array.from({ length: withObjects.last + 1 }, (_, index) => index).find(index => (withObjects.views.at(index)?.objects.length ?? 0) > 0) as number
        expect(firstWithObjects).toBeGreaterThan(0)
        expect(getCameraAt(laidOut, firstWithObjects - 1, stage, margins).x).toBeCloseTo(middle)
        expect(getCameraAt(laidOut, firstWithObjects, stage, margins).x).toBeGreaterThan(middle)
    })
})
