import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// Objects as a beginner meets them: two names for one object, a copy made with `...`, a
// property that is taken out, and the questions `===` and `in` ask.

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)
const sentencesOf = (code: string) => viewsOf(code).map(view => view.sentence)

// the rows a step's flights go between, like 'age>age' (from a row) or 'code>name' (from the code)
const flightsOf = (code: string, start: string) => {
    const view = viewsOf(code).filter(item => item.sentence.startsWith(start)).pop()
    return view?.flights.map(flight => `${'key' in flight.from ? flight.from.key : flight.from.place}>${'key' in flight.to ? flight.to.key : flight.to.place}`)
}

describe('an object or an array on the right of an =', () => {
    it('is called what it is', () => {
        expect(sentencesOf('const cat = { name: "Tom", age: 3 }\n')).toContain('Next: put the object { name: "Tom", age: 3 } in cat.')
        expect(sentencesOf('const list = [1, 2]\n')).toContain('Next: put the array [1, 2] in list.')
    })

    it('is called empty when it holds nothing', () => {
        expect(sentencesOf('const empty = {}\n')).toContain('Next: put an empty object in empty.')
        expect(sentencesOf('const list = []\n')).toContain('Next: put an empty array in list.')
    })
})

describe('a copy made with ...', () => {
    const CAT = 'const cat = { name: "Tom", age: 3 }\n'

    it('gets each value from the row it is copied from', () => {
        expect(flightsOf(`${CAT}const copy = { ...cat }\n`, 'A new object is made')).toEqual(['name>name', 'age>age'])
    })

    it('gets a property that is written after the ... from the code', () => {
        expect(flightsOf(`${CAT}const copy = { ...cat, name: "Kit" }\n`, 'A new object is made')).toEqual(['age>age', 'code>name'])
    })

    it('gets a property that the ... writes again from the row', () => {
        expect(flightsOf(`${CAT}const copy = { name: "Kit", id: 7, ...cat }\n`, 'A new object is made')).toEqual(['code>id', 'name>name', 'age>age'])
    })

    it('puts the items of an array at their new places', () => {
        expect(flightsOf('const list = [1, 2]\nconst more = [0, ...list, 3]\n', 'A new array is made')).toEqual(['code>0', '0>1', '1>2', 'code>3'])
    })

    it('copies from two objects', () => {
        expect(flightsOf('const a = { x: 1 }\nconst b = { x: 2, y: 3 }\nconst both = { ...a, ...b }\n', 'A new object is made')).toEqual(['x>x', 'y>y'])
    })

    it('stops at letters of a text: their places are not rows', () => {
        expect(flightsOf('const word = "hi"\nconst letters = [0, ...word, 9]\n', 'A new array is made')).toEqual(['code>0'])
    })

    it('does not fill the air with more values than a big object gets', () => {
        expect(flightsOf('const list = [1, 2, 3, 4, 5, 6, 7]\nconst copy = [...list]\n', 'A new array is made')).toEqual([])
    })
})

describe('two names for one object', () => {
    const SAME = 'const cat = { name: "Tom", age: 3 }\nconst same = cat\n'

    it('says why === is true', () => {
        expect(sentencesOf(`${SAME}console.log(cat === same)\n`)).toContain('Is cat equal to same? Yes: both link to the same object.')
    })

    it('says why !== is false', () => {
        expect(sentencesOf(`${SAME}console.log(cat !== same)\n`)).toContain('Is cat not equal to same? No: both link to the same object.')
    })

    it('says that a property taken out is gone for the other name too', () => {
        expect(sentencesOf(`${SAME}delete cat.age\n`)).toContain('cat.age is taken out of the object. same links to the same object, so it changes too.')
    })

    it('says nothing more when no other name leads there', () => {
        expect(sentencesOf('const cat = { name: "Tom", age: 3 }\ndelete cat.age\n')).toContain('cat.age is taken out of the object.')
    })
})

describe('questions about the properties of an object', () => {
    const CAT = 'const cat = { name: "Tom" }\n'

    it('says what in asks', () => {
        expect(sentencesOf(`${CAT}console.log("age" in cat)\n`)).toContain('"age" in cat is false: cat has no property named "age".')
        expect(sentencesOf(`${CAT}console.log("name" in cat)\n`)).toContain('"name" in cat is true: cat has a property named "name".')
    })

    it('says what Object.keys, values and entries make', () => {
        expect(sentencesOf(`${CAT}const keys = Object.keys(cat)\n`)).toContain('Object.keys(cat) makes a new array of the property names: ["name"].')
        expect(sentencesOf(`${CAT}const values = Object.values(cat)\n`)).toContain('Object.values(cat) makes a new array of the values: ["Tom"].')
        expect(sentencesOf(`${CAT}const pairs = Object.entries(cat)\n`)).toContain('Object.entries(cat) makes a new array of pairs: each pair is a property name and its value.')
    })
})
