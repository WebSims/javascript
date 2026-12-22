import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)
const sentencesOf = (code: string) => viewsOf(code).map(view => view.sentence)

const PETS = `class Animal {
  constructor(name) {
    this.name = name
  }
  eat() {
    return this.name + " eats"
  }
}
class Dog extends Animal {
  learn() {
    return this.eat()
  }
}
const rex = new Dog("Rex")
rex.learn()
`

describe('the sentences of a class', () => {
    const sentences = sentencesOf(PETS)

    it('says what a class is, and what extends gives', () => {
        expect(sentences).toContain('The class Animal is ready: a plan for making objects. Each object can use eat.')
        expect(sentences).toContain('The class Dog is ready: a plan for making objects. It extends Animal, so a Dog can do what an Animal can.')
        expect(sentencesOf('class Box {}')).toContain('The class Box is ready: a plan for making objects.')
    })

    it('says that new makes an object, and whose constructor fills it', () => {
        expect(sentences).toContain('new Dog("Rex") makes a new, empty object. Dog has no constructor, so the constructor of Animal fills it. The main program waits.')
        expect(sentencesOf('class Cat { constructor() { this.lives = 9 } }\nnew Cat()')).toContain('new Cat() makes a new, empty object. The constructor of Cat fills it. The main program waits.')
        expect(sentencesOf('function Old(a) { this.a = a }\nnew Old(1)')).toContain('new Old(1) makes a new, empty object. The function Old fills it. The main program waits.')
    })

    it('says that this is the new object inside a constructor', () => {
        const all = sentencesOf('class Cat { constructor() { this.lives = 9; this.name = "Tom" } }\nnew Cat()')
        expect(all).toContain('this is the new object, still empty.')
        expect(all).toContain('this is the new object: { lives: 9 }.')
        expect(all).toContain('The new Cat() card is finished. The new object goes back to the main program.')
    })

    it('says what super does', () => {
        const all = sentencesOf('class A { constructor(x) { this.x = x } }\nclass B extends A { constructor() { super(1); this.y = 2 } }\nnew B()')
        expect(all).toContain('super(1) runs the constructor of A on the same new object. new B() waits.')
        expect(all).toContain('The super(1) card is finished. The class it extends has done its part of the new object.')
        expect(all).toContain('this is the new object: { x: 1 }.')
    })

    it('says which class a method comes from', () => {
        expect(sentences).toContain('rex.learn is a function. It comes from the class Dog.')
        expect(sentences).toContain('this.eat is a function. It comes from Animal, the class that Dog extends.')
        // a method the object holds itself comes from no class
        expect(sentencesOf('const user = { hi() { return 1 } }\nuser.hi()')).toContain('user.hi is a function.')
    })

    it('says once what this is in a method: the object it was called on', () => {
        expect(sentences).toContain('this is rex here: the object that learn was called on.')
        expect(sentences).toContain('this is the same object as in rex.learn(): eat was called on it.')
        const all = sentencesOf('const user = { name: "Ana", hi() { return this.name + this.name } }\nuser.hi()')
        expect(all.filter(sentence => sentence.startsWith('this is'))).toEqual([
            'this is user here: the object that hi was called on.',
            'this is { name: "Ana", hi: function }.',
        ])
    })

    it('says so for an object that is the answer of a call, and has no name', () => {
        const all = sentencesOf('class Pet {\n  eat() {\n    return this\n  }\n  nap() {\n    return this\n  }\n}\nconst rex = new Pet()\nrex.eat().nap()')
        expect(all).toContain('this is the object that rex.eat() gave back: nap was called on it.')
    })

    it('says that super has made this the new object', () => {
        const all = sentencesOf('class A {\n  constructor(x) {\n    this.x = x\n  }\n}\nclass B extends A {\n  constructor() {\n    super(1)\n    this.y = 2\n  }\n}\nnew B()')
        expect(all).toContain('Back in new B(): super(1) is done. From here on, this is the new object: { x: 1 }.')
    })
})

describe('an object in a sentence', () => {
    it('keeps the name the code gives it', () => {
        expect(sentences()).toContain('list.push(7) adds 7 to the end of list. It now has 2 items.')
        expect(sentences()).toContain('Back in the main program: user.hi() is replaced by its answer, 1.')
    })
    const sentences = () => sentencesOf('const list = [1]\nlist.push(7)\nconst user = { hi() { return 1 } }\nconst one = user.hi()')

    it('takes the word for the object when its code is long', () => {
        expect(sentencesOf('const has = [100, 200, 300, 400, 500, 600].includes(3)')).toContain('array.includes(3) is false: 3 is not in the array.')
    })
})

describe('the card of an object that a class made', () => {
    it('says which class made it', () => {
        const views = viewsOf(PETS)
        expect(views[views.length - 1].objects.map(object => object.from)).toEqual(['new Dog'])
        const plain = viewsOf('const user = { name: "Ana" }')
        expect(plain[plain.length - 1].objects.map(object => object.from)).toEqual([undefined])
    })
})
