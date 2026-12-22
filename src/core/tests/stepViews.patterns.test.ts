import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// `const { name, age } = user` takes values out of an object. Each step says where its value
// comes from, and the value flies out of its row.

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)

const sentencesOf = (code: string) => viewsOf(code).map(view => view.sentence)

const at = (views: ReturnType<typeof viewsOf>, start: string) => {
    const view = views.find(item => item.sentence.startsWith(start))
    if (!view) throw new Error(`No step starts with: ${start}`)
    return view
}

describe('a pattern in a declaration', () => {
    it('says which names take their value out of what', () => {
        const sentences = sentencesOf('const user = { name: "Ana", age: 9 }\nconst { name, age } = user\n')
        expect(sentences).toContain('Next: take name and age out of user.')
        expect(sentences).toContain('name now holds "Ana", from user.name.')
        expect(sentences).toContain('age now holds 9, from user.age.')
    })

    it('says the place of an item of an array', () => {
        const sentences = sentencesOf('const prices = [5, 12, 8]\nconst [first, , third] = prices\n')
        expect(sentences).toContain('Next: take first and third out of prices.')
        expect(sentences).toContain('first now holds 5, from prices[0].')
        expect(sentences).toContain('third now holds 8, from prices[2].')
    })

    it('says the property a new name reads', () => {
        expect(sentencesOf('const user = { city: "Rome" }\nconst { city: town } = user\n')).toContain('town now holds "Rome", from user.city.')
    })

    it('says that the value after the = is used when nothing is there', () => {
        const sentences = sentencesOf('const user = { city: "Rome" }\nconst { city = "?", zip = "none" } = user\n')
        expect(sentences).toContain('city now holds "Rome", from user.city.')
        expect(sentences).toContain('zip now holds "none", the value after the =: user.zip is undefined.')
    })

    it('says that the rest is a new array or a new object', () => {
        expect(sentencesOf('const prices = [5, 12, 8]\nconst [head, ...rest] = prices\n')).toContain('rest now holds a link to [12, 8]: a new array with the items that are left.')
        expect(sentencesOf('const user = { name: "Ana", age: 9 }\nconst { name, ...others } = user\n')).toContain('others now holds a link to { age: 9 }: a new object with the properties that are left.')
    })

    it('follows a pattern inside a pattern', () => {
        const sentences = sentencesOf('const data = { list: [1, 2], who: { id: 7 } }\nconst { list: [one], who: { id } } = data\n')
        expect(sentences).toContain('Next: take one and id out of data.')
        expect(sentences).toContain('one now holds 1, from data.list[0].')
        expect(sentences).toContain('id now holds 7, from data.who.id.')
    })

    it('names the property when the object has no name', () => {
        const sentences = sentencesOf('function getUser() {\n  return { name: "Ana" }\n}\nconst { name } = getUser()\nconst [a] = [4, 5]\n')
        expect(sentences).toContain('Next: take name out of getUser().')
        expect(sentences).toContain('name now holds "Ana", from the name property of the object.')
        expect(sentences).toContain('a now holds 4, from place 0 of the array.')
    })

    it('says only the value when the source is a text', () => {
        expect(sentencesOf('const [first] = "abc"\n')).toContain('first now holds "a".')
    })

    it('lets the value fly out of its row', () => {
        const views = viewsOf('const user = { name: "Ana", age: 9 }\nconst { name, age } = user\n')
        const { flights } = at(views, 'age now holds 9')
        expect(flights).toHaveLength(1)
        expect(flights[0].from).toMatchObject({ place: 'object', key: 'age' })
        expect(flights[0].to).toMatchObject({ place: 'memory', name: 'age' })
    })

    it('has no flight for a value after the = or for the rest', () => {
        const views = viewsOf('const user = { name: "Ana" }\nconst { zip = "none", ...others } = user\n')
        expect(at(views, 'zip now holds').flights).toEqual([])
        expect(at(views, 'others now holds').flights).toEqual([])
    })
})

describe('a pattern in the head of a for...of loop', () => {
    const code = 'const pairs = [[1, "a"], [2, "b"]]\nfor (const [num, letter] of pairs) {\n  console.log(num, letter)\n}\n'

    it('says what each name gets from the item of the round', () => {
        const sentences = sentencesOf(code)
        expect(sentences).toContain('Next: take num and letter out of the first item of pairs.')
        expect(sentences).toContain('From the first item of pairs, num gets 1 and letter gets "a".')
        expect(sentences).toContain('Next: take num and letter out of the next item of pairs.')
        expect(sentences).toContain('From the next item of pairs, num gets 2 and letter gets "b".')
    })

    it('marks the item of the round in the array', () => {
        const view = at(viewsOf(code), 'From the next item of pairs')
        const rows = view.objects.flatMap(object => object.entries.filter(entry => entry.isCurrent).map(entry => entry.key))
        expect(rows).toEqual(['1'])
    })

    it('lets each value fly out of its row of the item', () => {
        const { flights } = at(viewsOf(code), 'From the next item of pairs')
        expect(flights.map(flight => [flight.from, flight.to].map(end => 'key' in end ? end.key : 'name' in end ? end.name : ''))).toEqual([['0', 'num'], ['1', 'letter']])
    })

    it('names what the loop goes through as the code writes it', () => {
        const sentences = sentencesOf('const user = { name: "Ana" }\nfor (const [key, value] of Object.entries(user)) {\n  console.log(key, value)\n}\n')
        expect(sentences).toContain('Next: take key and value out of the first item of Object.entries(user).')
        expect(sentences).toContain('From the first item, key gets "name" and value gets "Ana".')
    })
})

describe('a pattern on the left of an =', () => {
    it('says what every name holds after the swap', () => {
        expect(sentencesOf('let a = 1\nlet b = 2\n;[a, b] = [b, a]\n')).toContain('a now holds 2 and b now holds 1.')
    })

    it('says what the names of an object pattern hold', () => {
        expect(sentencesOf('let x, y\n;({ x, y } = { x: 1, y: 2 })\n')).toContain('x now holds 1 and y now holds 2.')
    })
})
