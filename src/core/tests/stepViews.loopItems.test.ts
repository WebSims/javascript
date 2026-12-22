import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)
// the steps at which a variable gets a value, as the sentence and where the value flies from
const writesOf = (code: string, name: string) => viewsOf(code)
    .filter(view => view.sentence.startsWith(`${name} now holds`))
    .map(view => ({ sentence: view.sentence, from: view.flights.map(flight => flight.from) }))

describe('the variable of a for...of loop', () => {
    it('gets each item out of the array the loop goes through', () => {
        const code = 'const prices = [4, 10, 6]\nfor (const price of prices) {\n  price\n}\n'
        const writes = writesOf(code, 'price')
        expect(writes.map(write => write.sentence)).toEqual([
            'price now holds 4, the first item of prices.',
            'price now holds 10, the next item of prices.',
            'price now holds 6, the next item of prices.',
        ])
        expect(writes.map(write => write.from)).toMatchObject([
            [{ place: 'object', key: '0' }],
            [{ place: 'object', key: '1' }],
            [{ place: 'object', key: '2' }],
        ])
        const refs = writes.flatMap(write => write.from).map(anchor => anchor.place === 'object' && anchor.ref)
        expect(new Set(refs).size).toBe(1)
    })

    it('lands in the variable of the loop', () => {
        const code = 'const prices = [4]\nfor (const price of prices) {\n  price\n}\n'
        const view = viewsOf(code).find(item => item.sentence.startsWith('price now holds'))
        expect(view?.flights).toMatchObject([{ kind: 'write', text: '4', to: { place: 'memory', name: 'price' } }])
    })

    it('counts the rounds of each loop on its own, and from the start when the loop runs again', () => {
        const code = `const rows = [1, 2]
const letters = ["a", "b"]
function walk() {
  for (const row of rows) {
    for (const letter of letters) {
      letter
    }
  }
}
walk()
walk()
`
        const first = '"a", the first item of letters.'
        const next = '"b", the next item of letters.'
        expect(writesOf(code, 'letter').map(write => write.sentence.replace('letter now holds ', ''))).toEqual([first, next, first, next, first, next, first, next])
        expect(writesOf(code, 'row').map(write => write.sentence)).toEqual([
            'row now holds 1, the first item of rows.',
            'row now holds 2, the next item of rows.',
            'row now holds 1, the first item of rows.',
            'row now holds 2, the next item of rows.',
        ])
    })

    it('starts over after a loop that was left early', () => {
        const code = `const list = [1, 2, 3]
function find() {
  for (const item of list) {
    if (item === 2) return item
  }
}
find()
for (const item of list) {
  if (item === 1) break
}
for (const item of list) {
  item
}
`
        expect(writesOf(code, 'item').map(write => write.sentence.replace('item now holds ', ''))).toEqual([
            '1, the first item of list.',
            '2, the next item of list.',
            '1, the first item of list.',
            '1, the first item of list.',
            '2, the next item of list.',
            '3, the next item of list.',
        ])
    })

    it('says no more than before when the items do not come out of an array in a variable', () => {
        const literal = writesOf('for (const n of [1, 2]) {\n  n\n}\n', 'n')
        expect(literal.map(write => write.sentence)).toEqual(['n now holds 1.', 'n now holds 2.'])
        expect(literal.flatMap(write => write.from)).toEqual([])
    })

    it('says which letter of a text the variable gets, and lets it fly out of the text', () => {
        const text = writesOf('const word = "hi"\nfor (const letter of word) {\n  letter\n}\n', 'letter')
        expect(text.map(write => write.sentence)).toEqual(['letter now holds "h", the first letter of word.', 'letter now holds "i", the next letter of word.'])
        expect(text.flatMap(write => write.from)).toMatchObject([{ place: 'memory', name: 'word' }, { place: 'memory', name: 'word' }])
    })

    it('says which property name of an object the variable gets, and lets it fly out of its row', () => {
        const keys = writesOf('const user = { name: "Ana", age: 9 }\nfor (const key in user) {\n  key\n}\n', 'key')
        expect(keys.map(write => write.sentence)).toEqual(['key now holds "name", the first property name of user.', 'key now holds "age", the next property name of user.'])
        expect(keys.flatMap(write => write.from)).toMatchObject([{ place: 'object', key: 'name' }, { place: 'object', key: 'age' }])
    })

    it('says no more than before when the array changed under the loop', () => {
        const code = 'const list = [1, 2]\nfor (const n of list) {\n  list.shift()\n}\n'
        expect(writesOf(code, 'n').map(write => write.sentence)).toEqual(['n now holds 1, the first item of list.'])
    })
})
