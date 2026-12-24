import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// A mistake that throws no error shows as a wrong value some lines later. The sentence of the
// step where it happens says the rule behind it, so the learner sees the cause, not only the value.

const sentencesOf = (code: string) => buildStepViews(runEngine(code), code).map(view => view.sentence)

describe('a function without a return', () => {
    it('says why its answer is undefined, where the line needs the answer', () => {
        const sentences = sentencesOf('function add(a, b) {\n  a + b\n}\nconst sum = add(2, 3)\n')
        expect(sentences).toContain('The add(2, 3) card is finished.')
        expect(sentences).toContain('add(2, 3) gives undefined, because add has no return.')
        expect(sentences).toContain('sum now holds undefined.')
    })

    it('says so inside a longer line too, and then why the sum is NaN', () => {
        const sentences = sentencesOf('function area(w, h) {\n  const result = w * h\n}\nconsole.log(area(2, 3) + 1)\n')
        expect(sentences).toContain('area(2, 3) gives undefined, because area has no return.')
        expect(sentences).toContain('undefined + 1 is NaN: undefined is not a number.')
    })

    it('names the method of an object', () => {
        const sentences = sentencesOf('const cart = { total() { 5 } }\nconst due = cart.total()\n')
        expect(sentences).toContain('cart.total() gives undefined, because total has no return.')
    })

    it('is no mistake for a call on a line of its own: it is done, and gives nothing back', () => {
        const sentences = sentencesOf('function greet(name) {\n  console.log("hi " + name)\n}\ngreet("Ana")\n')
        expect(sentences).toContain('Back in the main program: greet("Ana") is done. It gives nothing back.')
        expect(sentences.join(' ')).not.toContain('undefined')
    })

    it('says nothing new for a return with a value, and names a return with no value', () => {
        const sentences = sentencesOf('function one() {\n  return 1\n}\nfunction none() {\n  return\n}\nconst a = one()\nconst b = none()\n')
        expect(sentences).toContain('Back in the main program: one() is replaced by its answer, 1.')
        expect(sentences).toContain('none() gives undefined: none stopped at a return with no value.')
    })

    it('does not carry over to a later call that does return', () => {
        const sentences = sentencesOf('function log() {\n  console.log("x")\n}\nfunction pick() {\n  return undefined\n}\nlog()\nconst p = pick()\n')
        expect(sentences).toContain('Back in the main program: log() is done. It gives nothing back.')
        expect(sentences).toContain('Back in the main program: pick() is replaced by its answer, undefined.')
    })

    it('tells map and filter that they get undefined', () => {
        const sentences = sentencesOf('const nums = [1, 2]\nconst doubled = nums.map(x => { x * 2 })\nconst big = nums.filter(function (x) { x > 1 })\n')
        expect(sentences).toContain('The function(1) card is finished. It has no return, so map gets undefined.')
        expect(sentences).toContain('The function(2) card is finished. It has no return, so filter gets undefined.')
    })

    it('leaves forEach alone, and an arrow without { }', () => {
        const sentences = sentencesOf('const nums = [1]\nnums.forEach(x => { x * 2 })\nconst same = nums.map(x => undefined)\nconst twice = nums.map(x => x * 2)\n')
        expect(sentences).toContain('The function(1) card is finished. forEach needs no answer.')
        expect(sentences).toContain('The function(1) card is finished. map puts its answer, undefined, in the new array.')
        expect(sentences).toContain('The function(1) card is finished. map puts its answer, 2, in the new array.')
    })
})

describe('a property the value does not have', () => {
    it('offers the name that is one or two letters off', () => {
        const sentences = sentencesOf('const list = [1, 2, 3]\nconst user = { name: "Ana", age: 30 }\nconst text = "hello"\nconsole.log(list.lenght, user.nmae, text.lenght)\n')
        expect(sentences).toContain('list.lenght is undefined: the array has no lenght. Did you mean length?')
        expect(sentences).toContain('user.nmae is undefined: the object has no nmae. Did you mean name?')
        expect(sentences).toContain('text.lenght is undefined: a text has no lenght. Did you mean length?')
    })

    it('offers nothing when no name is close', () => {
        const sentences = sentencesOf('const user = { name: "Ana" }\nconst text = "hello"\nconsole.log(user.email, text.size, text[9])\n')
        expect(sentences).toContain('user.email is undefined: the object has no email.')
        expect(sentences).toContain('text.size is undefined: a text has no size.')
        expect(sentences).toContain('text[9] is undefined: the text has no character at place 9. Its 5 characters are at places 0 to 4.')
    })
})

describe('one = where a test is meant', () => {
    it('warns before the if, in place of the question', () => {
        const sentences = sentencesOf('let count = 5\nif (count = 0) {\n  console.log("zero")\n}\n')
        expect(sentences).toContain('Next: check the if. Careful: one = puts 0 in count. To compare, write ===.')
        expect(sentences).toContain('count now holds 0. That counts as false. Skip the code inside the if.')
    })

    it('warns at the test of a loop', () => {
        const sentences = sentencesOf('let n = 3\nwhile (n = 1) {\n  break\n}\n')
        expect(sentences).toContain('The loop checks its test. Careful: one = puts 1 in n. To compare, write ===.')
    })

    it('does not warn when a value is fetched in the test on purpose', () => {
        const sentences = sentencesOf('const list = [1]\nlet item\nwhile (item = list.pop()) {\n  console.log(item)\n}\nif (item === undefined) {}\n')
        expect(sentences.join(' ')).not.toContain('Careful')
        expect(sentences).toContain('Next: check the if. Is its test true or false?')
    })
})

describe('an operator between two types', () => {
    // the sentence of the first operator of the program
    const first = (code: string) => sentencesOf(code).find(sentence => /^Is .*\?/.test(sentence) || /^\S+ [-+*/%]+ \S+ is /.test(sentence))

    it('says that === never holds between two types', () => {
        const sentences = sentencesOf('const age = "18"\nif (age === 18) {\n  console.log("adult")\n}\nconst other = age !== 18\n')
        expect(sentences).toContain('Is "18" equal to 18? No: a text is never === a number. Skip the code inside the if.')
        expect(sentences).toContain('Is "18" not equal to 18? Yes: a text is never === a number.')
        expect(first('null === undefined')).toBe('Is null equal to undefined? No: null is never === undefined.')
    })

    it('says nothing more for two values of one type', () => {
        expect(first('const a = 2 === 3')).toBe('Is 2 equal to 3? No, so it is false.')
        expect(first('const a = "a" === "a"')).toBe('Is "a" equal to "a"? Yes, so it is true.')
        expect(first('const a = 1 < 2')).toBe('Is 1 less than 2? Yes, so it is true.')
    })

    it('says that two arrays or objects that look the same are still two', () => {
        const sentences = sentencesOf('const a = [1]\nconst b = [1]\nconst c = a\nconsole.log(a === b, a === c, {} == {})\n')
        expect(sentences).toContain('Is a equal to b? No: two different arrays, even if they look the same.')
        expect(sentences).toContain('Is a equal to c? Yes: both link to the same array.')
        expect(sentences).toContain('Is {} equal to {}? No: two different objects, even if they look the same.')
    })

    it('says that == turns a text into a number', () => {
        expect(first('const a = 5 == "5"')).toBe('Is 5 equal to "5"? Yes: == turns the text into a number first.')
        expect(first('const a = 5 == "6"')).toBe('Is 5 equal to "6"? No, so it is false.')
    })

    it('says that + joins a number and a text that reads like a number', () => {
        expect(first('const a = 1 + "2"')).toBe('1 + "2" is "12": "2" is a text, so + joins the two.')
        const sentences = sentencesOf('let total = 0\ntotal += "3"\ntotal += 4\n')
        expect(sentences).toContain('0 + "3" is "03": "3" is a text, so + joins the two. total now holds "03".')
        expect(sentences).toContain('"03" + 4 is "034": "03" is a text, so + joins the two. total now holds "034".')
    })

    it('says nothing more where a text is joined on purpose', () => {
        expect(sentencesOf('const a = "Total: " + 5')).toContain('"Total: " + 5 is "Total: 5".')
        expect(first('const a = "a" + "b"')).toBe('"a" + "b" is "ab".')
        expect(sentencesOf('let line = "n = "\nline += 4\n')).toContain('+= changes line using the right side. "n = " + 4 is "n = 4", so line now holds "n = 4".')
    })

    it('says why a sum is NaN', () => {
        expect(first('let x\nconst a = x + 1')).toBe('undefined + 1 is NaN: undefined is not a number.')
        expect(first('const a = "abc" * 2')).toBe('"abc" * 2 is NaN: "abc" is not a number.')
        expect(first('const a = "3" * 2')).toBe('"3" * 2 is 6.')
        expect(first('const a = NaN + 1')).toBe('NaN + 1 is NaN.')
    })

    it('says that two texts are compared letter by letter', () => {
        expect(first('const a = "10" < "9"')).toBe('Is "10" less than "9"? Yes: texts are compared letter by letter.')
        expect(first('const a = "b" < "a"')).toBe('Is "b" less than "a"? No, so it is false.')
        expect(first('const a = "10" < 9')).toBe('Is "10" less than 9? No, so it is false.')
    })
})

describe('a built-in whose answer is not what the code seems to ask for', () => {
    it('says that sort compares numbers as texts, and how to sort them as numbers', () => {
        const sentences = sentencesOf('const a = [10, 9, 1]\na.sort()\nconst b = [1, 5, 10].toSorted()\n')
        expect(sentences).toContain('a.sort() puts the items of a in order: sort compares as texts, so 10 comes before 9. Write sort((a, b) => a - b).')
        expect(sentences).toContain('[1, 5, 10].toSorted() is [1, 10, 5]: toSorted compares as texts, so 10 comes before 5. Write toSorted((a, b) => a - b).')
    })

    it('says nothing more for a sort that came out right, for texts, or with a function', () => {
        const sentences = sentencesOf('const a = [3, 1, 2].sort()\nconst b = ["b", "a"].sort()\nconst c = [10, 9, 1].sort((x, y) => x - y)\nconst d = [10, "9", 1].sort()\n')
        expect(sentences).toContain('[3, 1, 2].sort() puts the items of the array in order: [1, 2, 3].')
        expect(sentences).toContain('["b", "a"].sort() puts the items of the array in order: ["a", "b"].')
        expect(sentences.join(' ')).not.toContain('compares as texts')
    })

    it('says that push gives back the new length, where the line uses the answer', () => {
        const sentences = sentencesOf('const list = [1, 2, 3]\nconst more = list.push(4)\nconst size = list.unshift(0).length\n')
        expect(sentences).toContain('list.push(4) adds 4 to the end of list. It gives back the new length, 4, not the array.')
        expect(sentences).toContain('list.unshift(0) adds 0 to the start of list. It gives back the new length, 5, not the array.')
        expect(sentences).toContain('list.unshift(0).length is undefined: 5 is a number, and has no length.')
    })

    it('says how long the array is now for a push on a line of its own', () => {
        const sentences = sentencesOf('const list = [1]\nlist.push(2)\n')
        expect(sentences).toContain('list.push(2) adds 2 to the end of list. It now has 2 items.')
    })

    it('says that nothing keeps the new text of a method called on a line of its own', () => {
        const sentences = sentencesOf('let name = "ana"\nname.toUpperCase()\n" hi ".trim()\n')
        expect(sentences).toContain('"ana".toUpperCase() is "ANA", but nothing keeps it: name is still "ana".')
        expect(sentences).toContain('" hi ".trim() is "hi", but nothing keeps it.')
    })

    it('says so for a new array too', () => {
        const sentences = sentencesOf('const nums = [1, 2, 3]\nnums.slice(1)\nnums.filter(n => n > 1)\n')
        expect(sentences).toContain('nums.slice(1) is [2, 3], but nothing keeps it. slice does not change nums.')
        expect(sentences).toContain('filter is done. It made a new array of the items it kept: [2, 3], but nothing keeps it. filter does not change nums.')
    })

    it('says nothing more where the answer is kept, or where the method changes the array', () => {
        const sentences = sentencesOf('let name = "ana"\nname = name.toUpperCase()\nconst nums = [2, 1]\nconst rest = nums.slice(1)\nnums.reverse()\n')
        expect(sentences).toContain('"ana".toUpperCase() is "ANA": a new text in capital letters.')
        expect(sentences).toContain('nums.slice(1) is [1]: a new array with the items from place 1 to the end.')
        expect(sentences).toContain('nums.reverse() turns the order of nums around. No new array is made.')
        expect(sentences.join(' ')).not.toContain('nothing keeps it')
    })

    it('says which text is not a number', () => {
        const sentences = sentencesOf('const a = parseInt("abc")\nconst b = Number("12px")\nconst c = parseFloat("x1")\nconst d = Number("12")\n')
        expect(sentences).toContain('parseInt("abc") is NaN: "abc" does not start with a number.')
        expect(sentences).toContain('Number("12px") is NaN: "12px" is not a number.')
        expect(sentences).toContain('parseFloat("x1") is NaN: "x1" does not start with a number.')
        expect(sentences).toContain('Number("12") is 12: the text turned into a number.')
    })
})

describe('a function named without ( )', () => {
    it('says that it is not called, on a line of its own', () => {
        const sentences = sentencesOf('function greet() {\n  console.log("hi")\n}\ngreet\nconst name = "ana"\nname.trim\nconst user = { hi() {} }\nuser.hi\n')
        expect(sentences).toContain('greet is a function in memory. Without ( ) it is not called: write greet().')
        expect(sentences).toContain('name.trim is a function built into JavaScript. Without ( ) it is not called: write name.trim().')
        expect(sentences).toContain('user.hi is a function. Without ( ) it is not called: write user.hi().')
    })

    it('says nothing more where the function is handed on or called', () => {
        const sentences = sentencesOf('function greet() {}\nconst same = greet\ngreet()\nsetTimeout(greet, 0)\n')
        expect(sentences.join(' ')).not.toContain('Without ( )')
    })
})

describe('a sum of decimals', () => {
    it('says that the answer is a tiny bit off, and what it should be', () => {
        const sentences = sentencesOf('const a = 0.1 + 0.2\nconst b = 1.1 * 3\nconst c = 0.3 - 0.1\n')
        expect(sentences).toContain('0.1 + 0.2 is 0.30000000000000004, not 0.3: computers keep decimals a tiny bit off.')
        expect(sentences).toContain('1.1 * 3 is 3.3000000000000003, not 3.3: computers keep decimals a tiny bit off.')
        expect(sentences).toContain('0.3 - 0.1 is 0.19999999999999998, not 0.2: computers keep decimals a tiny bit off.')
    })

    it('says so for += too', () => {
        const sentences = sentencesOf('let total = 0.1\ntotal += 0.2\n')
        expect(sentences).toContain('0.1 + 0.2 is 0.30000000000000004, not 0.3: computers keep decimals a tiny bit off. total now holds 0.30000000000000004.')
    })

    it('says nothing more for a sum that is exact, or one that lands on the short number again', () => {
        const sentences = sentencesOf('const a = 0.5 + 0.25\nconst b = 2 * 3\nconst c = 1.5 - 2\nlet d = 0.1 + 0.2\nd = d + 0.1\nconst e = 10 / 3\n')
        expect(sentences).toContain('0.5 + 0.25 is 0.75.')
        expect(sentences).toContain('1.5 - 2 is -0.5.')
        expect(sentences).toContain('10 / 3 is 3.3333333333333335.')
        expect(sentences.filter(sentence => sentence.includes('a tiny bit off'))).toHaveLength(1)
    })
})

describe('a write that does nothing', () => {
    it('says that a text cannot be changed', () => {
        const sentences = sentencesOf('let word = "cat"\nword[0] = "b"\n')
        expect(sentences).toContain('Nothing changes: a text cannot be changed, so JavaScript skips word[0] = "b".')
    })
})

describe('a function that builds an object, called without new', () => {
    const code = 'function Person(name) {\n  this.name = name\n  this.age = 1\n}\nconst ana = Person("Ana")\n'

    it('warns at the first this, and says how to call it', () => {
        const sentences = sentencesOf(code)
        expect(sentences).toContain('Careful: Person was called without new, so this is not a new object. Write new Person("Ana").')
        expect(sentences.filter(sentence => sentence.startsWith('Careful'))).toHaveLength(1)
    })

    it('says why the call gives undefined', () => {
        expect(sentencesOf(code)).toContain('Person("Ana") gives undefined: without new, no object is made.')
    })

    it('says nothing new with new, or for a function that only reads this', () => {
        const sentences = sentencesOf('function Person(name) {\n  this.name = name\n}\nconst ana = new Person("Ana")\nfunction Which() {\n  return this\n}\nconst w = Which()\nfunction tag() {\n  this.done = true\n}\ntag()\n')
        expect(sentences.join(' ')).not.toContain('without new')
    })
})

describe('a return alone on its line', () => {
    it('warns that the line under it never runs', () => {
        const sentences = sentencesOf('function total(a, b) {\n  return\n    a + b\n}\nconst t = total(1, 2)\n')
        expect(sentences).toContain('Careful: return is alone on its line, so it gives back nothing. The line under it never runs.')
    })

    it('says nothing new for a return that ends a function early', () => {
        const sentences = sentencesOf('function f(x) {\n  if (x) return\n  console.log("more")\n}\nf(true)\nfunction g() {\n  return\n}\ng()\n')
        expect(sentences.filter(sentence => sentence === 'Next: stop and give back nothing.')).toHaveLength(2)
        expect(sentences.join(' ')).not.toContain('never runs')
    })
})

describe('a case without a break', () => {
    it('says that the code runs on into the next case', () => {
        const sentences = sentencesOf('const day = 2\nswitch (day) {\n  case 2:\n    console.log("two")\n  case 3:\n    console.log("three")\n    break\n  default:\n    console.log("other")\n}\n')
        expect(sentences).toContain('No break ends case 2, so the code runs on into case 3. Next: print a line on the screen.')
        expect(sentences.join(' ')).not.toContain('into default')
    })

    it('names default, and looks inside the { } of a case', () => {
        const sentences = sentencesOf('switch (1) {\n  case 1: {\n    const a = "one"\n  }\n  default: {\n    const b = "many"\n  }\n}\n')
        expect(sentences).toContain('No break ends case 1, so the code runs on into default. Next: put "many" in b.')
    })

    it('says nothing new for a case that matches itself, or for cases that share their code', () => {
        const sentences = sentencesOf('for (const n of [1, 3]) {\n  switch (n) {\n    case 1:\n    case 2:\n      console.log("low")\n      break\n    case 3:\n      console.log("three")\n  }\n}\n')
        expect(sentences.join(' ')).not.toContain('No break')
    })

    it('says nothing new when the case that has no break did not run', () => {
        const sentences = sentencesOf('switch (2) {\n  case 1:\n    console.log("one")\n  case 2:\n    console.log("two")\n}\n')
        expect(sentences).toContain('Next: print a line on the screen.')
    })
})

describe('a call that gives too few values', () => {
    it('names the inputs that get no value', () => {
        const sentences = sentencesOf('function add(a, b, c) {\n  return a + b\n}\nadd(2)\nconst o = { m(x) {} }\no.m()\n')
        expect(sentences).toContain('add(2) gets its own memory: a = 2, b = undefined and c = undefined. The call gives no value for b and c.')
        expect(sentences).toContain('o.m() gets its own memory: x = undefined. The call gives no value for x.')
    })

    it('says nothing new for an input with a default, the rest, a spread list, or a call by a built-in', () => {
        const sentences = sentencesOf('function add(a, b = 1, ...rest) {\n  return a + b\n}\nadd(1)\nconst pair = [1, 2]\nfunction two(a, b) {}\ntwo(...pair)\nfunction three(a, b, c, d) {}\n;[1].forEach(three)\ntwo(undefined, 1)\n')
        expect(sentences.join(' ')).not.toContain('gives no value')
    })
})

describe('a value given to a name that was never made', () => {
    it('warns that this makes a new variable, when a name of the code comes close', () => {
        const sentences = sentencesOf('let count = 0\ncuont = 5\nconsole.log(count)\n')
        expect(sentences).toContain('Careful: this makes a new variable, cuont. Did you mean count?')
        expect(sentences).not.toContain('cuont now holds 5.')
    })

    it('says so for a name in another case, inside a function', () => {
        const sentences = sentencesOf('let total = 0\nfunction add() { Total = total + 1 }\nadd()\n')
        expect(sentences).toContain("Careful: this makes a new variable, Total. Did you mean total? Upper and lower case letters count. It lives in the main program's memory.")
    })

    it('says nothing new for short names, for a name with no close one, or for the second write', () => {
        expect(sentencesOf('x = 5\ny = x + 1\n')).toContain('y now holds 6.')
        expect(sentencesOf('let count = 0\nwinner = "Ana"\n')).toContain('winner now holds "Ana".')
        const sentences = sentencesOf('let count = 0\ncuont = 5\ncuont = 6\n')
        expect(sentences.filter(sentence => sentence.startsWith('Careful'))).toHaveLength(1)
        expect(sentences).toContain('cuont now holds 6.')
    })
})

describe('a name that an object of JavaScript does not have', () => {
    it('names the close one, and says that the case counts', () => {
        const sentences = sentencesOf('const around = Math.pi * 2\n')
        expect(sentences).toContain('Math.pi is undefined: Math has no pi. Did you mean PI? Upper and lower case letters count.')
        expect(sentences).toContain('undefined * 2 is NaN: undefined is not a number.')
    })

    it('says so for a misspelled name', () => {
        expect(sentencesOf('const most = Number.MAX_VALU\n')).toContain('Number.MAX_VALU is undefined: Number has no MAX_VALU. Did you mean MAX_VALUE?')
    })

    it('leaves a variable of the program with that name alone', () => {
        expect(sentencesOf('const Math = { pi: 3 }\nconst half = Math.PI\n')).toContain('Math.PI is undefined: the object has no PI. Did you mean pi? Upper and lower case letters count.')
    })
})

describe('an array given to Math.max', () => {
    it('says that Math.max takes numbers, and how to spread the array', () => {
        const sentences = sentencesOf('const scores = [3, 9, 4]\nconst best = Math.max(scores)\n')
        expect(sentences).toContain('Math.max(scores) is NaN: Math.max takes numbers, not an array. Write Math.max(...scores).')
    })

    it('says so for Math.min and an array written in the call', () => {
        expect(sentencesOf('const least = Math.min([4, 2])\n')).toContain('Math.min([4, 2]) is NaN: Math.min takes numbers, not an array. Write the numbers without [ ].')
    })

    it('says nothing new for a spread array, or an array of one number', () => {
        expect(sentencesOf('const scores = [3, 9]\nconst best = Math.max(...scores)\n')).toContain('Math.max(...scores) is 9.')
        expect(sentencesOf('const best = Math.max([4])\n')).toContain('Math.max([4]) is 4.')
    })
})

describe('a promise used where its value is meant', () => {
    const GET_USER = 'async function getUser() { return { name: "Ana" } }\n'
    const GET_PRICE = 'async function getPrice() { return 5 }\n'
    const AWAIT_PRICE = 'To take the value out, write await getPrice().'

    it('says why a property of it is undefined, and names the call to wait for', () => {
        const sentences = sentencesOf(`${GET_USER}const user = getUser()\nconsole.log(user.name)\n`)
        expect(sentences).toContain('user.name is undefined: user is a promise, not the value in it. To take the value out, write await getUser().')
    })

    it('says so for a call that is read right away', () => {
        const sentences = sentencesOf(`${GET_USER}const name = getUser().name\n`)
        expect(sentences).toContain('getUser().name is undefined: getUser() gave a promise, not the value in it. To take the value out, write await getUser().')
    })

    it('says that await needs an async function, inside a function that is not', () => {
        const sentences = sentencesOf(`${GET_USER}function show() {\n  const user = getUser()\n  return user.name\n}\nshow()\n`)
        expect(sentences).toContain('user.name is undefined: user is a promise, not the value in it. To take the value out, write await getUser(), and mark this function async.')
    })

    it('says why a sum with it is a text, or NaN', () => {
        const sentences = sentencesOf(`${GET_PRICE}const price = getPrice()\nconst total = getPrice() + 1\nconst twice = price * 2\n`)
        expect(sentences).toContain(`getPrice() + 1 is "[object Promise]1": getPrice() gave a promise, not the value in it. ${AWAIT_PRICE}`)
        expect(sentences).toContain(`price * 2 is NaN: price is a promise, not the value in it. ${AWAIT_PRICE}`)
    })

    it('says why a comparison with it is false', () => {
        const sentences = sentencesOf(`${GET_PRICE}const price = getPrice()\nconst isBig = price > 3\nconst isFive = price === 5\n`)
        expect(sentences).toContain(`Is price greater than 3? No: price is a promise, not the value in it. ${AWAIT_PRICE}`)
        expect(sentences).toContain(`Is price equal to 5? No: price is a promise, not the value in it. ${AWAIT_PRICE}`)
    })

    it('says so for += and for a text with a hole', () => {
        const sentences = sentencesOf(`${GET_PRICE}const price = getPrice()\nlet total = 1\ntotal += price\nconst label = \`costs \${price}\`\n`)
        expect(sentences).toContain(`1 + price is "1[object Promise]": price is a promise, not the value in it. ${AWAIT_PRICE} total now holds "1[object Promise]".`)
        expect(sentences).toContain(`The hole is filled: the text is "costs [object Promise]". price is a promise, not the value in it. ${AWAIT_PRICE}`)
    })

    it('leaves a promise alone where the code means the promise', () => {
        const sentences = sentencesOf(`${GET_PRICE}const price = getPrice()\nconst other = getPrice()\nconst none = price === undefined\nconst same = price === other\nconst then = price.then\nconst value = await price\nconst twice = value * 2\n`)
        expect(sentences).toContain('Is price equal to undefined? No, so it is false.')
        expect(sentences).toContain('Is price equal to other? No: two different objects, even if they look the same.')
        expect(sentences).toContain('price.then is a function built into JavaScript.')
        expect(sentences).toContain('5 * 2 is 10.')
        expect(sentences.filter(sentence => sentence.includes('not the value in it'))).toEqual([])
    })
})

describe('a line that starts with [ or ( under a line with no ;', () => {
    it('says that the two lines are read as one, before the line runs and where it fails', () => {
        const sentences = sentencesOf('let a = 1\nlet b = 2\n[a, b] = [b, a]\n')
        expect(sentences).toContain('Careful: no ; ends the line above the [, so JavaScript reads both lines as one: 2[a, b]. Put a ; in front of the [.')
        expect(sentences).toContain("ReferenceError: Cannot access 'b' before initialization. No ; ends the line above the [, so JavaScript reads both lines as one: 2[a, b]. Put a ; in front of the [.")
    })

    it('says so for a list that is looped over', () => {
        const sentences = sentencesOf('const total = 5\n[1, 2].forEach(n => console.log(n))\n')
        expect(sentences).toContain("TypeError: Cannot read properties of undefined (reading 'forEach'). No ; ends the line above the [, so JavaScript reads both lines as one: 5[1, 2]. Put a ; in front of the [.")
    })

    it('says so for a ( that calls the value of the line above', () => {
        const sentences = sentencesOf('const name = "Ana"\n(function () { console.log(name) })()\n')
        expect(sentences).toContain('Careful: no ; ends the line above the (, so JavaScript reads both lines as one. Put a ; in front of the (.')
        expect(sentences).toContain('TypeError: "Ana" is not a function. No ; ends the line above the (, so JavaScript reads both lines as one. Put a ; in front of the (.')
    })

    it('says so when the joined line happens to work', () => {
        const sentences = sentencesOf('const list = [10, 20]\nconst first = list\n[0]\n')
        expect(sentences).toContain('Careful: no ; ends the line above the [, so JavaScript reads both lines as one: list[0]. Put a ; in front of the [.')
    })

    it('leaves code alone that goes on over lines on purpose, and lines that end with ;', () => {
        const code = 'const grid = [[1, 2], [3, 4]]\nconst cell = grid[\n  1\n][0]\nconst most = Math.max(\n  1,\n  2\n)\nconst text = [1, 2]\n  .map(n => n * 2)\n  .join(", ");\n[cell, most].forEach(n => console.log(n))\n'
        expect(sentencesOf(code).filter(sentence => sentence.includes('reads both lines as one'))).toEqual([])
    })
})

describe('a test that asks something else than it seems to', () => {
    it('says that nothing is equal to NaN', () => {
        const sentences = sentencesOf('const result = Number("abc")\nif (result === NaN) {\n  console.log("no")\n}\nconsole.log(NaN != result)\n')
        expect(sentences).toContain('Is NaN equal to NaN? No: NaN is never equal to anything, not even to NaN. To check for it, write Number.isNaN(result). Skip the code inside the if.')
        expect(sentences).toContain('Is NaN not equal to NaN? Yes: NaN is never equal to anything, not even to NaN. To check for it, write Number.isNaN(result).')
    })

    it('says that typeof gives a text', () => {
        const sentences = sentencesOf('const x = 5\nif (typeof x === undefined) {\n  console.log("no value")\n}\nconsole.log(typeof x === "number", typeof x == 5)\n')
        expect(sentences).toContain('Is "number" equal to undefined? No: typeof always gives a text, like "number". Write typeof x === "undefined". Skip the code inside the if.')
        expect(sentences).toContain('Is "number" equal to "number"? Yes, so it is true.')
        expect(sentences).toContain('Is "number" equal to 5? No: typeof always gives a text, like "number". Compare it with a text.')
    })

    it('says what the second comparison of a chain compares', () => {
        const sentences = sentencesOf('const age = 30\nif (18 < age < 25) {\n  console.log("young")\n}\n')
        expect(sentences).toContain('Is true less than 25? Yes: 18 < age is true by now, and true counts as 1. To check both, write 18 < age && age < 25. Run the code inside the if.')
        // a true or false that is compared on purpose gets no word
        expect(sentencesOf('const done = true\nconsole.log(done < 2)\n')).toContain('Is true less than 2? Yes, so it is true.')
    })

    it('says that a value on its own is no second comparison', () => {
        const sentences = sentencesOf('const role = "guest"\nif (role === "admin" || "owner") {\n  console.log("welcome")\n}\n')
        expect(sentences).toContain('Careful: the right side is only "owner", not a comparison, so the answer is "owner". To compare both, write role === "admin" || role === "owner". That counts as true. Run the code inside the if.')
        expect(sentencesOf('const n = 3\nconsole.log(n == 1 || 2 || 3)\n')).toContain('Careful: the right side is only 2, not a comparison, so the answer is 2. To compare both, write n == 1 || n == 2. That counts as true, so the || skips the right side.')
    })

    it('leaves a value that stands in for a missing one alone', () => {
        const sentences = sentencesOf('const name = ""\nconst shown = name || "nobody"\nconst kind = name === "" || 5\n')
        expect(sentences).toContain('"" || "nobody" is "nobody".')
        expect(sentences.some(sentence => sentence.includes('not a comparison'))).toBe(false)
    })

    it('says that a function without ( ) is compared, not its answer', () => {
        const sentences = sentencesOf('const name = "Ana"\nif (name.toLowerCase === "ana") {\n  console.log("found")\n}\n')
        expect(sentences).toContain('Is "Ana".toLowerCase equal to "ana"? No: name.toLowerCase is the function itself, not its answer. To call it, write name.toLowerCase(). Skip the code inside the if.')
        const own = sentencesOf('function isEmpty() {\n  return true\n}\nconsole.log(isEmpty == true, isEmpty === null, isEmpty === isEmpty)\n')
        expect(own).toContain('Is isEmpty equal to true? No: isEmpty is the function itself, not its answer. To call it, write isEmpty().')
        expect(own).toContain('Is isEmpty equal to null? No, so it is false.')
        expect(own).toContain('Is isEmpty equal to isEmpty? Yes, so it is true.')
    })
})

describe('a sign that stands in the wrong place', () => {
    it('says that a ; after the ) ends an if', () => {
        const sentences = sentencesOf('const x = 2\nif (x > 5); {\n  console.log("big")\n}\n')
        expect(sentences).toContain('Careful: the ; after the ) ends this if. The { } block under it is not part of it and always runs.')
        expect(sentences).toContain('Print big on the screen.')
    })

    it('says that a ; after the ) is the whole body of a loop', () => {
        const sentences = sentencesOf('for (let i = 0; i < 2; i++); {\n  console.log("round")\n}\n')
        expect(sentences).toContain('Careful: the ; after the ) is the whole body of this loop. The { } block under it runs once, after the loop.')
        // the ; itself takes no step
        expect(sentences.some(sentence => sentence.includes('Next: ;'))).toBe(false)
    })

    it('leaves a loop without a body alone when no block comes after it', () => {
        const sentences = sentencesOf('let n = 0\nwhile (n++ < 2);\nconsole.log(n)\nif (n) ; else {\n  n = 5\n}\n')
        expect(sentences.some(sentence => sentence.startsWith('Careful'))).toBe(false)
    })

    it('says that =+ is not +=', () => {
        const sentences = sentencesOf('let score = 5\nscore =+ 2\nscore =- 1\nscore = -1\nscore=+2\n')
        expect(sentences).toContain('score now holds 2. Careful: =+ is not +=. To add 2, write score += 2.')
        expect(sentences).toContain('score now holds -1. Careful: =- is not -=. To take away 1, write score -= 1.')
        expect(sentences.filter(sentence => sentence.includes('Careful'))).toHaveLength(2)
    })
})

describe('a value that is missing where the code reads it', () => {
    it('says that a dot reads the property of that name, not the one a variable holds', () => {
        const sentences = sentencesOf('const key = "name"\nconst user = { name: "Ana" }\nconsole.log(user.key)\n')
        expect(sentences).toContain('user.key is undefined: the object has no key. To use the variable key, which holds "name", write user[key].')
        expect(sentencesOf('const i = 1\nconst list = ["a", "b"]\nconsole.log(list.i)\n')).toContain('list.i is undefined: the array has no i. To use the variable i, which holds 1, write list[i].')
        // a variable that holds no name of the object gets no word
        expect(sentencesOf('const key = "age"\nconst user = { name: "Ana" }\nconsole.log(user.key)\n')).toContain('user.key is undefined: the object has no key.')
    })

    it('says that an object has no length', () => {
        const sentences = sentencesOf('const user = { name: "Ana", age: 3 }\nconsole.log(user.length)\n')
        expect(sentences).toContain('user.length is undefined: the object has no length. Only arrays and texts have a length. For the number of properties, write Object.keys(user).length.')
    })

    it('says that a sum has no value to start from', () => {
        const sentences = sentencesOf('let total\ntotal += 5\nlet text\ntext += "a"\nlet count\ncount++\n')
        expect(sentences).toContain('undefined + 5 is NaN: total has no value yet. Give it one to start from, like total = 0. total now holds NaN.')
        expect(sentences).toContain('undefined + "a" is "undefineda": text has no value yet. Give it one to start from, like text = "". text now holds "undefineda".')
        expect(sentences).toContain('The ++ adds 1 to count. count now holds NaN. count had no value yet. Give it one to start from, like count = 0.')
    })

    it('says that a text is not found among numbers, and a number not among texts', () => {
        const sentences = sentencesOf('const nums = [1, 2, 3]\nconsole.log(nums.includes("2"), nums.indexOf("3"), nums.includes(5))\nconsole.log(["1", "2"].includes(2))\n')
        expect(sentences).toContain('nums.includes("2") is false: "2" is a text, and the array holds the number 2.')
        expect(sentences).toContain('nums.indexOf("3") is -1: "3" is a text, and the array holds the number 3.')
        expect(sentences).toContain('nums.includes(5) is false: 5 is not in the array.')
        expect(sentences).toContain('["1", "2"].includes(2) is false: 2 is a number, and the array holds the text "2".')
    })
})

describe('a return that gives its value to another function', () => {
    it('says that the return of a function given to forEach is not the return of the function around it', () => {
        const sentences = sentencesOf('function findBig(list) {\n  list.forEach(n => {\n    if (n > 5) return n\n  })\n}\nconsole.log(findBig([3, 9]))\n')
        expect(sentences).toContain('The function(3) card is finished. forEach needs no answer.')
        expect(sentences).toContain('The function(9) card is finished. forEach does nothing with its answer, 9.')
        expect(sentences).toContain('findBig([3, 9]) gives undefined: the return inside belongs to the inner function, not to findBig.')
    })

    it('says nothing of an arrow without { } that changes a value', () => {
        const sentences = sentencesOf('let total = 0;\n[1, 2].forEach(n => total += n)\n')
        expect(sentences).toContain('The function(2) card is finished. forEach needs no answer.')
    })

    it('says that no return ran, where the function has one', () => {
        const sentences = sentencesOf('function sign(n) {\n  if (n > 0) return "plus"\n}\nconst s = sign(-1)\n')
        expect(sentences).toContain('sign(-1) gives undefined: sign ended without running a return.')
    })
})

describe('a value that counts as true or false against its looks', () => {
    it('says that a text like "false" counts as true', () => {
        const sentences = sentencesOf('const isReady = "false"\nif (isReady) console.log("go")\nlet answer = "no"\nwhile (answer) { answer = "" }\n')
        expect(sentences).toContain('isReady is "false". Careful: "false" is a text, and every text but "" counts as true. Run the code inside the if.')
        expect(sentences).toContain('answer is "no". Careful: "no" is a text, and every text but "" counts as true. Round 1 starts.')
        expect(sentences).toContain('answer is "". That counts as false. The loop ends after 1 round.')
    })

    it('says that an empty array counts as true', () => {
        const sentences = sentencesOf('const list = []\nif (list) console.log("has items")\nconst full = [1]\nconst label = full ? "some" : "none"\n')
        expect(sentences).toContain('list is a link to []. Careful: an array counts as true, an empty one too. To check for items, write list.length > 0. Run the code inside the if.')
        expect(sentences).toContain('full is a link to [1]. That counts as true. The ? picks "some".')
    })

    it('says that the place indexOf found is no yes or no', () => {
        const sentences = sentencesOf('const nums = [1, 2]\nif (nums.indexOf(1)) console.log("found")\nif (nums.indexOf(9)) console.log("found")\nif (nums.indexOf(2)) console.log("found")\n')
        expect(sentences).toContain('nums.indexOf(1) is 0: the first 1 is at place 0 of the array. Careful: the place 0 counts as false. Write nums.indexOf(1) !== -1. Skip the code inside the if.')
        expect(sentences).toContain('nums.indexOf(9) is -1: -1 means that 9 is not in the array. Careful: -1, "not found", counts as true. Write nums.indexOf(9) !== -1. Run the code inside the if.')
        expect(sentences.some(sentence => sentence.startsWith('nums.indexOf(2) is 1') && sentence.endsWith('That counts as true. Run the code inside the if.'))).toBe(true)
    })

    it('says that a case must match in type too', () => {
        const sentences = sentencesOf('const day = 3\nswitch (day) {\n  case "3": console.log("Wed"); break\n  case 4: break\n  default: console.log("other")\n}\n')
        expect(sentences).toContain('3 is not "3": a number never matches a text. Try the next case.')
        expect(sentences).toContain('3 is not 4. No case matches, so default runs.')
    })
})

describe('a place or a name that is not the one meant', () => {
    it('says that an array and a text have no place -1', () => {
        const sentences = sentencesOf('const fruits = ["apple", "pear"]\nconsole.log(fruits[-1])\nconst word = "hey"\nlet i = -2\nconsole.log(word[-1], fruits[i])\n')
        expect(sentences).toContain('fruits[-1] is undefined: places start at 0, so the array has no place -1. To count from the end, write fruits.at(-1).')
        expect(sentences).toContain('word[-1] is undefined: places start at 0, so a text has no place -1. To count from the end, write word.at(-1).')
        expect(sentences).toContain('fruits[i] is undefined: places start at 0, so the array has no place -2.')
    })

    it('says that + joins once the left side is a text', () => {
        const sentences = sentencesOf('const age = 34\nconsole.log("Age: " + age + 1)\nconsole.log("Age: " + (age + 1))\nconsole.log("v" + 1 + "." + 2)\n')
        expect(sentences).toContain('"Age: 34" + 1 is "Age: 341": the left side is a text by now, so + joins. To add the numbers first, write (age + 1).')
        expect(sentences).toContain('"Age: " + 35 is "Age: 35".')
        expect(sentences).toContain('"v1." + 2 is "v1.2".')
    })

    it('says that a variable made in a block is not the one outside of the same name', () => {
        const sentences = sentencesOf('let score = 10\nif (score > 5) {\n  let score = 0\n  let bonus = 1\n}\nif (score) { const later = 1 }\nconst later = 2\n')
        expect(sentences).toContain('Make room for score and bonus. They live only inside the if. The score outside is another variable, and keeps its value.')
        // the name outside has no value yet: it is made further down
        expect(sentences).toContain('Make room for later. It lives only inside the if.')
    })

    it('says that for...in gives the places of an array, as texts', () => {
        const sentences = sentencesOf('const nums = [10, 20]\nfor (const i in nums) {\n  console.log(i + 1)\n}\nconst user = { a: 1 }\nfor (const key in user) console.log(key)\n')
        expect(sentences).toContain('i now holds "0", a text: for...in gives the places of an array, not its items. For the items, write for...of.')
        expect(sentences).toContain('i now holds "1", the next property name of nums.')
        expect(sentences).toContain('key now holds "a", the first property name of user.')
    })
})

describe('an answer that reads like its own question', () => {
    it('says the code of a minus before a name, not "-2 is -2"', () => {
        const sentences = sentencesOf('let x = 5\nlet y = -x\nlet z = -(-x)\n')
        expect(sentences).toContain('-x is -5.')
        expect(sentences).toContain('-(-5) is 5.')
        expect(sentences).not.toContain('-5 is -5.')
    })
})

describe('a value that is kept another way than the code reads or writes it', () => {
    it('says that name = name in a constructor gives the object nothing', () => {
        const sentences = sentencesOf('class Dog {\n  constructor(name) { name = name }\n}\nnew Dog("Rex")\nlet x = 1\nx = x\n')
        expect(sentences).toContain('name now holds "Rex". Careful: this gives name its own value back, so nothing changes. To keep it in the object, write this.name = name.')
        expect(sentences).toContain('x now holds 1. Careful: this gives x its own value back, so nothing changes.')
    })

    it('says that a #private field cannot be read from outside its class', () => {
        const sentences = sentencesOf('class Box {\n  #size = 1\n}\nconst b = new Box()\nconsole.log(b.size, b.width)\n')
        expect(sentences).toContain('b.size is undefined: #size is private. Only the code inside the class can read it, as this.#size.')
        expect(sentences).toContain('b.width is undefined: the object has no width.')
    })

    it('says that a map and a set are not read or written like an object', () => {
        const sentences = sentencesOf('const m = new Map()\nm["a"] = 1\nm.set("b", 2)\nconsole.log(m.b, m.length)\nconst set = new Set([1, 2])\nconsole.log(set[0], set.length)\n')
        expect(sentences).toContain('m["a"] now holds 1. Careful: this makes a plain property, not a key of the map. Write m.set("a", 1).')
        expect(sentences).toContain('m.b is undefined: a map keeps its keys apart from its properties. To read a key, write m.get("b").')
        expect(sentences).toContain('m.length is undefined: a map has no length. Its number of items is m.size.')
        expect(sentences).toContain('set[0] is undefined: a set has no places. [...set][0] gives item 0.')
        expect(sentences).toContain('set.length is undefined: a set has no length. Its number of items is set.size.')
    })

    it('says that a text in JSON is not an object yet', () => {
        const sentences = sentencesOf('const s = JSON.stringify({ a: 1 })\nconsole.log(s.a, s.b)\n')
        expect(sentences).toContain('s.a is undefined: a text has no a. s is a text in JSON, not an object yet. JSON.parse(s) turns it into one.')
        expect(sentences).toContain('s.b is undefined: a text has no b.')
    })
})

describe('code that waits, written so that nothing waits', () => {
    it('says that a promise whose function never calls resolve stays pending', () => {
        const sentences = sentencesOf('const p = new Promise(resolve => { return 5 })\nconst q = new Promise(() => {})\nconst ok = new Promise(done => setTimeout(done, 5))\nconst bad = new Promise((yes, no) => no(new Error("x")))\nbad.catch(() => 0)\n')
        expect(sentences).toContain('new Promise(resolve => { return 5 }) is a new promise. It is pending: it has no value yet. Careful: the function never calls resolve, so this promise stays pending for good.')
        expect(sentences).toContain('new Promise(() => {}) is a new promise. It is pending: it has no value yet. Careful: the function takes no input to call, so nothing can ever give this promise a value.')
        expect(sentences).toContain('new Promise(done => setTimeout(done, 5)) is a new promise. It is pending: it has no value yet.')
        expect(sentences.filter(sentence => sentence.includes('never calls'))).toHaveLength(1)
    })

    it('says that a then without a return hands undefined to the next then', () => {
        const sentences = sentencesOf('const p = Promise.resolve(1)\np.then(v => { v + 1 }).then(w => console.log(w))\n')
        expect(sentences).toContain('The function(1) card is finished. It has no return, so the next then gets undefined.')
        // the last then of a chain, and a then before one that takes no value, need no return
        const fine = sentencesOf('const p = Promise.resolve(1)\np.then(v => { console.log(v) }).then(() => console.log("done"))\n')
        expect(fine.filter(sentence => sentence.includes('has no return'))).toEqual([])
    })

    it('says that forEach does not wait for an async function', () => {
        const sentences = sentencesOf('const wait = ms => new Promise(r => setTimeout(r, ms))\n;[1, 2].forEach(async n => { await wait(5); console.log(n) })\n;[1].forEach(n => console.log(n))\n')
        expect(sentences).toContain('forEach is done. Careful: it did not wait for the async functions. Each one goes on later. To wait for each, use for...of with await.')
        expect(sentences).toContain('forEach is done. It gives nothing back.')
    })
})

describe('an arrow where greater or equal is meant', () => {
    it('says that => makes a function, which counts as true', () => {
        const sentences = sentencesOf('const age = 12\nif (age => 18) {\n  console.log("adult")\n}\n')
        expect(sentences).toContain('A new function is made: age => 18. Its code does not run yet. Careful: => makes a function, and a function counts as true. Greater or equal is written >=: age >= 18. Run the code inside the if.')
    })

    it('says so for the test of a loop too', () => {
        const sentences = sentencesOf('for (let i = 5; i => 0; i--) {\n  break\n}\n')
        expect(sentences).toContain('A new function is made: i => 0. Its code does not run yet. Careful: => makes a function, and a function counts as true. Greater or equal is written >=: i >= 0. Round 1 starts.')
    })

    it('leaves a function that a test calls alone', () => {
        const sentences = sentencesOf('const nums = [1, 5]\nif (nums.some(n => n > 3)) {\n  console.log("big")\n}\n')
        expect(sentences.filter(sentence => sentence.includes('Careful'))).toEqual([])
    })
})

describe('a loop with a mistake in it', () => {
    it('says where the items are when the code reads one place past the last', () => {
        const sentences = sentencesOf('const list = [4, 8, 15]\nfor (let i = 0; i <= list.length; i++) {\n  console.log(list[i])\n}\nconst none = []\nconst word = "hey"\nconst blank = ""\nconsole.log(none[0], word[3], blank[0])\n')
        expect(sentences).toContain('list[i] is undefined: the array has no item 3. Its 3 items are at places 0 to 2.')
        expect(sentences).toContain('none[0] is undefined: the array is empty.')
        expect(sentences).toContain('word[3] is undefined: the text has no character at place 3. Its 3 characters are at places 0 to 2.')
        expect(sentences).toContain('blank[0] is undefined: the text is empty.')
    })

    it('says that nothing keeps the answer of a sum on a line of its own', () => {
        const sentences = sentencesOf('let text = ""\nconst nums = [3]\nfor (let i = 0; i < 1; i++) {\n  text + i\n  nums[i] * 2\n}\n')
        expect(sentences).toContain('"" + 0 is "0". Careful: nothing keeps this answer, so text is still "". To change text, write text += i.')
        expect(sentences).toContain('3 * 2 is 6. Careful: nothing keeps this answer. To change nums[i], write nums[i] *= 2.')
    })

    it('says so for the last part of a for loop', () => {
        const sentences = sentencesOf('for (let i = 0; i < 1; i + 1) {\n  break\n}\nfor (let j = 0; j < 1; j++) {\n  j + 1\n  continue\n}\n')
        expect(sentences.filter(sentence => sentence.includes('nothing keeps'))).toEqual(['0 + 1 is 1. Careful: nothing keeps this answer, so j is still 0. To change j, write j += 1.'])
        const stuck = sentencesOf('let n = 0\nfor (let i = 0; i < 2; i + 1) {\n  n++\n  if (n > 1) break\n}\n')
        expect(stuck).toContain('0 + 1 is 1. Careful: nothing keeps this answer, so i is still 0. To change i, write i += 1.')
    })

    it('offers return for the last line of a function that has none', () => {
        const sentences = sentencesOf('function add(a, b) {\n  a + b\n}\nadd(2, 3)\n')
        expect(sentences).toContain('2 + 3 is 5. Careful: nothing keeps this answer. To give it back, put return in front of it.')
    })

    it('takes a line that only tries a thing out for no mistake', () => {
        const sentences = sentencesOf('2 + 3\n"5" + 1\nconst a = 1\na === 1\n')
        expect(sentences.filter(sentence => sentence.includes('Careful'))).toEqual([])
    })

    it('says that an array is not its number of items', () => {
        const sentences = sentencesOf('const nums = [1, 2, 3]\nfor (let i = 0; i < nums; i++) {\n  console.log(i)\n}\n')
        expect(sentences).toContain('Is 0 less than nums? No: an array is not a number. For how many items it has, write nums.length. The loop never runs.')
    })

    it('says that a loop whose every path returns has one round only', () => {
        const sentences = sentencesOf('function hasBig(nums) {\n  for (const n of nums) {\n    if (n > 10) {\n      return true\n    } else {\n      return false\n    }\n  }\n}\nhasBig([1, 50])\n')
        expect(sentences).toContain('hasBig(array) is done. It gives back false. Careful: every path through the loop ends with a return, so it never gets to a second round.')
    })

    it('leaves a return in an if alone, and a loop that is one return', () => {
        const find = sentencesOf('function first(nums) {\n  for (const n of nums) {\n    if (n > 10) return n\n  }\n  return -1\n}\nfirst([50])\nfunction isEmpty(o) {\n  for (const key in o) return false\n  return true\n}\nisEmpty({ a: 1 })\n')
        expect(find.filter(sentence => sentence.includes('Careful'))).toEqual([])
    })
})

describe('a call that does not do what it looks like', () => {
    it('says that a new value for an input stays inside the function', () => {
        const sentences = sentencesOf('function reset(count) {\n  count = 0\n}\nlet score = 5\nreset(score)\nlet count = 3\nreset(count)\nreset(7)\n')
        expect(sentences).toContain("count now holds 0. Careful: this changes only count, the function's own variable. The score that the call passed in stays as it is.")
        expect(sentences).toContain("count now holds 0. Careful: this changes only count, the function's own variable. The count outside is another variable, and stays as it is.")
        expect(sentences).toContain("count now holds 0. Careful: this changes only count, the function's own variable. Nothing outside the function changes.")
    })

    it('says so for an array that is swapped for a new one, and for the item of a forEach', () => {
        const sentences = sentencesOf('function addItem(list) {\n  list = [...list, 4]\n}\nconst nums = [1, 2]\naddItem(nums)\nnums.forEach(n => {\n  n = n * 2\n})\n')
        expect(sentences).toContain("list now holds a link to [1, 2, 4]. Careful: this changes only list, the function's own variable. The nums that the call passed in stays as it is.")
        expect(sentences).toContain("n now holds 2. Careful: this changes only n, the function's own variable. The item in the array stays as it is.")
    })

    it('takes an input that the function goes on to use for no mistake', () => {
        const sentences = sentencesOf('function tidy(text) {\n  text = text.trim()\n  return text\n}\ntidy(" a ")\nfunction half(n) {\n  while (n > 1) {\n    n = n / 2\n  }\n}\nhalf(4)\nfunction pick(a) {\n  a = a || 1\n  const twice = () => a * 2\n}\npick(0)\n')
        expect(sentences.filter(sentence => sentence.includes('Careful'))).toEqual([])
    })

    it('says which values of a call nothing takes', () => {
        const sentences = sentencesOf('function add(a, b) {\n  return a + b\n}\nadd(2, 3, 4)\nfunction hello() {}\nhello("Ana", 3)\n')
        expect(sentences).toContain('add(2, 3, 4) gets its own memory: a = 2 and b = 3. The function takes 2 values, so 4 is not used.')
        expect(sentences).toContain('A new card opens for hello("Ana", 3). The main program waits for its answer. The function takes no values, so "Ana" and 3 are not used.')
    })

    it('says nothing of more values for a function that takes them all, or that a built-in calls', () => {
        const sentences = sentencesOf('function sum(...nums) {\n  return nums.length\n}\nsum(1, 2)\nfunction count() {\n  return arguments.length\n}\ncount(1, 2)\nconst double = n => n * 2\n;[1, 2].map(double)\ndouble.call(null, 1, 2)\n')
        expect(sentences.filter(sentence => sentence.includes('not used'))).toEqual([])
    })

    it('says what a division by 0 gives', () => {
        const sentences = sentencesOf('const count = 0\nconsole.log(5 / count, 7 % count, 0 / count)\n')
        expect(sentences).toContain('5 / 0 is Infinity: a division by 0 gives no error in JavaScript, but Infinity.')
        expect(sentences).toContain('7 % 0 is NaN: a division by 0 has no answer.')
        expect(sentences).toContain('0 / 0 is NaN: 0 divided by 0 has no answer.')
    })
})

describe('a function that no line calls', () => {
    const lastOf = (code: string) => sentencesOf(code).slice(-1)[0]

    it('says that nothing ran when the program only makes functions', () => {
        expect(lastOf('function greet(name) {\n  console.log("Hi " + name)\n}\n')).toBe('Done! But nothing ran: no line calls greet. To run it, add a line like greet(...).')
        expect(lastOf('function a() {}\nfunction b() {}\n')).toBe('Done! But nothing ran: no line calls a or b. To run one, add a line like a().')
    })

    it('says which function did not run when other lines did', () => {
        expect(lastOf('let total = 5\nconst twice = n => n * 2\nconsole.log(total)\n')).toBe('Done! total is 5. Careful: no line calls twice, so its code did not run.')
    })

    it('says nothing when the code names the function in another place', () => {
        expect(lastOf('function used() {}\nused()\n')).toBe('Done! The program has finished.')
        expect(lastOf('function tick() {}\nsetTimeout(tick, 5)\n')).toBe('Done! The program has finished.')
        expect(lastOf('function later() {}\n// later comes in the next lesson\nlet x = 1\n')).toBe('Done! x is 1.')
        expect(lastOf('const tools = { run() {} }\nfunction a() {}\nfunction b() {}\nfunction c() {}\nlet x = 1\n')).toBe('Done! tools is { run: function }, x is 1.')
    })
})
