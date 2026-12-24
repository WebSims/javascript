import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const sentencesOf = (code: string) => buildStepViews(runEngine(code), code).map(view => view.sentence)

describe('sentences about long code', () => {
    it('names an object or an array that is too long to quote', () => {
        const sentences = sentencesOf('const user = {\n  name: "Ana",\n  city: "Lisbon",\n  job: "teacher",\n  pets: ["Milo", "Rex"]\n}\nconst days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]')
        expect(sentences).toContain('Next: make a new object and put it in user.')
        // the value a line is about has no step of its own: an object after its first part has one
        expect(sentences).not.toContain('Make a new object from its parts.')
        expect(sentencesOf('const points = 2\nconst users = [points, {\n  name: "Ana",\n  city: "Lisbon",\n  job: "teacher",\n  points: points * 2\n}]')).toContain('Make a new object from its parts.')
        expect(sentences).toContain('Next: make a new array and put it in days.')
        // an object of values only is said as its value
        expect(sentencesOf('const point = { x: 1 }')).toContain('Next: put the object { x: 1 } in point.')
    })

    it('says a value that is written as it is without "the value of"', () => {
        const sentences = sentencesOf('let age = 12\nlet name = "Sam"\nlet next = age + 1')
        expect(sentences).toContain('Next: put 12 in age.')
        expect(sentences).toContain('Next: put "Sam" in name.')
        expect(sentences).toContain('Next: work out the right side of the =, then put the answer in next.')
    })

    it('points at the right side when long code has no word of its own', () => {
        const sentences = sentencesOf('const price = 10\nconst total = price * 2 + price * 3 + price * 4 + price * 5 + price * 6 + price * 7')
        expect(sentences).toContain('Next: work out the right side of the =, then put the answer in total.')
    })

    it('does not say a long += twice', () => {
        const sentences = sentencesOf('const parts = ["a", "b"]\nlet text = ""\ntext += parts[0] + " and " + parts[1] + "!"')
        expect(sentences).toContain('+= changes text using the right side. "" + "a and b!" is "a and b!", so text now holds "a and b!".')
        expect(sentencesOf('let n = 1\nn += 2')).toContain('+= changes n using the right side. 1 + 2 is 3, so n now holds 3.')
    })

    it('calls a long call of a built-in by its name', () => {
        const sentences = sentencesOf('const order = { item: "book", secret: "abc" }\nconst text = JSON.stringify(order, (key, value) => key === "secret" ? undefined : value)\nconst short = Math.max(1, 2)')
        expect(sentences).toContain('JSON.stringify gives back "{\\"item\\":\\"book\\"}".')
        expect(sentences).toContain('Math.max(1, 2) is 2: the biggest of the numbers.')
    })

    it('lists what the variables hold at the end only when the list is short', () => {
        const lastOf = (code: string) => sentencesOf(code).slice(-1)[0]
        expect(lastOf('const a = 1\nconst b = "two"')).toBe('Done! a is 1, b is "two".')
        const many = 'const first = "one long text"\nconst second = "another long text"\nconst third = "a third long text"\nconst fourth = "the last long text"\nconst fifth = [1, 2, 3]'
        expect(lastOf(many)).toBe('Done! The program has finished. Its memory shows what each variable holds now.')
    })
})

describe('the number of a timer', () => {
    it('is said only where the code keeps it', () => {
        const alone = sentencesOf('function tick() {}\nsetTimeout(tick, 1000)')
        expect(alone).toContain('A timer is set: tick runs after 1000 ms. The code does not wait.')
        const kept = sentencesOf('function tick() {}\nconst id = setTimeout(tick, 1000)')
        expect(kept).toContain('A timer is set: tick runs after 1000 ms. The code does not wait. setTimeout gives back the timer\'s number, 1.')
    })

    it('is what an arrow function without { } gives back, said once', () => {
        const sentences = sentencesOf('const wait = ms => new Promise(done => setTimeout(done, ms))\nwait(200)')
        expect(sentences).toContain('A timer is set: done runs after 200 ms. The code does not wait. The arrow function gives back the timer\'s number, 1.')
    })
})

describe('a property read through a name or a sum', () => {
    it('says which property it is this time', () => {
        const sentences = sentencesOf('const cat = { name: "Milo", age: 4, "two words": 1 }\nconst key = "age"\nconst age = cat[key]\nconst list = [5, 6, 7]\nlet i = 1\nconst item = list[i + 1]\nconst odd = cat["two " + "words"]')
        expect(sentences).toContain('cat[key] is cat.age here: 4.')
        expect(sentences).toContain('list[i + 1] is list[2] here: 7.')
        expect(sentences).toContain('cat["two " + "words"] is cat["two words"] here: 1.')
    })

    it('reads as before when the place is written in the code', () => {
        const sentences = sentencesOf('const list = [5, 6]\nconst cat = { age: 4 }\nconst a = list[0]\nconst b = cat["age"]')
        expect(sentences).toContain('list[0] is 5.')
        expect(sentences).toContain('cat["age"] is 4.')
    })
})

describe('a test that compares nothing', () => {
    it('is asked as "Is x true?" when it is a name, and is not read out when it is code', () => {
        const sentences = sentencesOf('const list = [1]\nlet done = false\nif (!done) { done = true }\nif (done) { done = false }\nif (done) { done = true } else if (list.length) { done = true }\nif (list.length > 0) { done = false }')
        expect(sentences).toContain('Next: check the if. Is its test true or false?')
        expect(sentences).toContain('Next: check the if. Is done true?')
        expect(sentences).toContain('Next: check the else if. Is list.length true?')
        expect(sentences).not.toContain('Next: check the if. Is list.length > 0?')
        expect(sentences).not.toContain('Next: check the if. Is !done true?')
    })
})

describe('the end of a { } block', () => {
    it('says which names are gone, and where they lived', () => {
        const sentences = sentencesOf('let n = 1\nif (n > 0) {\n  const twice = n * 2\n  n = twice\n}\nfor (let i = 0; i < 1; i++) {\n  const tmp = i\n  n += tmp\n}\n{\n  let a = 1\n  let b = 2\n  n += a + b\n}\ntry {\n  null.x\n} catch (error) {\n  n = 0\n}')
        expect(sentences).toContain('Leave the { } block. twice is gone from memory: it lived only inside the if.')
        expect(sentences).toContain('Leave the { } block. tmp is gone from memory: each round makes its own.')
        expect(sentences).toContain('Leave the { } block. a and b are gone from memory: they lived only inside this { } block.')
        expect(sentences).toContain('Leave the { } block. error is gone from memory: it lived only inside the catch.')
    })
})

describe('an error object', () => {
    it('is said to be made, like any other object', () => {
        const sentences = sentencesOf('const problem = new Error("no milk")\nconst other = new TypeError("not a number")')
        expect(sentences).toContain('A new error object is made: Error: no milk.')
        expect(sentences).toContain('A new error object is made: TypeError: not a number.')
    })
})

describe('a call that changes a variable of another card', () => {
    it('says where that variable lives', () => {
        const sentences = sentencesOf('let count = 0\nfunction add() { count = count + 1 }\nfunction bump() { count++ }\nfunction more() { count += 2 }\nadd()\nbump()\nmore()\ncount = 9')
        expect(sentences).toContain('count now holds 1. It lives in the main program\'s memory.')
        expect(sentences).toContain('The ++ adds 1 to count: 1 + 1 is 2. count now holds 2, in the main program\'s memory.')
        expect(sentences).toContain('+= changes count using the right side. 2 + 2 is 4, so count now holds 4, in the main program\'s memory.')
        // its own card changes it: nothing to add
        expect(sentences).toContain('count now holds 9.')
    })

    it('names the call when the variable is of a call that still runs', () => {
        const sentences = sentencesOf('function outer() {\n  let n = 0\n  function inner() { n = 5 }\n  inner()\n  return n\n}\nouter()')
        expect(sentences).toContain('n now holds 5. It lives in outer()\'s memory.')
    })
})

describe('long code around a promise', () => {
    const code = 'function load(id) {\n  return new Promise((resolve, reject) => {\n    if (id < 0) {\n      reject(new Error("bad id"))\n    } else {\n      resolve("user " + id)\n    }\n  })\n}\nload(1)'

    it('is not quoted', () => {
        const sentences = sentencesOf(code)
        expect(sentences).toContain('Next: give back a new Promise.')
        expect(sentences).toContain('A new function is made. Its code runs only when something calls it.')
        expect(sentences).toContain('A new promise is made. It is fulfilled already, with "user 1".')
    })

    it('says the made function without its code, and quotes short code around a promise', () => {
        const sentences = sentencesOf('const double = n => n * 2\nconst p = new Promise(() => {})\nfunction two() {\n  return 1 + 1\n}\ntwo()')
        expect(sentences).toContain('A new function is made. Its code runs only when something calls it.')
        expect(sentences).toContain('A new promise is made. It is pending: it has no value yet. Careful: the function takes no input to call, so nothing can ever give this promise a value.')
        expect(sentences).toContain('Next: work out the answer and give it back.')
    })
})
