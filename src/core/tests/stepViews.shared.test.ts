import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)
const sentencesOf = (code: string) => viewsOf(code).map(view => view.sentence)

describe('two names for one object', () => {
    it('says that a second name gets the same link, not a copy', () => {
        const sentences = sentencesOf('const user = { name: "Ana" }\nconst same = user\nlet other\nother = user')
        expect(sentences).toContain('user now holds a link to { name: "Ana" }.')
        expect(sentences).toContain('same now holds a link to the same object as user. Nothing is copied.')
        expect(sentences).toContain('other now holds a link to the same object as user. Nothing is copied.')
    })

    it('says who else sees a change made through one name', () => {
        const sentences = sentencesOf('const user = { name: "Ana" }\nconst same = user\nsame.name = "Bo"')
        expect(sentences).toContain('same.name now holds "Bo". user links to the same object, so it changes too.')
        // one name only: nothing to add
        expect(sentencesOf('const user = { name: "Ana" }\nuser.name = "Bo"')).toContain('user.name now holds "Bo".')
    })

    it('says that a function changes the object it was given, not a copy', () => {
        const sentences = sentencesOf('const user = { name: "Ana" }\nfunction rename(u) { u.name = "Bo" }\nrename(user)')
        expect(sentences).toContain('u.name now holds "Bo". user links to the same object, so it changes too.')
    })

    it('says so for a built-in that changes an array', () => {
        const sentences = sentencesOf('const list = [1]\nconst same = list\nsame.push(2)')
        expect(sentences).toContain('same.push(2) adds 2 to the end of same. It now has 2 items. list links to the same array, so it changes too.')
    })

    it('does not say it for this: the method works on the object it was called on', () => {
        const sentences = sentencesOf('const cat = { age: 1, grow() { this.age = 2 } }\ncat.grow()')
        expect(sentences).toContain('this.age now holds 2.')
    })
})

describe('a property that is new', () => {
    it('says that the object gets it', () => {
        const sentences = sentencesOf('const cat = { name: "Milo" }\ncat.color = "grey"\ncat.color = "black"')
        expect(sentences).toContain('cat gets a new property, color: it holds "grey".')
        expect(sentences).toContain('cat.color now holds "black".')
    })

    it('says when the new property shares an array with a variable', () => {
        const sentences = sentencesOf('const cat = {}\nconst toys = ["ball"]\ncat.toys = toys')
        expect(sentences).toContain('cat gets a new property, toys: a link to the same array as toys. Nothing is copied.')
    })

    it('keeps the plain words for an item of an array', () => {
        expect(sentencesOf('const toys = ["ball"]\ntoys[1] = "mouse"')).toContain('toys[1] now holds "mouse".')
    })
})

describe('copies', () => {
    it('says what the three dots copy, and what the copy still shares', () => {
        const sentences = sentencesOf('const user = { name: "Ana", tags: ["admin"] }\nconst shallow = { ...user }\nconst plain = { ...shallow.tags }')
        expect(sentences).toContain('A new object is made: { name: "Ana", tags: […] }. The ... copies each property of user. tags is a link, so both share one array.')
        expect(sentencesOf('const list = [1, 2]\nconst copy = [...list]')).toContain('A new array is made: [1, 2]. The ... copies each item of list.')
    })

    it('says which copied property gets a new value after the three dots', () => {
        const sentences = sentencesOf('const book = { name: "book", price: 9, stock: 3 }\nconst sale = { ...book, price: book.price - 1 }\nconst both = { ...book, price: 1, stock: 2, extra: true }\nconst more = { ...book, extra: true }')
        expect(sentences).toContain('A new object is made: { name: "book", price: 8, stock: 3 }. The ... copies each property of book. Then price gets its new value, 8.')
        expect(sentences).toContain('A new object is made: { name: "book", price: 1, stock: 2, extra: true }. The ... copies each property of book. Then price and stock get their new values.')
        expect(sentences).toContain('A new object is made: { name: "book", price: 9, stock: 3, extra: true }. The ... copies each property of book.')
    })

    it('warns of a property written before the three dots: the copy takes its place', () => {
        const sentences = sentencesOf('const book = { name: "book", price: 9 }\nconst free = { price: 0, ...book }')
        expect(sentences).toContain('A new object is made: { price: 9, name: "book" }. The ... copies each property of book. Careful: price stands before the ..., so the price of book takes its place. To keep it, write it after ...book.')
    })

    it('says that structuredClone shares nothing', () => {
        const sentences = sentencesOf('const user = { tags: ["admin"] }\nconst deep = structuredClone(user)\ndeep.tags.push("guest")')
        expect(sentences).toContain('structuredClone(user) makes a full copy: { tags: […] }. The copy shares nothing with the first one.')
        expect(sentences).toContain('deep.tags.push("guest") adds "guest" to the end of deep.tags. It now has 2 items.')
    })
})

describe('the card of an error object', () => {
    it('says which kind of error it is', () => {
        const views = viewsOf('let kept\ntry { null.x } catch (error) { kept = error }\nconst mine = new Error("no")')
        expect(views[views.length - 1].objects.map(object => object.from)).toEqual(['TypeError', 'Error'])
    })
})
