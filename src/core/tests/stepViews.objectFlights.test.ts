import { describe, expect, it } from 'vitest'
import { StepView, buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)

const findView = (views: StepView[], start: string) => {
    const view = views.find(item => item.sentence.startsWith(start))
    if (!view) throw new Error(`No step starts with: ${start}`)
    return view
}

const CODE = `const user = { name: "Ana", age: 30 }
const tags = ["new", "vip"]
user.age = 31
user.tags = tags
let first = tags[0]
let who = user.name
let miss = user.email
let far = tags[5]
tags[1] = "gold"
user.age++
user["age"] += 1
const empty = {}
`

describe('values that travel into a new object', () => {
    const views = viewsOf(CODE)

    it('says that a new object or array is made', () => {
        expect(findView(views, 'A new object is made').sentence).toBe('A new object is made: { name: "Ana", age: 30 }.')
        expect(findView(views, 'A new array is made').sentence).toBe('A new array is made: ["new", "vip"].')
        expect(findView(views, 'A new, empty').sentence).toBe('A new, empty object is made.')
    })

    it('flies each value from the code into its row', () => {
        const view = findView(views, 'A new object is made')
        const ref = view.objects[0].ref
        expect(view.flights).toEqual([
            { kind: 'write', text: '"Ana"', type: 'string', from: { layerId: 0, place: 'code', range: [21, 26] }, to: { layerId: -1, place: 'object', ref, key: 'name' } },
            { kind: 'write', text: '30', type: 'number', from: { layerId: 0, place: 'code', range: [33, 35] }, to: { layerId: -1, place: 'object', ref, key: 'age' } },
        ])
        const array = findView(views, 'A new array is made')
        expect(array.flights.map(flight => flight.to)).toEqual([
            { layerId: -1, place: 'object', ref: array.objects[1].ref, key: '0' },
            { layerId: -1, place: 'object', ref: array.objects[1].ref, key: '1' },
        ])
    })

    it('says that a variable holds a link to the object, not the object', () => {
        expect(findView(views, 'user now holds').sentence).toBe('user now holds a link to { name: "Ana", age: 30 }.')
        expect(findView(views, 'tags now holds').sentence).toBe('tags now holds a link to ["new", "vip"].')
        expect(findView(views, 'user is').sentence).toBe('user is a link to { name: "Ana", age: 30 }.')
        expect(findView(views, 'first now holds').sentence).toBe('first now holds "new".')
    })
})

describe('values that travel to and from the rows of an object', () => {
    const views = viewsOf(CODE)
    const user = views[views.length - 1].objects[0].ref
    const tags = views[views.length - 1].objects[1].ref

    it('flies a written value from the code to the row of its property', () => {
        const view = findView(views, 'user.age now holds 31')
        expect(view.flights).toHaveLength(1)
        expect(view.flights[0]).toMatchObject({ kind: 'write', text: '31', from: { layerId: 0, place: 'code' }, to: { layerId: -1, place: 'object', ref: user, key: 'age' } })
        expect(findView(views, 'tags[1] now holds').flights[0]).toMatchObject({ kind: 'write', text: '"gold"', to: { place: 'object', ref: tags, key: '1' } })
    })

    it('flies a link into a row, and says it is a link', () => {
        const view = findView(views, 'user gets a new property, tags')
        expect(view.sentence).toBe('user gets a new property, tags: a link to the same array as tags. Nothing is copied.')
        expect(view.flights[0]).toMatchObject({ kind: 'write', type: 'array', ref: tags, to: { place: 'object', ref: user, key: 'tags' } })
    })

    it('flies a read value from its row into the code, and names the part as the code writes it', () => {
        const view = findView(views, 'user.name is')
        expect(view.sentence).toBe('user.name is "Ana".')
        expect(view.flights).toHaveLength(1)
        expect(view.flights[0]).toMatchObject({ kind: 'read', text: '"Ana"', type: 'string', from: { layerId: -1, place: 'object', ref: user, key: 'name' }, to: { layerId: 0, place: 'code' } })
        expect(CODE.slice(...(view.flights[0].to as { range: [number, number] }).range)).toBe('user.name')
        expect(findView(views, 'tags[0] is').flights[0]).toMatchObject({ kind: 'read', text: '"new"', from: { place: 'object', ref: tags, key: '0' } })
    })

    it('says why a read gives undefined when nothing is there, and flies nothing', () => {
        const property = findView(views, 'user.email is')
        expect(property.sentence).toBe('user.email is undefined: the object has no email.')
        expect(property.flights).toEqual([])
        const item = findView(views, 'tags[5] is')
        expect(item.sentence).toBe('tags[5] is undefined: the array has no item 5. Its 2 items are at places 0 to 1.')
        expect(item.flights).toEqual([])
    })

    it('flies the new value of ++ and += to the row', () => {
        expect(findView(views, 'The ++ adds 1 to user.age').flights[0]).toMatchObject({ kind: 'write', text: '32', to: { place: 'object', ref: user, key: 'age' } })
        const shorthand = findView(views, '+= changes user["age"]')
        expect(shorthand.sentence).toBe('+= changes user["age"] using the right side. 32 + 1 is 33, so user["age"] now holds 33.')
        expect(shorthand.flights[0]).toMatchObject({ kind: 'write', text: '33', to: { place: 'object', ref: user, key: 'age' } })
    })
})

describe('reads that have no row to come from', () => {
    const views = viewsOf(`const list = [1, 2]
let size = list.length
let word = "abc"
let count = word.length
const point = { get x() { return 1 } }
let x = point.x
const big = [1, 2, 3, 4, 5, 6, 7]
const copy = [...list]
`)

    it('flies nothing for the length of an array or a text', () => {
        expect(findView(views, 'list.length is').sentence).toBe('list.length is 2: the array has 2 items.')
        expect(findView(views, 'list.length is').flights).toEqual([])
        expect(findView(views, 'word.length is').flights).toEqual([])
    })

    it('flies nothing from a getter: its function gives the value', () => {
        const view = views.find(item => item.sentence.includes('is replaced by its answer, 1'))
        expect(view?.flights.some(flight => flight.from.place === 'object')).toBe(false)
    })

    it('makes a big object without flights, and a copy with flights from the rows it copies', () => {
        const made = views.filter(item => item.sentence.startsWith('A new array is made'))
        expect(made.map(item => item.sentence)).toEqual([
            'A new array is made: [1, 2].',
            'A new array is made: [1, 2, 3, 4, 5, 6, 7].',
            'A new array is made: [1, 2]. The ... copies each item of list.',
        ])
        expect(made.map(item => item.flights.length)).toEqual([2, 0, 2])
        expect(made[2].flights.every(flight => flight.from.place === 'object' && flight.to.place === 'object')).toBe(true)
    })
})
