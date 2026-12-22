import { Reading } from '@/lessons/types'

// The reading of each unit: small programs the learner has not seen. They say what each one is
// for, as a whole, and then watch it run. The wrong answers are what a reader sees who looks
// at one line or one word only.

export const VALUES_READING: Reading = {
    id: 'read-values',
    title: 'Read before you run',
    cards: [
        {
            code: `let price = 3
let count = 4
let paid = 20
let back = paid - price * count
`,
            answer: 'It works out the money you get back after you pay',
            wrong: ['It works out what 4 things cost', 'It works out how many things 20 can buy'],
            why: '`price * count` is what the things cost: 12. The last line takes that away from what was paid, so `back` is the money you get back.',
            goals: [{ variable: 'back', equals: '8' }],
        },
        {
            code: `let today = "rain"
let yesterday = "sun"
yesterday = today
today = "snow"
`,
            answer: 'A new day starts: the old today becomes yesterday',
            wrong: ['It swaps the weather of the two days', 'It makes both days hold "snow"'],
            why: 'Line 3 copies "rain" into `yesterday`. After that, line 4 gives `today` a new value, and the copy stays as it is. A day has passed.',
            goals: [{ variable: 'yesterday', equals: '"rain"' }, { variable: 'today', equals: '"snow"' }],
        },
        {
            code: `let first = 6
let second = 10
let sum = first + second
let result = sum / 2
`,
            answer: 'It finds the number in the middle of the two',
            wrong: ['It finds the larger of the two numbers', 'It adds the two numbers and doubles the sum'],
            why: 'It adds the two numbers and cuts the sum in half. That gives the number in the middle of them: their average.',
            goals: [{ variable: 'result', equals: '8' }],
        },
    ],
    learned: 'Reading code is more than following it line by line. Ask what the lines do **together**. Then run it and see if you were right.',
}

export const CHOICES_READING: Reading = {
    id: 'read-choices',
    title: 'What does it decide?',
    cards: [
        {
            code: `let first = 4
let second = 9
let gap = first - second
if (gap < 0) {
  gap = second - first
}
`,
            answer: 'It finds how far apart the two numbers are',
            wrong: ['It finds the smaller of the two numbers', 'It checks whether the first number is larger'],
            why: '`gap` starts as the first number minus the second. When that is below 0, the program takes it the other way around. So `gap` always ends as the distance between the two: here 5.',
            goals: [{ variable: 'gap', equals: '5' }],
        },
        {
            code: `let age = 15
let ticket = "full"
if (age >= 6 && age < 18) {
  ticket = "child"
}
`,
            answer: 'It gives a child ticket to ages 6 to 17',
            wrong: ['It gives a child ticket to everyone under 18', 'It gives a full ticket to ages 6 to 17'],
            why: 'Both questions must be true: 6 or older, and younger than 18. So only the ages from 6 to 17 get the child ticket. Everyone else keeps the full one.',
            goals: [{ variable: 'ticket', equals: '"child"' }],
        },
        {
            code: `let volume = 14
if (volume > 10) {
  volume = 10
} else if (volume < 0) {
  volume = 0
}
`,
            answer: 'It keeps the number between 0 and 10',
            wrong: ['It sets the number to 10 or to 0', 'It finds the larger of the number and 10'],
            why: 'A number above 10 is pulled down to 10, and a number below 0 is pushed up to 0. A number in between gets a no from both questions and stays as it is.',
            goals: [{ variable: 'volume', equals: '10' }],
        },
    ],
    learned: 'A decision has a job. To find it, ask which values get a yes from the question, and what changes for them.',
}

export const FLOW_READING: Reading = {
    id: 'read-flow',
    title: 'What is the loop for?',
    cards: [
        {
            code: `let first = 7
let second = 12
let result = first
if (second > first) {
  result = second
}
`,
            answer: 'It finds the larger of the two numbers',
            wrong: ['It finds the smaller of the two numbers', 'It checks whether the two numbers are equal'],
            why: '`result` starts as the first number. The second number takes its place only when it is larger. So `result` ends as the larger one.',
            goals: [{ variable: 'result', equals: '12' }],
        },
        {
            code: `let result = 1
for (let i = 1; i <= 4; i++) {
  result = result * 2
}
`,
            answer: 'It doubles a number 4 times',
            wrong: ['It adds up the numbers 1 to 4', 'It multiplies 2 by 4'],
            why: 'The loop makes 4 rounds, and every round doubles `result`: 2, 4, 8, 16. Here `i` only counts the rounds.',
            goals: [{ variable: 'result', equals: '16' }],
        },
        {
            code: `let left = 17
let boxes = 0
while (left >= 5) {
  left = left - 5
  boxes = boxes + 1
}
`,
            answer: 'It counts how many boxes of 5 you can fill from 17',
            wrong: ['It counts down from 17 to 0', 'It adds 5 again and again until it reaches 17'],
            why: 'Every round takes 5 away and counts one more box. The loop stops when fewer than 5 are left. So 17 things fill 3 boxes, and 2 are left over.',
            goals: [{ variable: 'boxes', equals: '3' }, { variable: 'left', equals: '2' }],
        },
    ],
    learned: 'A loop has a job. To find it, look at what changes in every round, and at what stops the loop.',
}

export const FUNCTIONS_READING: Reading = {
    id: 'read-functions',
    title: 'What is the function for?',
    cards: [
        {
            code: `function fix(n) {
  if (n < 0) {
    return 0
  }
  return n
}
let low = fix(-3)
let same = fix(5)
`,
            answer: 'It turns a number below zero into 0',
            wrong: ['It turns every number into 0', 'It removes the minus sign of a number'],
            why: 'A number below zero stops at the first `return` and gives back 0. Any other number gets to the last line and comes back as it is.',
            goals: [{ variable: 'low', equals: '0' }, { variable: 'same', equals: '5' }],
        },
        {
            code: `function grow(n) {
  return n + 1
}
function twice(n) {
  return grow(grow(n))
}
let result = twice(5)
`,
            answer: 'twice adds 2 to a number',
            wrong: ['twice doubles a number', 'twice adds 1 to a number'],
            why: '`twice` calls `grow` two times, and each call adds 1. So it adds 2. Its name sounds like doubling, but the code decides, not the name.',
            goals: [{ variable: 'result', equals: '7' }],
        },
        {
            code: `function check(age) {
  return age >= 13 && age <= 19
}
let young = check(9)
let teen = check(15)
`,
            answer: 'It says whether an age is from 13 to 19',
            wrong: ['It says whether an age is above 19', 'It adds 13 and 19 to an age'],
            why: 'It asks two questions and joins them with `&&`: is the age 13 or more, and is it 19 or less? Both are true only from 13 to 19.',
            goals: [{ variable: 'young', equals: 'false' }, { variable: 'teen', equals: 'true' }],
        },
    ],
    learned: 'To read a function, follow one value in and see what comes back. Then try a second value that takes another way through it.',
}

export const DATA_READING: Reading = {
    id: 'read-data',
    title: 'What happens to the list?',
    cards: [
        {
            code: `let scores = [3, 8, 6, 2]
let count = 0
for (let score of scores) {
  if (score > 5) {
    count = count + 1
  }
}
`,
            answer: 'It counts the scores above 5',
            wrong: ['It adds up the scores above 5', 'It counts all the scores'],
            why: 'The loop visits every score, but `count` grows by 1 only for a score above 5. It counts them. It does not add them up.',
            goals: [{ variable: 'count', equals: '2' }],
        },
        {
            code: `let words = ["hi", "yes", "no"]
let sizes = []
for (let word of words) {
  sizes.push(word.length)
}
`,
            answer: 'It makes a list of how long each word is',
            wrong: ['It counts the words in the list', 'It joins the words into one long text'],
            why: 'For every word, the loop pushes its length into `sizes`. So `sizes` ends with one number for each word.',
            goals: [{ variable: 'sizes', equals: '[2, 3, 2]' }],
        },
        {
            code: `let names = ["Ann", "Bob", "Al"]
let found = false
for (let name of names) {
  if (name.includes("o")) {
    found = true
  }
}
`,
            answer: 'It checks whether any name has an o in it',
            wrong: ['It counts the names that have an o in them', 'It checks whether every name has an o in it'],
            why: '`found` starts as false. One name with an o is enough to turn it to true, and nothing turns it back. So it answers one question: is there at least one?',
            goals: [{ variable: 'found', equals: 'true' }],
        },
    ],
    learned: 'A loop over a list can count, collect or check things. The lines inside the loop tell you which.',
}

export const OBJECTS_READING: Reading = {
    id: 'read-objects',
    title: 'What happens to the object?',
    cards: [
        {
            code: `let pets = [
  { name: "Milo", age: 3 },
  { name: "Rex", age: 7 },
]
let total = 0
for (let pet of pets) {
  total = total + pet.age
}
`,
            answer: 'It adds up the ages of all the pets',
            wrong: ['It finds the age of the oldest pet', 'It counts how many pets there are'],
            why: 'The loop visits every pet and reads one detail of it: the age. Each age is added to `total`. So 3 and 7 make 10.',
            goals: [{ variable: 'total', equals: '10' }],
        },
        {
            code: `let first = { name: "Ada", wins: 4 }
let second = { name: "Bo", wins: 9 }
let best = first
if (second.wins > first.wins) {
  best = second
}
best.wins = best.wins + 1
let winner = best.name
`,
            answer: 'It gives one more win to the player who has more',
            wrong: ['It gives one more win to both players', 'It copies the wins of one player to the other'],
            why: '`best` is a second name for the object with more wins. It is not a copy. So the extra win lands in that object itself: Bo now has 10.',
            goals: [{ variable: 'winner', equals: '"Bo"' }],
        },
        {
            code: `let pet = { name: "Rex" }
let owner = pet.owner
if (owner === undefined) {
  owner = "nobody"
}
`,
            answer: 'It fills in nobody when the pet has no owner',
            wrong: ['It stops with an error when the pet has no owner', 'It gives every pet the owner nobody'],
            why: 'Reading a detail that is not there gives undefined, without an error. The `if` catches that case and puts a text in its place. A pet with an owner would keep it.',
            goals: [{ variable: 'owner', equals: '"nobody"' }],
        },
    ],
    learned: 'To read a program with objects, follow the names: which name points at which object, and which detail is read or changed.',
}

export const MODERN_READING: Reading = {
    id: 'read-modern',
    title: 'Short code, big job',
    cards: [
        {
            code: `const words = ["hi", "yes", "no"]
const size = word => word.length
const sizes = words.map(size)
`,
            answer: 'It makes a list of how long each word is',
            wrong: ['It keeps only the long words', 'It counts the words in the list'],
            why: '`map` calls `size` for every word and collects the answers in a new list. You read a loop that does the same job in unit 4. This is the short way.',
            goals: [{ variable: 'sizes', equals: '[2, 3, 2]' }],
        },
        {
            code: `const ages = [15, 22, 9, 30]
const test = n => n >= 18
const kept = ages.filter(test)
const count = kept.length
`,
            answer: 'It counts the ages of 18 and above',
            wrong: ['It adds up the ages of 18 and above', 'It finds the highest age'],
            why: '`filter` keeps the ages that pass the test: 22 and 30. Then `length` says how many were kept.',
            goals: [{ variable: 'count', equals: '2' }],
        },
        {
            code: `const list = [1, 2]
const other = list
other.push(3)
const size = list.length
`,
            answer: 'Two names lead to one list, and it grows to 3 items',
            wrong: ['It copies the list and changes the copy only', 'It stops with an error: const locks the list'],
            why: 'Line 2 makes no copy: `other` leads to the same list. And `const` locks the box, not the list in it. So the push changes the one list both names lead to.',
            goals: [{ variable: 'size', equals: '3' }],
        },
    ],
    learned: 'Short code is still code to read slowly. Ask of every line: does it make a new thing, or does it change one that is there?',
}

export const DEEPER_READING: Reading = {
    id: 'read-deeper',
    title: 'Functions that make and take functions',
    cards: [
        {
            code: `function make(step) {
  return n => n + step
}
let up = make(5)
let first = up(1)
let second = up(10)
`,
            answer: 'make builds a function that adds 5 to a number',
            wrong: ['make builds a function that multiplies by 5', 'It adds 5 and then 10 to the same box'],
            why: '`make(5)` gives back a small function that remembers `step` is 5. Every call of `up` adds that 5 to the number it gets.',
            goals: [{ variable: 'first', equals: '6' }, { variable: 'second', equals: '15' }],
        },
        {
            code: `function grow(n) {
  if (n === 0) {
    return 1
  }
  return 2 * grow(n - 1)
}
let result = grow(3)
`,
            answer: 'It works out 2 × 2 × 2',
            wrong: ['It works out 2 × 3', 'It counts down to 0 and gives back 1'],
            why: 'Each call waits for the call below it and then doubles its answer. The call at the bottom gives 1, so on the way back it is 2, then 4, then 8.',
            goals: [{ variable: 'result', equals: '8' }],
        },
        {
            code: `function repeat(action, n) {
  return action(action(n))
}
const jump = n => n + 3
let result = repeat(jump, 4)
`,
            answer: 'It runs a function 2 times: on 4, then on the answer',
            wrong: ['It runs a function once and doubles the answer', 'It runs a function 4 times'],
            why: '`repeat` gets a function in its `action` box and calls it two times. The first call gives 7. The second call starts from that 7 and gives 10.',
            goals: [{ variable: 'result', equals: '10' }],
        },
    ],
    learned: 'A function is a value too: it can go into a call and come back out of one. Follow where it goes, as you follow a number.',
}

// The programs still to read after an answer, by their place in the reading, the one on show
// first: a program that was read wrong goes to the end of the line.
export const moveOn = (queue: number[], isRight: boolean) => isRight ? queue.slice(1) : [...queue.slice(1), queue[0]]

export const READINGS: Reading[] = [VALUES_READING, CHOICES_READING, FLOW_READING, FUNCTIONS_READING, DATA_READING, OBJECTS_READING, MODERN_READING, DEEPER_READING]
