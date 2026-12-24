import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)
const sentencesOf = (code: string) => viewsOf(code).map(view => view.sentence)
const lastOf = (code: string) => {
    const views = viewsOf(code)
    return views[views.length - 1]
}

const RECT = `const rect = {
  width: 2,
  height: 3,
  get area() {
    return this.width * this.height
  },
  set size(value) {
    this.width = value
  }
}
const a = rect.area
rect.size = 5
`

describe('step views of getters and setters', () => {
    const views = viewsOf(RECT)
    const sentences = views.map(view => view.sentence)
    const findView = (sentence: string) => {
        const view = views.find(item => item.sentence === sentence)
        if (!view) throw new Error(`No step says: ${sentence}`)
        return view
    }

    it('says what a getter and a setter are, where they are made', () => {
        expect(sentences).not.toContain('Read the getter area.')
        expect(sentences).toContain('area is a getter: a function that runs when the code reads this property.')
        expect(sentences).toContain('size is a setter: a function that runs when the code gives this property a value.')
    })

    it('opens a card when a getter is read, and puts its answer in place of the read', () => {
        expect(sentences).toContain('area is a getter: reading it runs a function that works out the value. The main program waits for the answer.')
        const opened = findView('A new card opens for the getter, get area(). The main program waits for its answer.')
        expect(opened.layers.map(layer => [layer.title, layer.status])).toEqual([['Main program', 'waiting'], ['get area()', 'running']])
        expect(sentences).toContain('The get area() card is finished. Its answer, 6, goes back to the main program.')
        const back = findView('Back in the main program: rect.area is replaced by its answer, 6.')
        expect(back.layers[0].line).toBe('const a = 6')
    })

    it('shows the head of the getter card from its name on', () => {
        const opened = findView('A new card opens for the getter, get area(). The main program waits for its answer.')
        const card = opened.layers[1]
        expect(RECT.slice(...card.focus!)).toBe('get area()')
    })

    it('opens a card when a setter gets a value, and keeps the assignment as code', () => {
        expect(sentences).toContain('size is a setter: writing to it runs a function that gets the new value, 5. The main program waits until it is done.')
        expect(sentences).toContain('A new card opens for the setter, set size(5). The main program waits until it is done.')
        expect(sentences).toContain('set size(5) gets its own memory: value = 5.')
        const closed = findView('The set size(5) card is finished. A setter gives no answer back.')
        expect(closed.layers[0].line).toBe('object.size = 5')
        expect(sentences).toContain('Back in the main program: the setter size did the work of changing rect.size.')
    })

    it('flies the new value from the assignment into the setter', () => {
        const view = findView('set size(5) gets its own memory: value = 5.')
        expect(view.flights).toHaveLength(1)
        expect(view.flights[0]).toMatchObject({ kind: 'argument', text: '5', to: { place: 'memory', name: 'value' } })
    })

    it('shows a getter and a setter as rows of the object, without a value', () => {
        const [object] = views[views.length - 1].objects
        expect(object.entries.map(entry => [entry.key, entry.text, entry.accessor])).toEqual([
            ['width', '5', undefined],
            ['height', '3', undefined],
            ['area', 'getter', 'get'],
            ['size', 'setter', 'set'],
        ])
        expect(sentences[sentences.length - 1]).toBe('Done! rect is { width: 5, height: 3, area: [Getter], size: [Setter] }, a is 6.')
    })

    it('says so when a built-in reads a getter', () => {
        const code = 'const user = { get name() { return "Ana" } }\nconst json = JSON.stringify(user)'
        const all = sentencesOf(code)
        expect(all).toContain('JSON.stringify reads name. That runs the getter get name(). The main program waits until JSON.stringify is done.')
        expect(all).toContain('The get name() card is finished. Its answer, "Ana", goes back to JSON.stringify.')
        expect(all[all.length - 1]).toBe('Done! user is { name: [Getter] }, json is "{\\"name\\":\\"Ana\\"}".')
    })

    it('runs a getter of a class for a read that has no place in the code', () => {
        const code = 'class A { get x() { return 1 } }\nconst { x } = new A()'
        const all = sentencesOf(code)
        expect(all).toContain('The get x() card is finished. Its answer, 1, goes back to the main program.')
        expect(all[all.length - 1]).toBe('Done! x is 1.')
    })

    it('gives every step the same view when asked in any order', () => {
        const again = viewsOf(RECT)
        for (let index = again.length - 1; index >= 0; index -= 7) expect(again[index]).toEqual(views[index])
    })
})

const ACCOUNT = `class Account {
  #balance = 0
  static count = 0
  static {
    Account.bank = "JS Bank"
  }
  constructor(start) {
    this.#balance = start
  }
  #log(text) {
    return text + this.#balance
  }
  report() {
    return this.#log("has ")
  }
}
const account = new Account(10)
const text = account.report()
console.log(account)
`

describe('step views of private and static parts of a class', () => {
    const views = viewsOf(ACCOUNT)
    const sentences = views.map(view => view.sentence)

    it('says what # and static mean', () => {
        expect(sentences).toContain('Next: give the new object its field #balance. The # makes it private: only code inside the class can use it.')
        expect(sentences).toContain('#balance is set to 0.')
        expect(sentences).toContain('Next: give the class itself the field count. It is static: the class holds it, not its objects.')
    })

    it('names the block of the static parts, and a static { } block', () => {
        expect(sentences).toContain('Set up what the class keeps for itself: its static parts.')
        expect(sentences).toContain('Go inside the static { } block. It runs once, now that the class is made.')
        expect(sentences).toContain('Leave the static { } block.')
        expect(sentences).toContain('The static parts of the class are set.')
        expect(sentences).not.toContain('Set up the fields of the new object.')
    })

    it('names a call of a private method as the code calls it', () => {
        expect(sentences).toContain('Call this.#log("has "). account.report() pauses here and waits for the answer.')
    })

    it('shows a private field as a marked row, and leaves the private method out', () => {
        const [object] = views[views.length - 1].objects
        expect(object.entries.map(entry => [entry.key, entry.text, entry.isPrivate])).toEqual([['#balance', '10', true]])
    })

    it('names the private field in a sentence, but prints the object the way console.log does', () => {
        expect(sentences).toContain('account now holds a link to { #balance: 10 }.')
        expect(views[views.length - 1].output).toEqual(['{}'])
    })
})

describe('step views of frozen objects, symbols, maps and sets', () => {
    it('says that a write to a frozen object changes nothing', () => {
        const code = 'const point = Object.freeze({ x: 1 })\npoint.x = 2'
        const all = sentencesOf(code)
        expect(all).toContain('Object.freeze({ x: 1 }) freezes the object: from now on its properties cannot change.')
        expect(all).toContain('Nothing changes: the object is frozen, so JavaScript skips the change to point.x.')
        const [object] = lastOf(code).objects
        expect(object.locked).toBe('frozen')
        expect(object.entries).toMatchObject([{ key: 'x', text: '1', isReadonly: true }])
    })

    it('says that a write to a read-only property changes nothing', () => {
        const code = 'const user = {}\nObject.defineProperty(user, "id", { value: 7 })\nuser.id = 8'
        const all = sentencesOf(code)
        expect(all).toContain('Nothing changes: this property cannot be changed, so JavaScript skips the change to user.id.')
    })

    it('still says that a property now holds a value when the write works', () => {
        expect(sentencesOf('const user = { id: 1 }\nuser.id = 8')).toContain('user.id now holds 8.')
    })

    it('shows a set and a map as their own kinds of object', () => {
        const code = 'const seen = new Set([1])\nseen.add(2)\nconst ages = new Map()\nages.set("Ana", 30)\nconst age = ages.get("Ana")'
        const all = sentencesOf(code)
        expect(all).toContain('new Set([1]) makes a set, Set(1) { 1 }: a list where each value is kept only once.')
        expect(all).toContain('seen.add(2) puts the value in the set, if it is not there yet. The set is now Set(2) { 1, 2 }.')
        expect(all).toContain('ages.set("Ana", 30) saves the value under its key. The map is now Map(1) { "Ana" => 30 }.')
        expect(all).toContain('ages.get("Ana") is 30, the value saved under that key.')
        const objects = lastOf(code).objects
        const set = objects.find(item => item.type === 'set')
        const map = objects.find(item => item.type === 'map')
        expect(set?.entries.map(entry => [entry.key, entry.text])).toEqual([['', '1'], ['', '2']])
        expect(map?.entries.map(entry => [entry.key, entry.text])).toEqual([['"Ana"', '30']])
    })

    it('shows a symbol as a value of its own type, and as the name of a property', () => {
        const code = 'const key = Symbol("id")\nconst user = { [key]: 1 }'
        const last = lastOf(code)
        expect(viewsOf(code).map(view => view.sentence)).toContain('Symbol("id") makes Symbol(id): a new value that is one of a kind.')
        expect(last.layers[0].memory.find(cell => cell.name === 'key')).toMatchObject({ value: 'Symbol(id)', type: 'symbol' })
        expect(last.objects[0].entries.map(entry => entry.key)).toEqual(['[Symbol(id)]'])
        expect(last.sentence).toBe('Done! key is Symbol(id), user is { [Symbol(id)]: 1 }.')
    })
})

describe('step views where features meet', () => {
    it('shows an await on an object with its own then method', () => {
        const code = "async function main() {\n  const value = await { then(resolve) { resolve('from then') } }\n  console.log(value)\n}\nmain()"
        expect(lastOf(code).output).toEqual(['from then'])
    })

    it('shows a Map that is filled in a loop over a Set', () => {
        const code = 'const names = new Set(["Ana", "Sam"])\nconst sizes = new Map()\nfor (const name of names) sizes.set(name, name.length)'
        const objects = lastOf(code).objects
        // the array the Set was made from is gone: nothing links to it
        expect(objects.map(item => item.type)).toEqual(['set', 'map'])
        expect(objects[1].entries.map(entry => [entry.key, entry.text])).toEqual([['"Ana"', '3'], ['"Sam"', '3']])
    })

    it('shows the texts of a tagged template as a frozen list', () => {
        const code = 'function tag(texts) { return texts }\nconst texts = tag`a${1}b`'
        const list = lastOf(code).objects.find(item => item.type === 'array')
        expect(list?.locked).toBe('frozen')
    })
})

describe('a key that comes from a value', () => {
    const COUNT = 'const counts = { cat: 1 }\nconst word = "hat"\n'

    it('is said in quotes where the object does not have it, and no other name is offered', () => {
        const sentences = sentencesOf(`${COUNT}const n = counts[word]\n`)
        expect(sentences).toContain('counts[word] is undefined: the object has no property named "hat".')
        // a name written in the code is most likely a typing mistake
        expect(sentencesOf(`${COUNT}const n = counts.hat\n`)).toContain('counts.hat is undefined: the object has no hat. Did you mean cat?')
    })

    it('names the new property in quotes', () => {
        expect(sentencesOf(`${COUNT}counts[word] = 1\n`)).toContain('counts gets a new property, "hat": it holds 1.')
        expect(sentencesOf(`${COUNT}counts.hat = 1\n`)).toContain('counts gets a new property, hat: it holds 1.')
    })

    it('names the place it leads to when the property changes', () => {
        const code = 'const counts = { cat: 1 }\nconst word = "cat"\n'
        expect(sentencesOf(`${code}counts[word] = 5\n`)).toContain('counts.cat now holds 5.')
        expect(sentencesOf(`${code}counts[word] += 2\n`)).toContain('counts[word] += 2 means counts[word] = counts[word] + 2. 1 + 2 is 3, so counts.cat now holds 3.')
        expect(sentencesOf(`${code}counts[word]++\n`)).toContain('counts[word]++ adds 1 to counts[word]: 1 + 1 is 2. counts.cat now holds 2.')
        expect(sentencesOf('const list = [1, 2, 3]\nconst i = 1\nlist[i + 1] = 9\n')).toContain('list[2] now holds 9.')
        expect(sentencesOf('const prices = {}\nconst name = "ice cream"\nprices[name] = 2\nprices[name] = 3\n')).toContain('prices["ice cream"] now holds 3.')
    })

    it('fills in every key of a path', () => {
        const code = 'const grid = [[1, 2], [3, 4]]\nconst row = 1\nconst col = 0\n'
        expect(sentencesOf(`${code}const cell = grid[row][col]\n`)).toContain('grid[row][col] is grid[1][0] here: 3.')
        expect(sentencesOf(`${code}grid[row][col] = 9\n`)).toContain('grid[1][0] now holds 9.')
        expect(sentencesOf(`${code}grid[row][0] = 9\n`)).toContain('grid[1][0] now holds 9.')
        expect(sentencesOf('const users = { ana: { age: 3 } }\nconst who = "ana"\nusers[who].age++\n')).toContain('users[who].age++ adds 1 to users[who].age: 3 + 1 is 4. users.ana.age now holds 4.')
    })

    it('keeps the code for a key written in the code', () => {
        expect(sentencesOf('const list = [1, 2]\nlist[0] = 9\n')).toContain('list[0] now holds 9.')
        expect(sentencesOf('const user = { name: "Ana" }\nuser.name = "Bo"\n')).toContain('user.name now holds "Bo".')
    })
})
