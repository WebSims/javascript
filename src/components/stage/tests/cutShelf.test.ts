import { describe, expect, it } from 'vitest'
import { createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import { getShelfSize, layoutShelf } from '@/components/stage/geometry'

// A run with many objects draws some of them and counts the rest. The canvas keeps room for
// the column before any step is drawn: no step may need more.

const CODE = `const users = []
for (let i = 0; i < 40; i++) {
  users.push({ id: i, name: "user" + i, tags: [i, i + 1] })
}
const middle = users[20]
middle.tags.push(99)
function rename(user) {
  user.name = user.name.toUpperCase()
}
users.forEach(rename)
`

describe('the column of a run with many objects', () => {
    const run = createStepViews(runEngine(CODE), CODE)
    const room = Math.max(...run.shelfLoads.map(load => getShelfSize(load.objects, load.rows).height))

    it('fits the room the canvas keeps for it, at every step', () => {
        let tallest = 0
        for (let index = 0; index < run.length; index++) {
            const rects = layoutShelf(run.at(index)?.objects ?? [])
            const last = rects[rects.length - 1] as typeof rects[number] | undefined
            tallest = Math.max(tallest, last ? last.y + last.height : 0)
        }
        expect(tallest).toBeGreaterThan(0)
        expect(tallest).toBeLessThanOrEqual(room)
    })

    it('is no taller than about a screen and a half', () => {
        expect(room).toBeLessThan(1600)
    })

    it('has a short card for the objects that are not drawn', () => {
        const view = run.at(run.length - 1)
        const rects = layoutShelf(view?.objects ?? [])
        const heights = (view?.objects ?? []).flatMap((object, place) => object.more !== undefined ? [rects[place].height] : [])
        expect(heights.length).toBeGreaterThan(0)
        for (const height of heights) expect(height).toBeLessThan(40)
    })
})
