import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// The signs and built-ins of a beginner's first week: the step that gives their answer says
// what that answer is, not only "x is y".

const sentencesOf = (code: string) => buildStepViews(runEngine(code), code).map(view => view.sentence)

describe('signs a beginner has not met at school', () => {
    it('says what % leaves', () => {
        expect(sentencesOf('const rest = 10 % 3\n')).toContain('10 % 3 is 1: 3 goes into 10 3 times, and 1 is left over.')
        expect(sentencesOf('const rest = 10 % 2\n')).toContain('10 % 2 is 0: 2 goes into 10 5 times, and nothing is left over.')
        expect(sentencesOf('const rest = 5 % 3\n')).toContain('5 % 3 is 2: 3 goes into 5 once, and 2 is left over.')
        expect(sentencesOf('const rest = 2 % 7\n')).toContain('2 % 7 is 2: 7 does not go into 2, so all of 2 is left over.')
    })

    it('says so with the values of variables', () => {
        expect(sentencesOf('const n = 7\nconst isOdd = n % 2 === 1\n')).toContain('7 % 2 is 1: 2 goes into 7 3 times, and 1 is left over.')
    })

    it('writes ** out', () => {
        expect(sentencesOf('const cube = 2 ** 3\n')).toContain('2 ** 3 is 8: that is 2 * 2 * 2.')
        expect(sentencesOf('const big = 2 ** 10\n')).toContain('2 ** 10 is 1024.')
    })

    it('leaves numbers with a point as they were', () => {
        expect(sentencesOf('const rest = 7.5 % 2\n')).toContain('7.5 % 2 is 1.5.')
    })
})

describe('typeof', () => {
    it('says what its words mean', () => {
        expect(sentencesOf('const kind = typeof "42"\n')).toContain('typeof "42" is "string": "string" is JavaScript\'s word for a text.')
        expect(sentencesOf('const kind = typeof true\n')).toContain('typeof true is "boolean": "boolean" is JavaScript\'s word for true or false.')
        expect(sentencesOf('const kind = typeof 42\n')).toContain('typeof 42 is "number".')
    })

    it('says why null and an array are "object"', () => {
        expect(sentencesOf('const x = null\nconst kind = typeof x\n')).toContain('typeof null is "object": null is no object, but typeof has always said so.')
        expect(sentencesOf('const list = [1]\nconst kind = typeof list\n').some(sentence => sentence.endsWith('is "object": an array is a kind of object. Array.isArray tells them apart.'))).toBe(true)
    })
})

describe('a value that counts as true or false', () => {
    it('says why ! gives its answer', () => {
        expect(sentencesOf('const x = null\nconst no = !x\n')).toContain('!null is true: null counts as false, and ! turns that around.')
        expect(sentencesOf('const name = "Ana"\nconst no = !name\n')).toContain('!"Ana" is false: "Ana" counts as true, and ! turns that around.')
        expect(sentencesOf('const on = true\nconst off = !on\n')).toContain('!true is false.')
    })

    it('says why || , && and ?? pick a side after a value written as it is', () => {
        expect(sentencesOf('const nick = "" || "friend"\n')).toContain('"" || "friend" is "friend": "" counts as false, so || takes the right side.')
        expect(sentencesOf('const nick = "Bo" || "friend"\n')).toContain('"Bo" || "friend" is "Bo": "Bo" counts as true, so || stops there.')
        expect(sentencesOf('const count = 0 && 5\n')).toContain('0 && 5 is 0: 0 counts as false, so && stops there.')
        expect(sentencesOf('const nick = null ?? "none"\n')).toContain('null ?? "none" is "none": null is no value, so ?? takes the right side.')
    })
})

describe('a text has a length and places', () => {
    it('says what length counts', () => {
        expect(sentencesOf('const word = "hello"\nconst size = word.length\n')).toContain('word.length is 5: the text has 5 characters.')
        expect(sentencesOf('const list = [4, 5]\nconst size = list.length\n')).toContain('list.length is 2: the array has 2 items.')
        expect(sentencesOf('const list = [4]\nconst size = list.length\n')).toContain('list.length is 1: the array has 1 item.')
    })

    it('says that word[0] is a place of the text', () => {
        expect(sentencesOf('const word = "hello"\nconst first = word[0]\n')).toContain('word[0] is "h", the character at place 0 of the text.')
    })

    it('still says that a text has no place that far', () => {
        expect(sentencesOf('const word = "hi"\nconst far = word[5]\n').some(sentence => sentence.startsWith('word[5] is undefined'))).toBe(true)
    })
})

describe('the built-ins of the first weeks', () => {
    it('says what Math gives back', () => {
        expect(sentencesOf('const whole = Math.floor(3.7)\n')).toContain('Math.floor(3.7) is 3: rounded down to a whole number.')
        expect(sentencesOf('const whole = Math.round(7.5)\n')).toContain('Math.round(7.5) is 8: rounded to the nearest whole number.')
        expect(sentencesOf('const top = Math.max(3, 9)\n')).toContain('Math.max(3, 9) is 9: the biggest of the numbers.')
        expect(sentencesOf('const luck = Math.random()\n').some(sentence => sentence.endsWith(': a number picked by chance, from 0 up to 1.'))).toBe(true)
    })

    it('says nothing more when the call changed nothing', () => {
        expect(sentencesOf('const whole = Math.floor(3)\n')).toContain('Math.floor(3) is 3.')
        expect(sentencesOf('const name = "ana"\nconst low = name.toLowerCase()\n')).toContain('"ana".toLowerCase() is "ana".')
    })

    it('says what turns a text into a number, and back', () => {
        expect(sentencesOf('const n = Number("42")\n')).toContain('Number("42") is 42: the text turned into a number.')
        expect(sentencesOf('const n = parseInt("42px")\n')).toContain('parseInt("42px") is 42: the whole number the text starts with.')
        expect(sentencesOf('const text = String(42)\n')).toContain('String(42) is "42": 42 turned into a text.')
        expect(sentencesOf('const price = 5\nconst text = price.toFixed(2)\n')).toContain('5.toFixed(2) is "5.00": a text, with 2 digits after the point.')
    })

    it('keeps the hint for a text that is no number', () => {
        expect(sentencesOf('const n = Number("abc")\n')).toContain('Number("abc") is NaN: "abc" is not a number.')
    })

    it('says what the methods of a text make', () => {
        expect(sentencesOf('const name = "Ana"\nconst loud = name.toUpperCase()\n')).toContain('"Ana".toUpperCase() is "ANA": a new text in capital letters.')
        expect(sentencesOf('const typed = " hi "\nconst clean = typed.trim()\n')).toContain('" hi ".trim() is "hi": a new text without the spaces at its ends.')
    })
})

describe('a text cut into an array, and an array joined into a text', () => {
    it('says where split cuts', () => {
        expect(sentencesOf('const word = "level"\nconst letters = word.split("")\n')).toContain('"level".split("") is ["l", "e", "v", "e", "l"]: a new array with each character of the text.')
        expect(sentencesOf('const line = "hello big world"\nconst words = line.split(" ")\n')).toContain('"hello big world".split(" ") is ["hello", "big", "world"]: a new array of the pieces between the spaces.')
        expect(sentencesOf('const row = "a,b"\nconst cells = row.split(",")\n')).toContain('"a,b".split(",") is ["a", "b"]: a new array of the pieces between each ",".')
    })

    it('says what join puts between the items', () => {
        expect(sentencesOf('const names = ["Ana", "Ben"]\nconst line = names.join(", ")\n')).toContain('names.join(", ") is "Ana, Ben": the items joined into one text, with ", " between them.')
        expect(sentencesOf('const words = ["hi", "you"]\nconst line = words.join(" ")\n')).toContain('words.join(" ") is "hi you": the items joined into one text, with a space between them.')
        expect(sentencesOf('const letters = ["a", "b"]\nconst word = letters.join("")\n')).toContain('letters.join("") is "ab": the items joined into one text.')
        expect(sentencesOf('const nums = [1, 2]\nconst text = nums.join()\n')).toContain('nums.join() is "1,2": the items joined into one text, with a comma between them.')
    })

    it('says why the text between shows nowhere for one item', () => {
        expect(sentencesOf('const names = ["Ana"]\nconst line = names.join(", ")\n')).toContain('names.join(", ") is "Ana": only one item, so no ", " is put in.')
    })

    it('says that an empty array gives an empty text', () => {
        expect(sentencesOf('const names = []\nconst line = names.join(", ")\n')).toContain('names.join(", ") is "": the array is empty, so the text is empty too.')
    })

    it('says nothing more for one item joined with nothing', () => {
        expect(sentencesOf('const names = ["Ana"]\nconst line = names.join("")\n')).toContain('names.join("") is "Ana".')
    })
})

describe('a chain of methods', () => {
    const REVERSE = 'const word = "abc"\nconst back = word.split("").reverse().join("")\n'

    it('reads from left to right, with no step that names the last call first', () => {
        const sentences = sentencesOf(REVERSE)
        expect(sentences.some(sentence => sentence.startsWith('Get ready to call'))).toBe(false)
        expect(sentences.slice(sentences.indexOf('word is "abc".'))).toEqual([
            'word is "abc".',
            '"abc".split("") is ["a", "b", "c"]: a new array with each character of the text.',
            '["a", "b", "c"].reverse() turns the order of the array around: ["c", "b", "a"].',
            '["c", "b", "a"].join("") is "cba": the items joined into one text.',
            'back now holds "cba".',
            'Done! word is "abc", back is "cba".',
        ])
    })

    it('writes out the short array a call gave, not the word array', () => {
        expect(sentencesOf('const nums = [1, 2]\nconst text = nums.map(n => n * 2).join("-")\n')).toContain('[2, 4].join("-") is "2-4": the items joined into one text, with "-" between them.')
    })

    it('keeps the word for a long array, and for one that holds objects', () => {
        const long = sentencesOf('const text = "one two three four five six seven"\nconst line = text.split(" ").join("+")\n')
        expect(long).toContain('text.split(" ").join("+") is "one+two+three+four+five+six+seven": the items joined into one text, with "+" between them.')
        const users = sentencesOf('const users = [{ id: 1 }]\nconst n = users.filter(user => user.id).indexOf(4)\n')
        expect(users).toContain('array.indexOf(4) is -1: -1 means that 4 is not in the array.')
    })

    it('joins the lines of a chain without a space in front of the dot', () => {
        const sentences = sentencesOf('const text = " a b "\nconst parts = text\n  .trim()\n  .split(" ")\nconsole.log(text\n  .trim()\n  .toUpperCase())\n')
        expect(sentences).toContain('Next: put the value of text.trim().split(" ") in parts.')
        expect(sentences).toContain('"a b".split(" ") is ["a", "b"]: a new array of the pieces between the spaces.')
        expect(sentences).toContain('Next: print a line on the screen. What it shows is worked out first.')
    })
})

describe('the spaces of a text in quotes', () => {
    it('stay as they are written', () => {
        const sentences = sentencesOf('const clean = "  hi  you  ".trim()\nconst wide = "a  b"\n')
        expect(sentences).toContain('"  hi  you  ".trim() is "hi  you": a new text without the spaces at its ends.')
        expect(sentences).toContain('Next: put "a  b" in wide.')
    })

    it('still puts code that runs over lines on one line', () => {
        expect(sentencesOf('const most = Math.max(1,\n    2)\n')).toContain('Next: put the value of Math.max(1, 2) in most.')
        expect(sentencesOf('const list = [\n  1,\n  2,\n]\n')).toContain('Next: put the array [ 1, 2, ] in list.')
    })
})

describe('decimals that come out a tiny bit off', () => {
    it('says so for a sum someone works out in their head', () => {
        expect(sentencesOf('const sum = 0.1 + 0.2\n')).toContain('0.1 + 0.2 is 0.30000000000000004, not 0.3: computers keep decimals a tiny bit off.')
    })

    it('does not say so for a long number, like one from Math.random', () => {
        const sentences = sentencesOf('const luck = 0.0357368487069365\nconst roll = luck * 6\n')
        expect(sentences.some(sentence => sentence.includes('a tiny bit off'))).toBe(false)
    })
})
