import { describe, expect, it } from 'vitest'
import { StepView, buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// A method that changes its array says what happens to the array, not only what it gives back.

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)
const sentencesOf = (code: string) => viewsOf(code).map(view => view.sentence)

const findView = (views: StepView[], start: string) => {
    const view = views.find(item => item.sentence.startsWith(start))
    if (!view) throw new Error(`No step starts with: ${start}`)
    return view
}

// The line the main program is on, as the card shows it.
const lineOf = (view: StepView) => view.layers[0].line

describe('push and unshift', () => {
    it('say what goes in, where, and how long the array is now', () => {
        const sentences = sentencesOf('const list = [3, 1]\nlist.push(9)\nlist.unshift("a", "b")\n')
        expect(sentences).toContain('push adds 9 to the end of list. It now has 3 items.')
        expect(sentences).toContain('unshift adds "a" and "b" to the start of list. It now has 5 items.')
    })

    it('say that an object goes in as a link, and count values that are long', () => {
        const sentences = sentencesOf('const ana = { name: "Ana" }\nconst team = []\nteam.push(ana)\nteam.push({ name: "Bartholomew", score: 12 }, ana)\n')
        expect(sentences).toContain('push adds a link to { name: "Ana" } to the end of team. It now has 1 item.')
        expect(sentences).toContain('push adds 2 new items to the end of team. It now has 3 items.')
    })

    it('fly each value from the code into its row', () => {
        const views = viewsOf('const n = 4\nconst list = [1]\nlist.push(n * 2, 7)\nlist.unshift(0)\n')
        const push = findView(views, 'push ')
        const ref = push.objects[0].ref
        expect(push.flights.map(flight => [flight.text, flight.to])).toEqual([
            ['8', { layerId: -1, place: 'object', ref, key: '1' }],
            ['7', { layerId: -1, place: 'object', ref, key: '2' }],
        ])
        expect(findView(views, 'unshift ').flights.map(flight => [flight.text, flight.to])).toEqual([['0', { layerId: -1, place: 'object', ref, key: '0' }]])
    })

    it('fly nothing for values that are spread into the call', () => {
        const view = findView(viewsOf('const list = [1]\nlist.push(...[2, 3])\n'), 'push ')
        expect(view.sentence).toBe('push adds 2 and 3 to the end of list. It now has 3 items.')
        expect(view.flights).toEqual([])
    })

    it('name the array by the code that leads to it', () => {
        const sentences = sentencesOf('class Bag {\n  items = []\n  add(item) {\n    this.items.push(item)\n  }\n}\nnew Bag().add(4)\n')
        expect(sentences).toContain('push adds 4 to the end of this.items. It now has 1 item.')
    })
})

describe('pop and shift', () => {
    it('say which item leaves and how many are left', () => {
        const sentences = sentencesOf('const list = [3, 1]\nlist.pop()\nlist.shift()\nlist.pop()\n')
        expect(sentences).toContain('pop takes the last item, 1, out of list. 1 item is left.')
        expect(sentences).toContain('shift takes the first item, 3, out of list. list is empty now.')
        expect(sentences).toContain('list is empty, so pop takes nothing out. It gives back undefined.')
    })

    it('say that the item is given back, where the line uses it', () => {
        const sentences = sentencesOf('const list = [3, 1]\nconst last = list.pop()\nconst first = list.shift()\n')
        expect(sentences).toContain('pop takes the last item out of list and gives it back: 1.')
        expect(sentences).toContain('shift takes the first item out of list and gives it back: 3.')
    })
})

describe('sort and reverse', () => {
    it('say that the array itself changes', () => {
        const sentences = sentencesOf('const list = ["b", "a"]\nlist.sort()\nconst same = list.reverse()\n')
        expect(sentences).toContain('sort puts the items of list in order. No new array is made.')
        expect(sentences).toContain('reverse turns the order of list around. It gives back the same array, not a copy.')
    })

    it('show the new order of an array that has no name', () => {
        expect(sentencesOf('const list = [1, 2].reverse()\n')).toContain('reverse turns the order of the array around: [2, 1].')
    })
})

describe('splice', () => {
    it('says which places lose their items and what goes in', () => {
        const sentences = sentencesOf('const list = [1, 2, 3, 4, 5]\nlist.splice(1, 1)\nlist.splice(0, 2, "a")\nlist.splice(-1, 0, 7, 8)\n')
        expect(sentences).toContain('splice takes the item at place 1 out of list.')
        expect(sentences).toContain('splice takes the items at places 0 and 1 out of list and puts "a" there.')
        expect(sentences).toContain('splice puts 7 and 8 into list at place 2.')
    })

    it('says that it gives back what it took out, where the line uses it', () => {
        expect(sentencesOf('const list = [1, 2, 3]\nconst out = list.splice(0, 2)\n')).toContain('splice takes the items at places 0 and 1 out of list. It gives back what it took out, as a new array: [1, 2].')
    })

    it('flies the new items into their rows', () => {
        const view = findView(viewsOf('const list = [1, 2]\nlist.splice(1, 0, "x")\n'), 'splice ')
        expect(view.flights.map(flight => [flight.text, flight.to.place === 'object' && flight.to.key])).toEqual([['"x"', '1']])
    })
})

describe('a call that changes an object, on a line of its own', () => {
    it('stays as code: nothing uses its answer', () => {
        const views = viewsOf('const list = [1]\nlist.push(2)\nlist.pop()\nlist.splice(0, 1)\nconst ages = new Map()\nages.set("Ana", 9)\n')
        expect(lineOf(findView(views, 'push '))).toContain('.push(2)')
        expect(lineOf(findView(views, 'pop '))).toContain('.pop()')
        expect(lineOf(findView(views, 'splice '))).toContain('.splice(0, 1)')
        expect(lineOf(findView(views, 'ages.set'))).toContain('.set("Ana", 9)')
    })

    it('turns into its answer where the line goes on with it', () => {
        const views = viewsOf('const list = [1]\nconst size = list.push(2)\n')
        expect(lineOf(findView(views, 'push '))).toBe('const size = 2')
    })
})
