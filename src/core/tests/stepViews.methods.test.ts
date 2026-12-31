import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// What a beginner asks about methods: which of two cards named alike is which, what `this` is
// after super, and why a method that worked on its object says undefined on its own.

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)
const sentencesOf = (code: string) => viewsOf(code).map(view => view.sentence)
const titlesOf = (code: string) => [...new Set(viewsOf(code).flatMap(view => view.layers.map(layer => layer.title)))]

describe('the card of a method call', () => {
    const JARS = 'const jar = { coins: 5, add(n) { this.coins += n } }\nconst box = { coins: 9, add: jar.add }\njar.add(3)\nbox.add(3)\n'

    it('is named as the code calls it, with the object before the dot', () => {
        expect(titlesOf(JARS)).toEqual(['Main program', 'jar.add(3)', 'box.add(3)'])
        const sentences = sentencesOf(JARS)
        expect(sentences).toContain('Call box.add(3). Its play button is pressed, and that starts its scroll.')
        expect(sentences).toContain('this is box here: the object that add was called on.')
    })

    it('keeps this, an item and a property before the dot', () => {
        const code = 'const game = { players: [{ name: "Sam", hi() { return this.name } }], first() { return this.pick(0) }, pick(i) { return this.players[i].hi() } }\ngame.first()\n'
        expect(titlesOf(code)).toEqual(['Main program', 'game.first()', 'this.pick(0)', 'this.players[i].hi()'])
    })

    it('has only the name of the method after a call or a long object', () => {
        const chain = 'class Counter {\n  count = 0\n  add() {\n    this.count += 1\n    return this\n  }\n}\nconst c = new Counter()\nc.add().add()\n'
        expect(titlesOf(chain)).toEqual(['Main program', 'c.add()', 'add()'])
        const long = 'const settings = { profiles: { main: { show() { return 1 } } } }\nsettings.profiles.main.show()\n'
        expect(titlesOf(long)).toEqual(['Main program', 'show()'])
    })

    it('leaves a built-in and a plain function as they were', () => {
        const code = 'function double(n) {\n  return n * 2\n}\nconst list = [1]\nlist.push(double(2))\n'
        expect(titlesOf(code)).toEqual(['Main program', 'double(2)'])
    })

    it('names the function alone where a sentence is about the function', () => {
        const sentences = sentencesOf('const cart = { total() { 5 } }\nconst due = cart.total()\n')
        expect(sentences).toContain('cart.total() gives undefined, because total has no return.')
    })
})

describe('a method that calls the one it replaces', () => {
    const PETS = 'class Pet {\n  constructor(name) {\n    this.name = name\n  }\n  play() {\n    return this.name + " plays"\n  }\n}\nclass Dog extends Pet {\n  play() {\n    return super.play() + " fetch"\n  }\n}\nconst rex = new Dog("Rex")\nrex.play()\n'

    it('gives each of the two cards its own name', () => {
        expect(titlesOf(PETS)).toEqual(['Main program', 'new Dog("Rex")', 'rex.play()', 'super.play()'])
        const sentences = sentencesOf(PETS)
        expect(sentences).toContain('Call super.play(). Its play button is pressed, and that starts its scroll.')
        expect(sentences).toContain('The super.play() card is finished. Its answer, "Rex plays", goes back to rex.play().')
    })

    it('says that this is still the same object', () => {
        expect(sentencesOf(PETS)).toContain('this is the same object as in rex.play(): super.play works on it too.')
    })
})

describe('a method taken off its object', () => {
    const TOM = 'const tom = { name: "Tom", hello() { return "Hi " + this.name } }\n'

    it('gets a warning when a variable takes it', () => {
        const sentences = sentencesOf(`${TOM}const hello = tom.hello\nhello()\n`)
        expect(sentences).toContain('hello now holds a function. Careful: in a call like hello(), this is not tom.')
        expect(sentences).toContain('this is the global object here, globalThis: hello() was called on its own, not as a method of an object.')
    })

    it('gets a warning when a call takes it, and its card keeps the name of the method', () => {
        const sentences = sentencesOf(`${TOM}setTimeout(tom.hello, 10)\n`)
        expect(sentences).toContain('tom.hello is a function. Careful: setTimeout gets the function alone. When it runs, this is not tom.')
        expect(sentences).toContain('hello() gets its turn: a new card opens for it.')
        expect(sentencesOf(`${TOM}const list = [1]\nlist.forEach(tom.hello)\n`)).toContain('tom.hello is a function. Careful: list.forEach gets the function alone. When it runs, this is not tom.')
    })

    it('gets none when the method does not use this, or is an arrow function', () => {
        const code = 'const tools = { plain() { return 2 }, arrow: () => this, inner() { return function () { return this } } }\nconst a = tools.plain\nconst b = tools.arrow\nconst c = tools.inner\nsetTimeout(tools.plain, 1)\n'
        expect(sentencesOf(code).join(' ')).not.toContain('Careful')
    })

    it('gets none when it is called right away, bound, or borrowed by another object', () => {
        const code = `${TOM}tom.hello()\nconst bound = tom.hello.bind(tom)\nconst kit = { name: "Kit", hello: tom.hello }\nkit.hello = tom.hello\n`
        expect(sentencesOf(code).join(' ')).not.toContain('Careful')
    })

    it('counts an arrow function inside the method: it uses the this of the method', () => {
        const code = 'const team = { name: "Red", list() { return [1].map(() => this.name) } }\nconst list = team.list\n'
        expect(sentencesOf(code)).toContain('list now holds a function. Careful: in a call like list(), this is not team.')
    })
})
