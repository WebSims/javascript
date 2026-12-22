import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// map, filter, reduce and the like call a function for each item. The sentences say which item
// a call is for, what the built-in does with the answer, and what it made in the end.

const sentencesOf = (code: string) => buildStepViews(runEngine(code), code).map(view => view.sentence)

describe('map', () => {
    const sentences = sentencesOf('const prices = [5, 12]\nconst doubled = prices.map(price => price * 2)\n')

    it('says which item each call is for, and that the card waits only once', () => {
        expect(sentences).toContain('map takes the first item, 5, and calls function(5). The main program waits until map is done.')
        expect(sentences).toContain('map takes the next item, 12, and calls function(12).')
    })

    it('says where each answer goes, and what map made', () => {
        expect(sentences).toContain('The function(5) card is finished. map puts its answer, 10, in the new array.')
        expect(sentences).toContain('map is done. It made a new array from the answers: [10, 24].')
    })

    it('keeps the rule for a function without a return', () => {
        expect(sentencesOf('const twice = [1].map(n => { n * 2 })\n')).toContain('The function(1) card is finished. It has no return, so map gets undefined.')
    })
})

describe('filter', () => {
    it('says which items it keeps and which it leaves out', () => {
        const sentences = sentencesOf('const big = [5, 12].filter(price => price > 6)\n')
        expect(sentences).toContain('The function(5) card is finished. Its answer is false, so filter leaves 5 out.')
        expect(sentences).toContain('The function(12) card is finished. Its answer is true, so filter keeps 12.')
        expect(sentences).toContain('filter is done. It made a new array of the items it kept: [12].')
    })

    it('says how an answer that is no true or false counts', () => {
        const sentences = sentencesOf('const kept = [{ age: 9 }, { age: 0 }].filter(person => person.age)\n')
        expect(sentences).toContain('filter takes the first item, { age: 9 }, and calls function(object). The main program waits until filter is done.')
        expect(sentences).toContain('The function(object) card is finished. Its answer, 9, counts as true, so filter keeps { age: 9 }.')
        expect(sentences).toContain('The function(object) card is finished. Its answer, 0, counts as false, so filter leaves { age: 0 } out.')
    })

    it('says that nothing was kept', () => {
        expect(sentencesOf('const none = [5].filter(price => price > 6)\n')).toContain('filter is done. It kept no item, so the new array is empty.')
    })

    it('does not spell out a long item', () => {
        const sentences = sentencesOf('const kept = [{ name: "Bartholomew", city: "Amsterdam" }].filter(person => true)\n')
        expect(sentences).toContain('filter takes the first item and calls function(object). The main program waits until filter is done.')
        expect(sentences).toContain('The function(object) card is finished. Its answer is true, so filter keeps this item.')
    })
})

describe('reduce', () => {
    it('says what the two values of each call are', () => {
        const sentences = sentencesOf('const total = [5, 12].reduce((sum, price) => sum + price, 0)\n')
        expect(sentences).toContain('reduce calls function(0, 5): 0 is the start value, 5 the first item. The main program waits until reduce is done.')
        expect(sentences).toContain('The function(0, 5) card is finished. reduce keeps its answer, 5, as the result so far.')
        expect(sentences).toContain('reduce calls function(5, 12): 5 is the result so far, 12 the next item.')
        expect(sentences).toContain('reduce is done. Its answer is 17, the last result.')
    })

    it('starts with the first two items when the code gives no start value', () => {
        const sentences = sentencesOf('const total = [5, 12, 8].reduce((a, b) => a + b)\n')
        expect(sentences).toContain('reduce calls function(5, 12): 5 is the first item, 12 the next one. The main program waits until reduce is done.')
        expect(sentences).toContain('reduce calls function(17, 8): 17 is the result so far, 8 the next item.')
    })
})

describe('find, some and every', () => {
    it('say when they stop and when they go on', () => {
        const sentences = sentencesOf('const list = [5, 12, 8]\nconst big = list.find(n => n > 6)\nconst any = list.some(n => n > 6)\nconst all = list.every(n => n > 6)\n')
        expect(sentences).toContain('The function(5) card is finished. Its answer is false, so find goes on.')
        expect(sentences).toContain('The function(12) card is finished. Its answer is true, so find stops here.')
        expect(sentences).toContain('find is done. Its answer is 12, the first item that got true.')
        expect(sentences).toContain('The function(12) card is finished. Its answer is true, so some stops here.')
        expect(sentences).toContain('some is done. Its answer is true: an item got true.')
        expect(sentences).toContain('The function(5) card is finished. Its answer is false, so every stops here.')
        expect(sentences).toContain('every is done. Its answer is false: an item got false.')
    })

    it('say that no item got true', () => {
        const sentences = sentencesOf('const list = [5]\nconst big = list.find(n => n > 6)\nconst at = list.findIndex(n => n > 6)\nconst any = list.some(n => n > 6)\n')
        expect(sentences).toContain('find is done. No item got true, so its answer is undefined.')
        expect(sentences).toContain('findIndex is done. No item got true, so its answer is -1.')
        expect(sentences).toContain('some is done. Its answer is false: no item got true.')
    })
})

describe('forEach', () => {
    it('says that it needs no answer', () => {
        const sentences = sentencesOf('[5, 12].forEach((price, place) => { console.log(place, price) })\n')
        expect(sentences).toContain('forEach takes the first item, 5, and calls function(5, 0). The main program waits until forEach is done.')
        expect(sentences).toContain('The function(12, 1) card is finished. forEach needs no answer.')
    })

    it('keeps the plain words for a map or a set', () => {
        const sentences = sentencesOf('const ages = new Map([["Ana", 9]])\nages.forEach(age => { console.log(age) })\n')
        expect(sentences).toContain('forEach calls function(9). The main program waits until forEach is done.')
    })
})

// The rows that are marked as the item a loop or a built-in is at, per step: "ref:key".
const currentOf = (code: string) => buildStepViews(runEngine(code), code).map(view => ({
    sentence: view.sentence,
    flights: view.flights,
    current: view.objects.flatMap(object => object.entries.filter(entry => entry.isCurrent).map(entry => entry.key)),
}))

describe('the item a call is for', () => {
    const views = currentOf('const prices = [5, 12]\nconst big = prices.filter(price => price > 6)\nconsole.log(big)\n')
    const at = (start: string) => {
        const view = views.find(item => item.sentence.startsWith(start))
        if (!view) throw new Error(`No step starts with: ${start}`)
        return view
    }

    it('flies from its row in the array into the function', () => {
        const flight = at('function(12) gets its own memory').flights[0]
        expect(flight.kind).toBe('argument')
        expect(flight.text).toBe('12')
        expect(flight.from).toMatchObject({ place: 'object', key: '1' })
    })

    it('is marked in the array from the call to the end of its card', () => {
        expect(at('Next: put').current).toEqual([])
        expect(at('filter takes the first item').current).toEqual(['0'])
        expect(at('Is 5 greater than 6?').current).toEqual(['0'])
        expect(at('The function(5) card is finished').current).toEqual(['0'])
        expect(at('filter takes the next item').current).toEqual(['1'])
        expect(at('filter is done').current).toEqual([])
    })

    it('flies both values of the first call of a reduce without a start value', () => {
        const calls = currentOf('const sum = [5, 12, 8].reduce((a, b) => a + b)\n').filter(view => view.sentence.includes('gets its own memory'))
        expect(calls[0].flights.map(flight => flight.from.place === 'object' && flight.from.key)).toEqual(['0', '1'])
        expect(calls[1].flights.map(flight => flight.from.place === 'object' && flight.from.key)).toEqual([false, '2'])
    })
})

describe('the item a for...of loop is at', () => {
    it('is marked from the step that hands it over until the next item is handed over', () => {
        const views = currentOf('const list = [4, 7]\nfor (const n of list) {\n  console.log(n)\n}\nconsole.log(list)\n')
        const marks = views.map(view => view.current.join())
        const first = views.findIndex(view => view.sentence === 'n now holds 4, the first item of list.')
        const second = views.findIndex(view => view.sentence === 'n now holds 7, the next item of list.')
        expect(marks[first - 1]).toBe('')
        expect(marks.slice(first, second).every(mark => mark === '0')).toBe(true)
        expect(marks[second]).toBe('1')
        expect(marks[marks.length - 1]).toBe('')
    })
})

describe('the card of a function a built-in calls', () => {
    it('says that the built-in waits for the answer, not the line that called the built-in', () => {
        const sentences = sentencesOf('const prices = [5, 12]\nconst total = prices.reduce((sum, price) => sum + price, 0)\nconst big = prices.find(price => price > 6)\n')
        expect(sentences).toContain('A new card opens for function(0, 5). reduce waits for its answer.')
        expect(sentences).toContain('A new card opens for function(5). find waits for its answer.')
        expect(sentences.join(' ')).not.toContain('The main program waits for its answer.')
    })

    it('says that forEach only waits until the function is done', () => {
        const sentences = sentencesOf('const prices = [5]\nprices.forEach(price => {\n  console.log(price)\n})\n')
        expect(sentences).toContain('A new card opens for function(5). forEach waits until it is done.')
    })

    it('names the built-in inside another function too', () => {
        const sentences = sentencesOf('function sum(list) {\n  return list.reduce((a, b) => a + b, 0)\n}\nsum([1, 2])\n')
        expect(sentences).toContain('A new card opens for function(0, 1). reduce waits for its answer.')
    })

    it('keeps the caller for a call the code makes itself', () => {
        const sentences = sentencesOf('function twice(n) {\n  return n * 2\n}\nconst four = twice(2)\n')
        expect(sentences).toContain('A new card opens for twice(2). The main program waits for its answer.')
    })
})
