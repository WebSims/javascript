import { describe, expect, it } from 'vitest'
import { createStepViews, parseCode, runProgram } from '@/core'
import { getCameraAt, getScrollRect, isCopyInSight, layoutCanvas } from '@/components/stage/canvas'
import { ROLL, SCROLL, cutScrollLines, getAround, getMainScript, getScrollLines, layoutScrolls, routePress, routeSpirit } from '@/components/stage/paper'

const PROGRAM = `const kit = {
    twice(n) {
        return n * 2
    },
}
function add(a, b) {
    return a + b
}
let other = n => n
other = null
const sum = add(1, 2)
console.log(sum)`

const lay = (code: string, isNarrow = false) => {
    const views = createStepViews(runProgram(parseCode(code)), code)
    return { views, canvas: layoutCanvas(views, code, isNarrow) }
}

describe('the code on a scroll', () => {
    it('moves to the left as far as all of it can go', () => {
        const start = PROGRAM.indexOf('twice')
        const lines = getScrollLines(PROGRAM, [start, PROGRAM.indexOf('},') + 1])
        expect(lines.map(line => PROGRAM.slice(...line))).toEqual(['twice(n) {', '    return n * 2', '}'])
    })

    it('cuts long code and counts the lines it leaves out', () => {
        const code = Array.from({ length: 30 }, (_, index) => `line${index}`).join('\n')
        const cut = cutScrollLines(code, { range: [0, code.length] })
        expect(cut.lines).toHaveLength(SCROLL.maxLines - 1)
        expect(cut.lines.length + cut.more).toBe(30)
        // the main program has more room
        expect(cutScrollLines(code, getMainScript(code)).lines).toHaveLength(SCROLL.main.maxLines - 1)
    })
})

describe('where the scrolls stand', () => {
    it('is beside the main program, clear of it and of the calls', () => {
        const { views, canvas } = lay(PROGRAM)
        const room = canvas.scrollsRect
        const main = canvas.places.get(0)?.card
        if (!room || !main) throw new Error('nothing laid out')
        expect(room.x + room.width).toBeLessThan(main.x - ROLL.side)
        // the scroll of the main program is the first of them, beside its card
        expect(canvas.sourceRect.y).toBe(main.y)
        expect(room.y).toBe(canvas.sourceRect.y + canvas.sourceRect.height + SCROLL.between)
        for (const [id, place] of canvas.places) if (id !== 0) expect(place.box.y).toBeGreaterThan(room.y + room.height)
        // no step needs more room than was made
        for (let index = 0; index < views.length; index++) {
            const rects = layoutScrolls(PROGRAM, views.at(index)?.scrolls ?? [], canvas.scrollWidth, false)
            for (const rect of rects) expect(rect.y + rect.height).toBeLessThanOrEqual(room.height + 0.01)
        }
    })

    it('is over the main program on a phone, and a new one never moves the others', () => {
        const { views, canvas } = lay(PROGRAM, true)
        const room = canvas.scrollsRect
        expect((room?.y ?? 0) + (room?.height ?? 0)).toBeLessThan(canvas.sourceRect.y)
        expect(canvas.sourceRect.y + canvas.sourceRect.height).toBeLessThan(canvas.places.get(0)?.card.y ?? 0)
        const scrolls = views.scrollLoads[views.scrollLoads.length - 1]
        const all = layoutScrolls(PROGRAM, scrolls, 200, true)
        expect(all.slice(0, 1)).toEqual(layoutScrolls(PROGRAM, scrolls.slice(0, 1), 200, true))
    })

    it('comes into view with the main program', () => {
        const { views, canvas } = lay(PROGRAM)
        const stage = { width: 1440, height: 740 }
        const camera = getCameraAt(canvas, views.length - 1, stage, { x: 28, top: 56, bottom: 24 })
        expect(camera.x - stage.width / 2 / camera.zoom).toBeLessThan(canvas.scrollsRect?.x ?? 0)
    })
})

describe('the line from a spirit to its scroll', () => {
    it('goes round the card, over none of its code', () => {
        const { canvas } = lay(PROGRAM)
        const place = canvas.places.get(0)?.card
        const size = canvas.sizes.get(0)
        if (!place || !size) throw new Error('nothing laid out')
        const around = getAround(place, size, canvas.metrics)
        const spirit = { x: around.lane + 60, y: place.y + 100, width: 30, height: 30 }
        const { path, end } = routeSpirit(spirit, canvas.sourceRect, false, around)
        const dots = [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)])
        const code = { left: place.x, right: around.lane - 1, top: place.y, bottom: place.y + size.height }
        expect(dots.some(([x, y]) => x > code.left && x < code.right && y > code.top && y < code.bottom)).toBe(false)
        expect(end.x).toBe(canvas.sourceRect.x + canvas.sourceRect.width)
    })
})

describe('a call', () => {
    const STAGE = { width: 1440, height: 740 }
    const MARGINS = { x: 28, top: 56, bottom: 24 }
    const DEEP = 'function count(n) {\n  if (n === 0) return 0\n  return count(n - 1)\n}\ncount(3)'
    const callsOf = (views: ReturnType<typeof lay>['views']) => Array.from({ length: views.length }, (_, index) => index).filter(index => views.at(index)?.calling)

    it('sends its light under the line of the call and beside the scrolls, over no code', () => {
        const card = { x: 300, y: 0, width: 400, height: 300 }
        const scroll = { x: 0, y: 200, width: 200, height: 100 }
        const path = routePress({ x: 400, y: 90 }, 105, card, scroll, false, 1)
        const dots = [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)])
        expect(dots[0]).toEqual([400, 90])
        expect(dots[dots.length - 1][0]).toBe(200)
        // on the card it is on the gap under the line, and off it it stands clear of the scroll
        expect(dots.slice(1).filter(([x]) => x > card.x).every(([, y]) => y >= 90 && y <= 105)).toBe(true)
        expect(dots.every(([x]) => x >= 200)).toBe(true)
    })

    it('shows the scroll it runs, and its card comes out of it', () => {
        const { views, canvas } = lay(DEEP)
        const [first] = callsOf(views)
        const camera = getCameraAt(canvas, first, STAGE, MARGINS)
        const view = views.at(first)
        const scroll = view && getScrollRect(canvas, view, view.calling?.ref)
        if (!scroll) throw new Error('no scroll')
        expect(scroll.x).toBeGreaterThan(camera.x - STAGE.width / 2 / camera.zoom)
        expect(isCopyInSight(canvas, first + 1, STAGE, MARGINS)).toBe(true)
        // the step after that opens no card
        expect(isCopyInSight(canvas, first + 2, STAGE, MARGINS)).toBe(false)
    })

    it('opens its card out of the call when the scroll is far bigger than the card', () => {
        const { views, canvas } = lay(DEEP)
        const calls = callsOf(views)
        expect(isCopyInSight(canvas, calls[calls.length - 1] + 1, STAGE, MARGINS)).toBe(false)
    })
})
