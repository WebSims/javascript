import { CHOICES_BUG, DATA_BUG, DEEPER_BUG, FLOW_BUG, FUNCTIONS_BUG, MODERN_BUG, OBJECTS_BUG, VALUES_BUG } from '@/lessons/bugs'
import { CHOICES_PROJECT, DATA_PROJECT, DEEPER_PROJECT, FLOW_PROJECT, FUNCTIONS_PROJECT, MODERN_PROJECT, OBJECTS_PROJECT, VALUES_PROJECT } from '@/lessons/projects'
import { CHOICES_READING, DATA_READING, DEEPER_READING, FLOW_READING, FUNCTIONS_READING, MODERN_READING, OBJECTS_READING, VALUES_READING } from '@/lessons/reads'
import { CHOICES_PUZZLE, DATA_PUZZLE, DEEPER_PUZZLE, FLOW_PUZZLE, FUNCTIONS_PUZZLE, MODERN_PUZZLE, OBJECTS_PUZZLE, VALUES_PUZZLE } from '@/lessons/puzzles'
import { Lesson, Unit } from '@/lessons/types'

// The beginner path, in order. Every lesson is a short program that the run view plays, cut
// into parts. Each part starts at a step of the run, found by the code it is on, so the texts
// stay with their lines when the engine's steps change. The tests run every lesson.

const VARIABLES: Lesson = {
    id: 'variables',
    title: 'Boxes with names',
    summary: 'Keep a value in memory and change it later.',
    words: ['let', '='],
    code: `let age = 12
let name = "Sam"
age = 13
`,
    beats: [
        {
            at: 'start',
            say: 'A program is a list of instructions. The computer runs them **one at a time**, from top to bottom. The card in the middle holds this program. Let\'s watch it run.',
        },
        {
            at: { on: 'let age = 12' },
            say: 'The computer made two empty boxes in its memory: `age` and `name`. A box with a name is a **variable**. This line puts 12 in `age`. Watch the value fly into its box.',
            question: {
                kind: 'line',
                ask: 'Which line will the computer run after this one?',
                why: 'The computer reads code like you read a page: line after line, from the top down.',
            },
        },
        {
            at: { on: 'let name = "Sam"' },
            say: 'A number is one kind of value. Text is another kind, and it is written inside quotes. Every kind has its own shape and color: the key at the top shows them.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be after this line.',
                boxes: ['age', 'name'],
                extras: ['"age"', '2'],
                at: { on: 'age = 13' },
                why: '`age` keeps its 12: this line does not touch it. The text "Sam" goes in `name`, quotes and all.',
            },
        },
        {
            at: { on: 'age = 13' },
            say: 'This line has no `let`, because the box `age` is already there.',
            question: {
                kind: 'choice',
                ask: 'What will `age` hold after this line?',
                choices: ['12', '13', '25'],
                answer: '13',
                why: 'A box holds **one value** at a time. The new value takes the place of the old one, so the 12 is gone.',
                proof: { variable: 'age', value: '13' },
            },
        },
        {
            at: 'end',
            say: 'That was a whole program. The computer made two boxes, filled them, and changed one.',
        },
    ],
    learned: [
        'A **variable** is a box in memory with a name.',
        '`let` makes a new variable.',
        '`=` puts a value in the box. It takes the place of the old value.',
    ],
    challenge: {
        task: 'Sam has another birthday. Change the code so that `age` ends as 14.',
        hint: 'The box is already there, so no `let` is needed. Build: `age = 14`',
        goal: { variable: 'age', equals: '14' },
        template: `let age = 12
let name = "Sam"
age = 13
___
`,
        tiles: ['13', 'age', 'let', '=', 'name', '14'],
        answer: ['age', '=', '14'],
    },
}

const MATH: Lesson = {
    id: 'math',
    title: 'The computer does the math',
    summary: 'Work out a line piece by piece, like a math problem.',
    words: ['+', '-', '*', '/'],
    code: `let price = 4
let count = 3
let total = price * count + 2
`,
    beats: [
        {
            at: 'start',
            say: 'Computers are great at math. In code, `*` means times and `/` means divided by. `+` and `-` are plus and minus.',
        },
        {
            at: { on: 'let total = price * count + 2' },
            say: 'The computer works out the right side of `=` first, piece by piece. `price` holds 4 and `count` holds 3.',
            question: {
                kind: 'choice',
                ask: 'Which piece will the computer work out first?',
                choices: ['count + 2', 'price * count', 'total = price'],
                answer: 'price * count',
                why: 'Times comes before plus, like in school. Watch each name turn into its value: `price * count` becomes 4 * 3.',
            },
        },
        {
            at: { on: 'price * count', step: 'evaluated' },
            say: 'See how the line rewrites itself? `price * count` turned into `12`. The computer solves a line the way you solve a math problem: **one small piece at a time**.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be at the end.',
                boxes: ['price', 'count', 'total'],
                extras: ['12', '0', '9'],
                why: '12 + 2 is 14, and that goes in `total`. The other two boxes keep their values: reading a box does not empty it.',
            },
        },
        {
            at: 'end',
            say: '`total` holds 14. One line, four small steps of math, and the computer never loses track.',
        },
    ],
    learned: [
        '`+` `-` `*` `/` do math.',
        'A name in a line turns into the value in its box.',
        'The right side of `=` is worked out first. Then the answer goes in the box.',
    ],
    challenge: {
        task: 'You pay with 20. Add a variable `change` that holds `20 - total`.',
        hint: 'Start with `let change =`. Then take `total` away from 20.',
        goal: { variable: 'change', equals: '6' },
        template: `let price = 4
let count = 3
let total = price * count + 2
___
`,
        tiles: ['total', '=', 'let', '20', 'price', '-', 'change', '+'],
        answer: ['let', 'change', '=', '20', '-', 'total'],
    },
}

const TEXT: Lesson = {
    id: 'text',
    title: 'Working with text',
    summary: 'Join pieces of text and count their letters.',
    words: ['" "', '+', 'length'],
    code: `let first = "Ada"
let hello = "Hi, " + first
let shout = hello + "!"
let size = first.length
`,
    beats: [
        {
            at: 'start',
            say: 'Programs work with text as much as with numbers: names, messages, whole pages. Text goes **inside quotes**. Programmers call a piece of text a **string**.',
        },
        {
            at: { on: 'let hello = "Hi, " + first' },
            say: 'With numbers, `+` adds. With text, `+` **joins**: it glues two pieces of text into one. Here one piece is in quotes and the other is the name of a box.',
            question: {
                kind: 'choice',
                ask: 'What will `hello` hold after this line?',
                choices: ['"Hi, first"', '"Hi, Ada"', '"Hi,Ada"'],
                answer: '"Hi, Ada"',
                why: 'A name without quotes turns into the value in its box, so `first` becomes "Ada". The space is inside the quotes of "Hi, ", so it stays.',
                proof: { variable: 'hello', value: '"Hi, Ada"' },
            },
        },
        {
            at: { on: 'let shout = hello + "!"' },
            say: 'Quotes make all the difference. `hello` is the name of a box. "hello" in quotes would be just the word hello.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be after this line.',
                boxes: ['hello', 'shout'],
                extras: ['"hello!"', '"Hi, Ada !"'],
                at: { on: 'let size = first.length' },
                why: 'The computer looks up `hello` and glues "!" to the end of a copy. It adds no space of its own. `hello` itself stays as it was.',
            },
        },
        {
            at: { on: 'let size = first.length' },
            say: 'Every text knows how long it is. A dot and `length` asks for the number of letters.',
            question: {
                kind: 'choice',
                ask: 'What will `size` hold?',
                choices: ['3', '5', '"Ada"'],
                answer: '3',
                why: '`first` holds "Ada", and that is 3 letters. The quotes are not counted: they only show where the text starts and ends.',
                proof: { variable: 'size', value: '3' },
            },
        },
        {
            at: 'end',
            say: 'Four boxes, and two kinds of values in them: three texts and one number. Look at their shapes in memory.',
        },
    ],
    learned: [
        'Text goes inside quotes. It is called a **string**.',
        '`+` joins two pieces of text into one.',
        'A name in quotes is just a word. Without quotes it is a box.',
        '`text.length` is how many letters a text has.',
    ],
    challenge: {
        task: 'Say goodbye. Add a variable `bye` that ends as "Bye, Ada".',
        hint: 'Start with `let bye =`. Then join the text "Bye, " and the box `first`.',
        goal: { variable: 'bye', equals: '"Bye, Ada"' },
        template: `let first = "Ada"
let hello = "Hi, " + first
let shout = hello + "!"
let size = first.length
___
`,
        tiles: ['first', '+', '"Bye, "', 'let', '"first"', 'bye', '='],
        answer: ['let', 'bye', '=', '"Bye, "', '+', 'first'],
    },
}

const COPIES: Lesson = {
    id: 'copies',
    title: 'A copy, not a link',
    summary: 'See what = really does when it reads from another box.',
    words: ['a = b'],
    code: `let mine = "tea"
let yours = "milk"

let spare = mine
mine = yours
yours = spare
`,
    beats: [
        {
            at: 'start',
            say: 'What happens when one box is filled from another box? This program **swaps** two drinks. Many people guess wrong here, so watch closely what `=` does.',
        },
        {
            at: { on: 'let spare = mine' },
            say: 'The right side of `=` is a name this time. The computer looks up `mine` and finds "tea".',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be after this line.',
                boxes: ['mine', 'spare'],
                extras: ['"milk"', '"mine"'],
                at: { on: 'mine = yours' },
                why: 'The computer **copies** the value. `mine` keeps its "tea": reading a box never empties it.',
            },
        },
        {
            at: { on: 'mine = yours' },
            say: 'Now `mine` gets what `yours` holds. Think about `spare` too: it was filled from `mine` one line ago.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be after this line.',
                boxes: ['mine', 'yours', 'spare'],
                extras: ['"spare"', '"yours"'],
                at: { on: 'yours = spare' },
                why: '`spare` got a copy of "tea", not a link to `mine`. After a copy the two boxes are **separate**: a change to one does not touch the other.',
            },
        },
        {
            at: { on: 'yours = spare' },
            say: 'Both `mine` and `yours` hold "milk" now. The "tea" would be lost, but `spare` kept a copy.',
            question: {
                kind: 'choice',
                ask: 'What will `yours` hold at the end?',
                choices: ['"milk"', '"tea"', '"spare"'],
                answer: '"tea"',
                why: 'The computer looks up `spare`, finds "tea", and puts a copy in `yours`. The old "milk" is gone.',
                proof: { variable: 'yours', value: '"tea"' },
            },
        },
        {
            at: 'end',
            say: 'The drinks are swapped. `=` always copies a value from the right side into the box on the left. It never ties two boxes together.',
        },
    ],
    learned: [
        '`=` puts a **copy** of the value on its right into the box on its left.',
        'Reading a box does not empty it.',
        'After a copy the boxes are separate. A change to one does not change the other.',
    ],
    challenge: {
        task: 'After the swap, give `spare` a copy of what `mine` holds now. `spare` should end as "milk".',
        hint: 'The box that gets the value stands on the left of `=`. Build: `spare = mine`',
        goal: { variable: 'spare', equals: '"milk"' },
        template: `let mine = "tea"
let yours = "milk"

let spare = mine
mine = yours
yours = spare
___
`,
        tiles: ['mine', 'yours', '=', 'let', 'spare', '"spare"'],
        answer: ['spare', '=', 'mine'],
    },
}

const ERRORS: Lesson = {
    id: 'errors',
    title: 'When the program stops',
    summary: 'Read an error message, and fix the mistake.',
    words: ['ReferenceError'],
    stops: true,
    code: `let price = 8
let count = 3
let total = price * counts
let wallet = 50 - total
`,
    beats: [
        {
            at: 'start',
            say: 'Everyone who writes code makes mistakes, many times a day. When the computer can\'t go on, it stops and says why. Reading that message is a skill of its own. This program has a mistake in it.',
        },
        {
            at: { on: 'let total = price * counts' },
            say: 'Read this line slowly, letter by letter. That is how the computer reads it.',
            question: {
                kind: 'choice',
                ask: 'What will happen on this line?',
                choices: ['total will hold 24', 'total will hold 0', 'The program stops with an error'],
                inWords: true,
                answer: 'The program stops with an error',
                why: 'There is no box with the name `counts`. The computer never guesses what you meant: a name has to match letter for letter.',
            },
        },
        {
            at: { on: 'counts', step: 'executed' },
            say: 'The program stopped. Read the message at the bottom of the screen. It starts with the kind of mistake: a `ReferenceError` means that the code uses a name the computer does not know. Then it says which name.',
            question: {
                kind: 'choice',
                ask: 'One more line comes after this one. What will `wallet` hold at the end?',
                choices: ['26', '50', 'Nothing: that line never runs'],
                inWords: true,
                answer: 'Nothing: that line never runs',
                why: 'An error stops the whole program right there. No later line runs, so the box `wallet` stays empty.',
            },
        },
        {
            at: 'end',
            say: 'When a program stops, do three things. Read the kind of error. Find the name in the message. Look at the line where it stopped. Most errors are small typing mistakes like this one.',
        },
    ],
    learned: [
        'When the computer can\'t go on, the program stops with an error, and no later line runs.',
        'The message says what kind of mistake it is, and often which name.',
        'A name has to match letter for letter. Big and small letters count too.',
    ],
    challenge: {
        task: 'Fix the mistake, so that the program runs to its end and `total` ends as 24.',
        hint: 'Look at the line that makes the box, one line up. How is its name written there?',
        goal: { variable: 'total', equals: '24' },
        template: `let price = 8
let count = 3
let total = price * ___
let wallet = 50 - total
`,
        tiles: ['Count', 'counts', 'count', 'price'],
        answer: ['count'],
    },
}

const DECISIONS: Lesson = {
    id: 'decisions',
    title: 'Making decisions',
    summary: 'Run one block of code or another with if and else.',
    words: ['if', 'else', '>'],
    code: `let temperature = 30
let drink = "tea"

if (temperature > 25) {
  drink = "ice water"
} else {
  drink = "hot cocoa"
}
`,
    beats: [
        {
            at: 'start',
            say: 'Programs can make decisions. An `if` asks a **yes-or-no question**. Then it runs one block of code or the other, never both.',
        },
        {
            at: { on: 'if (temperature > 25) {' },
            say: 'The computer asks: is `temperature > 25`? Right now `temperature` holds 30.',
            question: {
                kind: 'line',
                ask: 'Which line will the computer run next?',
                why: '30 is greater than 25, so the answer is yes. The first block runs and the `else` block is skipped.',
            },
        },
        {
            at: { on: 'temperature > 25', step: 'evaluated' },
            say: '`30 > 25` turned into `true`. A yes-or-no value is called a **boolean**: it is `true` or `false`. The `if` looks only at that one value.',
        },
        {
            at: { on: 'drink = "ice water"' },
            say: 'The computer is inside the first `{ }` block now. The `else` block will not run this time.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be at the end.',
                boxes: ['temperature', 'drink'],
                extras: ['"tea"', '"hot cocoa"', '25'],
                why: 'Only the first block ran, so `drink` got "ice water". The `if` only read `temperature`: it still holds 30.',
            },
        },
        {
            at: 'end',
            say: '`drink` holds "ice water". The line with "hot cocoa" never ran.',
        },
    ],
    learned: [
        '`if (question) { }` runs its block only when the answer is `true`.',
        '`else { }` runs when the answer is `false`.',
        '`>` and `<` compare two values. They give `true` or `false`.',
    ],
    challenge: {
        task: 'Make it a cold day. Pick a temperature so that `drink` ends as "hot cocoa".',
        hint: 'The `if` asks: is `temperature > 25`? Pick a number that makes the answer no.',
        goal: { variable: 'drink', equals: '"hot cocoa"' },
        template: `let temperature = ___
let drink = "tea"

if (temperature > 25) {
  drink = "ice water"
} else {
  drink = "hot cocoa"
}
`,
        tiles: ['40', '10', '26', '25'],
        answer: ['10'],
    },
}

const LOGIC: Lesson = {
    id: 'logic',
    title: 'True or false',
    summary: 'Compare values, and join two questions with and, or.',
    words: ['===', '&&', '||'],
    code: `let age = 10
let hasTicket = true

let isTen = age === 10
let canRide = hasTicket && age >= 8
let isFree = age < 5 || age > 64
`,
    beats: [
        {
            at: 'start',
            say: 'An `if` asks a yes-or-no question. The answer is a value like any other: `true` or `false`. It is called a **boolean**. This program keeps three of them in boxes.',
        },
        {
            at: { on: 'let isTen = age === 10' },
            say: 'You know `=`: it fills a box. Three of them in a row, `===`, ask a question: **are these two the same?**',
            question: {
                kind: 'choice',
                ask: 'What will `isTen` hold?',
                choices: ['10', 'true', 'false'],
                answer: 'true',
                why: '`age` holds 10, and 10 is the same as 10. The answer to a question is always `true` or `false`, never the number itself.',
                proof: { variable: 'isTen', value: 'true' },
            },
        },
        {
            at: { on: 'let canRide = hasTicket && age >= 8' },
            say: '`&&` joins two questions into one. Its answer is `true` only when **both** sides are `true`. Read it as "and": you have a ticket and you are 8 or older.',
            question: {
                kind: 'choice',
                ask: 'What will `canRide` hold?',
                choices: ['8', 'false', 'true'],
                answer: 'true',
                why: '`hasTicket` holds `true`. And 10 is greater than or equal to 8, so the right side is `true` too. Both sides are true.',
                proof: { variable: 'canRide', value: 'true' },
            },
        },
        {
            at: { on: 'let isFree = age < 5 || age > 64' },
            say: '`||` is read as "or". Its answer is `true` when **at least one** side is `true`. The ride is free for small children or for people over 64.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be at the end.',
                boxes: ['canRide', 'isFree'],
                extras: ['10', '64'],
                why: '10 is not less than 5, and 10 is not greater than 64. Both sides are `false`, so the answer is `false`. `canRide` keeps its `true`.',
            },
        },
        {
            at: 'end',
            say: 'Three questions, three booleans. An `if` can use any of them to decide what to run.',
        },
    ],
    learned: [
        '`===` asks: are these two values the same?',
        '`&&` is "and": `true` only when both sides are `true`.',
        '`||` is "or": `true` when at least one side is `true`.',
        'A boolean can be kept in a box, like any other value.',
    ],
    challenge: {
        task: 'Make the ride free. Pick an age so that `isFree` ends as `true`.',
        hint: 'Free means younger than 5 or older than 64. Careful: 5 is not less than 5.',
        goal: { variable: 'isFree', equals: 'true' },
        template: `let age = ___
let hasTicket = true

let isTen = age === 10
let canRide = hasTicket && age >= 8
let isFree = age < 5 || age > 64
`,
        tiles: ['5', '30', '70', '64'],
        answer: ['70'],
    },
}

const CHAINS: Lesson = {
    id: 'chains',
    title: 'More than two ways',
    summary: 'Pick one of many ways with else if.',
    words: ['else if'],
    code: `let score = 72
let medal = "none"
if (score >= 90) {
  medal = "gold"
} else if (score >= 50) {
  medal = "silver"
} else if (score >= 10) {
  medal = "bronze"
} else {
  medal = "paper"
}
let prize = medal + " medal"
`,
    beats: [
        {
            at: 'start',
            say: 'An `if` with an `else` picks one of two ways. Often there are more: gold, silver, bronze. `else if` adds one more way, with a question of its own.',
        },
        {
            at: { on: 'if (score >= 90) {' },
            say: 'This is a **chain** of questions. The computer asks them from the top down. The first one: is `score >= 90`? Right now `score` holds 72.',
            question: {
                kind: 'line',
                ask: 'Which line will the computer run next?',
                why: '72 is not 90 or more, so the gold block is skipped. The computer goes on to the next question of the chain.',
            },
        },
        {
            at: { on: 'if (score >= 50) {' },
            say: 'The first answer was no, so the second question is asked: is `score >= 50`? Think ahead. 72 is 50 or more. It is also 10 or more.',
            question: {
                kind: 'choice',
                ask: 'Which blocks of the chain will run?',
                choices: ['Silver, then bronze too', 'Only silver', 'Only bronze: it comes last'],
                inWords: true,
                answer: 'Only silver',
                why: 'A chain runs **one** block: the first one whose question says yes. Then the computer leaves the chain. The questions further down are never asked.',
                proof: { variable: 'medal', value: '"silver"' },
            },
        },
        {
            at: { on: 'medal = "silver"' },
            say: 'The answer was yes, so the silver block runs. More lines of the chain come after it.',
            question: {
                kind: 'line',
                ask: 'Which line will the computer run after this one?',
                why: 'The chain has found its block. The computer jumps over all the rest of it, to the first line after the chain.',
            },
        },
        {
            at: { on: 'let prize = medal + " medal"' },
            say: 'The chain is over. Nobody asked the question about 10, and the last `else` did not run. That `else` is for when every answer is no.',
        },
        {
            at: 'end',
            say: '`medal` holds "silver". In a chain the **order** matters. Ask the hardest question first: with `score >= 10` at the top, every good score would get bronze.',
        },
    ],
    learned: [
        '`else if` adds one more way to an `if`, with a question of its own.',
        'The questions are asked from the top down. The first yes wins, and the rest is skipped.',
        'The last `else` runs when every answer was no.',
    ],
    challenge: {
        task: 'Make `medal` end as "bronze". Pick a score.',
        hint: 'Bronze is the third way. The first two answers must be no, and the third one yes.',
        goal: { variable: 'medal', equals: '"bronze"' },
        template: `let score = ___
let medal = "none"
if (score >= 90) {
  medal = "gold"
} else if (score >= 50) {
  medal = "silver"
} else if (score >= 10) {
  medal = "bronze"
} else {
  medal = "paper"
}
`,
        tiles: ['50', '30', '5', '90'],
        answer: ['30'],
    },
}

const LOOPS: Lesson = {
    id: 'loops',
    title: 'Do it again',
    summary: 'Repeat the same lines with a for loop.',
    words: ['for', 'i++', 'console.log'],
    code: `let sum = 0

for (let i = 1; i <= 3; i++) {
  sum = sum + i
}

console.log(sum)
`,
    beats: [
        {
            at: 'start',
            say: 'A **loop** repeats code. This `for` loop counts with `i` from 1 to 3. It runs its block once for each number and adds them all up.',
        },
        {
            at: { on: 'for (let i = 1; i <= 3; i++) {' },
            say: 'A `for` has three parts. `let i = 1` starts the counter. `i <= 3` is the question asked **before every round**. `i++` adds 1 to `i` after every round.',
        },
        {
            at: { on: 'sum = sum + i' },
            say: 'Round 1. `i` holds 1. Watch `sum + i` get worked out, then stored back in `sum`.',
        },
        {
            at: { on: 'sum = sum + i', visit: 2 },
            say: 'Round 2. The same line runs again, but the boxes changed: `sum` holds 1 and `i` holds 2.',
            question: {
                kind: 'choice',
                ask: 'What will `sum` hold after this line?',
                choices: ['2', '3', '4'],
                answer: '3',
                why: '`sum + i` is 1 + 2. The answer, 3, goes back in `sum`.',
                proof: { variable: 'sum', value: '3', at: { on: 'sum = sum + i', visit: 3 } },
            },
        },
        {
            at: { on: 'sum = sum + i', visit: 3 },
            say: 'Round 3, the last one. `sum` holds 3 and `i` holds 3.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be when this round is over.',
                boxes: ['sum', 'i'],
                extras: ['3', '5', '9'],
                at: { on: 'i <= 3', step: 'evaluating', visit: 4 },
                why: '`sum + i` is 3 + 3, so `sum` gets 6. Then `i++` adds 1 to `i`: that makes 4.',
            },
        },
        {
            at: { on: 'i <= 3', step: 'evaluating', visit: 4 },
            say: 'Three rounds are done, and `i` holds 4 now. The loop asks its question again: `i <= 3`?',
            question: {
                kind: 'line',
                ask: 'Which line will the computer run next?',
                why: '4 is not less than or equal to 3, so the answer is `false`. The loop ends and the computer goes on below it. Without that question, a loop would never stop.',
            },
        },
        {
            at: { on: 'console.log(sum)' },
            say: '`console.log` **prints** a value on the screen. That is how a program shows you its answer. Look for the Printed box.',
        },
        {
            at: 'end',
            say: '1 + 2 + 3 is 6. The block ran 3 times, and you wrote it only once.',
        },
    ],
    learned: [
        'A loop runs the same block many times.',
        '`for (start; question; step)` asks its question before every round.',
        'When the answer is `false`, the loop ends.',
        '`console.log(value)` prints a value.',
    ],
    challenge: {
        task: 'Add the numbers from 1 to 5. Pick where the loop stops, so that `sum` ends as 15.',
        hint: 'The loop goes on while `i` is less than or equal to this number. 1 + 2 + 3 + 4 + 5 is 15.',
        goal: { variable: 'sum', equals: '15' },
        template: `let sum = 0

for (let i = 1; i <= ___; i++) {
  sum = sum + i
}

console.log(sum)
`,
        tiles: ['4', '15', '5', '3'],
        answer: ['5'],
    },
}

const REMAINDER: Lesson = {
    id: 'remainder',
    title: 'What is left over',
    summary: 'Find the remainder with %, and tell even from odd.',
    words: ['%', 'even', 'odd'],
    code: `let rest = 17 % 5
let evens = 0
for (let n = 1; n <= 4; n++) {
  if (n % 2 === 0) {
    evens = evens + 1
  }
}
`,
    beats: [
        {
            at: 'start',
            say: 'You know the signs for adding, taking away, times and dividing. There is one more sign for numbers: `%`. It gives what is **left over** after a division.',
        },
        {
            at: { on: 'let rest = 17 % 5' },
            say: 'Think of 17 sweets, shared among 5 children. Every child gets 3 sweets, and some sweets are left over.',
            question: {
                kind: 'choice',
                ask: 'What is `17 % 5`?',
                choices: ['3', '2', '3.4'],
                answer: '2',
                why: '5 goes into 17 three times, and that makes 15. Then 2 are left over. The sign gives those 2: the **remainder**. It has nothing to do with percent.',
                proof: { variable: 'rest', value: '2' },
            },
        },
        {
            at: { on: 'for (let n = 1; n <= 4; n++) {' },
            say: 'The remainder is most useful as a test. A number is **even** when nothing is left over after dividing it by 2. This loop counts the even numbers from 1 to 4.',
        },
        {
            at: { on: 'if (n % 2 === 0) {' },
            say: 'Round 1: `n` is 1. The `if` asks whether dividing `n` by 2 leaves 0.',
            question: {
                kind: 'choice',
                ask: 'In which rounds will `evens` grow?',
                choices: ['In rounds 1 and 3', 'In rounds 2 and 4', 'In every round'],
                inWords: true,
                answer: 'In rounds 2 and 4',
                why: '2 and 4 are even: dividing them by 2 leaves 0. For 1 and 3, 1 is left over, so the `if` skips its block.',
                proof: { variable: 'evens', value: '2' },
            },
        },
        {
            at: { on: 'evens = evens + 1' },
            say: 'Round 2: dividing 2 by 2 leaves 0, so the test is true and the block runs.',
            question: {
                kind: 'choice',
                ask: 'The loop stops after 4. What would `7 % 2` be?',
                choices: ['0', '1', '3'],
                answer: '1',
                why: '2 goes into 7 three times, and that makes 6. Then 1 is left over, so 7 is **odd**. Every odd number leaves 1.',
            },
        },
        {
            at: 'end',
            say: 'Dividing by 2 and looking at what is left over tells even from odd. Do the same with 3, and you can do something in every third round.',
        },
    ],
    learned: [
        '`17 % 5` is what is left over when 17 is divided by 5: it is 2.',
        'It is called the **remainder**. It is not percent.',
        '`n % 2 === 0` is true for even numbers.',
        'In a loop, `%` picks every second or every third round.',
    ],
    challenge: {
        task: 'Count every **third** round. Make `count` end as 2.',
        hint: 'In rounds 3 and 6, dividing `n` by 3 leaves nothing over.',
        goal: { variable: 'count', equals: '2' },
        template: `let count = 0
for (let n = 1; n <= 6; n++) {
  if (___) {
    count = count + 1
  }
}
`,
        tiles: ['n % 2', '0', 'n % 3', '3', '===', 'n / 3'],
        answer: ['n % 3', '===', '0'],
    },
}

const WHILE: Lesson = {
    id: 'while',
    title: 'Loop until it is done',
    summary: 'Repeat a block while a question stays true.',
    words: ['while'],
    code: `let water = 10
let sips = 0

while (water > 0) {
  water = water - 4
  sips = sips + 1
}
`,
    beats: [
        {
            at: 'start',
            say: 'A `for` loop counts its rounds. A `while` loop does not count. It goes on **while its question is true**. This one empties a glass of water: every sip takes 4 away.',
        },
        {
            at: { on: 'while (water > 0) {' },
            say: 'Before every round the computer asks the question in the brackets: is `water > 0`? Right now `water` holds 10.',
            question: {
                kind: 'line',
                ask: 'Which line will the computer run next?',
                why: '10 is greater than 0, so the answer is `true` and the block runs. After the block the computer comes back up and asks again.',
            },
        },
        {
            at: { on: 'water = water - 4', visit: 2 },
            say: 'Round 2. The question was asked again: 6 is greater than 0, so the block runs once more.',
            question: {
                kind: 'choice',
                ask: 'What will `water` hold after this line?',
                choices: ['6', '2', '-2'],
                answer: '2',
                why: '`water` holds 6, and 6 - 4 is 2. The answer goes back in the same box.',
                proof: { variable: 'water', value: '2', at: { on: 'sips = sips + 1', visit: 2 } },
            },
        },
        {
            at: { on: 'water = water - 4', visit: 3 },
            say: 'Round 3. `water` holds 2, so the question was still `true`. But this sip takes 4.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be when the loop is over.',
                boxes: ['water', 'sips'],
                extras: ['0', '2', '-4'],
                why: '2 - 4 is -2. The loop does not stop in the middle of a round, so `sips` still goes up to 3.',
            },
        },
        {
            at: { on: 'water > 0', step: 'evaluating', visit: 4 },
            say: 'The round is done, and `water` holds -2. The loop asks its question again.',
            question: {
                kind: 'choice',
                ask: 'What happens now?',
                choices: ['The block runs one more time', 'The loop ends'],
                inWords: true,
                answer: 'The loop ends',
                why: '-2 is not greater than 0, so the answer is `false`. A loop asks its question only **before** a round. When the answer is `false`, the computer goes on below the loop.',
            },
        },
        {
            at: 'end',
            say: 'Three sips, and the glass is empty. If the question of a `while` loop never turns `false`, the loop never ends. So something in the block must change what the question looks at.',
        },
    ],
    learned: [
        '`while (question) { }` repeats its block while the question is `true`.',
        'The question is asked before every round, not in the middle of one.',
        'Something in the block has to change, or the loop never ends.',
    ],
    challenge: {
        task: 'Take smaller sips, so that the glass lasts for 5 rounds. `sips` should end as 5.',
        hint: 'Every round takes the same amount away from 10. Which amount makes it 5 rounds?',
        goal: { variable: 'sips', equals: '5' },
        template: `let water = 10
let sips = 0

while (water > 0) {
  water = water - ___
  sips = sips + 1
}
`,
        tiles: ['1', '5', '2', '3'],
        answer: ['2'],
    },
}

const BREAK: Lesson = {
    id: 'break',
    title: 'Stop the loop early',
    summary: 'Leave a loop with break as soon as you have your answer.',
    words: ['break', 'search'],
    code: `let found = 0
let checks = 0
for (let n = 1; n <= 10; n++) {
  if (n * n > 10) {
    found = n
    break
  }
  checks = checks + 1
}
let square = found * found
`,
    beats: [
        {
            at: 'start',
            say: 'This program **searches**. It looks for the first number that gives more than 10 when you multiply it by itself. The loop is written to try the numbers from 1 to 10.',
        },
        {
            at: { on: 'if (n * n > 10) {' },
            say: 'Round 1: `n` is 1, and 1 times 1 is only 1. So the `if` block will be skipped, and `checks` will count one number that did not fit.',
            question: {
                kind: 'choice',
                ask: 'In which round will the `if` block run for the first time?',
                choices: ['In round 3', 'In round 4', 'In round 10'],
                inWords: true,
                answer: 'In round 4',
                why: '3 times 3 is 9: not enough. 4 times 4 is 16, and that is more than 10. So rounds 1 to 3 skip the block, and round 4 runs it.',
                proof: { variable: 'found', value: '4' },
            },
        },
        {
            at: { on: 'found = n', step: 'evaluated' },
            say: 'Round 4: `found` holds 4 now. The search has its answer. The next line is a new word: `break`.',
            question: {
                kind: 'choice',
                ask: 'What will the computer do after `break`?',
                choices: ['Add 1 to checks', 'Start round 5', 'Run the line after the loop'],
                inWords: true,
                answer: 'Run the line after the loop',
                why: '`break` leaves the **whole loop** at once, not only the `if` around it. The rest of the round is skipped, and no new round starts. The computer goes on with the line after the loop.',
            },
        },
        {
            at: { on: 'let square = found * found' },
            say: 'The loop ended in round 4 of 10. Look at `checks`: it holds 3, not 4. The line that counts was skipped in round 4, because `break` came first.',
            question: {
                kind: 'choice',
                ask: 'What if the `if` asked for more than 200? What would `found` hold at the end?',
                choices: ['0', '10', '15'],
                answer: '0',
                why: 'No number up to 10 gives more than 200. Then `break` never runs. The loop ends by its own test after round 10, and `found` keeps its first value: 0.',
            },
        },
        {
            at: 'end',
            say: 'Use `break` when you search: stop as soon as you have what you came for. The rounds you skip are work the computer does not have to do.',
        },
    ],
    learned: [
        '`break` ends a loop at once.',
        'It leaves the whole loop, not only the `if` around it.',
        'The rest of the round is skipped, and no new round starts.',
        'If its `if` is never true, `break` never runs and the loop ends by its own test.',
    ],
    challenge: {
        task: 'The loop adds 1, then 2, then 3 and so on. Stop it as soon as `total` is 10 or more.',
        hint: 'The test must be true when `total` holds 10 or more. The sign for that is `>=`.',
        goal: { variable: 'total', equals: '10' },
        template: `let total = 0
for (let n = 1; n <= 20; n++) {
  total = total + n
  if (___) {
    break
  }
}
`,
        tiles: ['n', '<', 'total', '20', '>=', '10'],
        answer: ['total', '>=', '10'],
    },
}

const FUNCTIONS: Lesson = {
    id: 'functions',
    title: 'Teach the computer a trick',
    summary: 'Write a recipe once and use it again and again.',
    words: ['function', 'return'],
    code: `function double(n) {
  return n * 2
}

let small = double(4)
let big = double(small)
`,
    beats: [
        {
            at: 'start',
            say: 'A **function** is a recipe with a name. You write it once, then use it as often as you like. This one is called `double`.',
        },
        {
            at: { on: 'let small = double(4)' },
            say: 'The computer saved the recipe in memory, but it did not run it yet. This line **calls** it: `double(4)` means "run `double`, and give it 4".',
            question: {
                kind: 'line',
                ask: 'Which line will the computer run next?',
                why: 'A call makes the computer jump into the function. It comes back to this line when the function is done.',
            },
        },
        {
            at: { on: 'return n * 2' },
            say: 'A new card opened just for this call, with its own memory. The 4 landed in a box called `n`. The main program waits behind it.',
            question: {
                kind: 'choice',
                ask: 'What will `double(4)` give back?',
                choices: ['6', '8', '42'],
                answer: '8',
                why: '`n` holds 4, so `n * 2` is 8. `return` sends that answer back to the line that called.',
                proof: { variable: 'small', value: '8' },
            },
        },
        {
            at: { on: 'let big = double(small)' },
            say: 'The card closed, and its answer took the place of `double(4)` in the line. Now the same recipe runs again.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be at the end.',
                boxes: ['small', 'big'],
                extras: ['4', '10', '32'],
                why: 'The computer looks up `small` first, so the call is `double(8)`. A new card opens with `n` = 8, and gives back 16.',
            },
        },
        {
            at: 'end',
            say: 'One recipe, used twice, with a different value each time. That is the power of functions.',
        },
    ],
    learned: [
        '`function name(n) { }` saves a recipe in memory.',
        '`name(4)` calls it. A new card opens with its own memory.',
        '`return` sends the answer back, and the card closes.',
    ],
    challenge: {
        task: 'Call the recipe a third time. Add a variable `huge` that holds `double(big)`.',
        hint: 'Start with `let huge =`. Then call `double` and give it `big`.',
        goal: { variable: 'huge', equals: '32' },
        template: `function double(n) {
  return n * 2
}

let small = double(4)
let big = double(small)
___
`,
        tiles: ['double(small)', '=', 'huge', 'big', 'let', 'double(big)'],
        answer: ['let', 'huge', '=', 'double(big)'],
    },
}

const SCOPE: Lesson = {
    id: 'scope',
    title: 'Every call has its own memory',
    summary: 'See which boxes a function makes, and where they go.',
    words: ['(amount)', 'let'],
    code: `let price = 10

function addTax(amount) {
  let tax = amount / 5
  return amount + tax
}

let total = addTax(price)
let large = addTax(50)
`,
    beats: [
        {
            at: 'start',
            say: 'A function can make boxes of its own. They live on the **card of the call**, and they are gone when the call ends. This function adds a tax to a price.',
        },
        {
            at: { on: 'let total = addTax(price)' },
            say: 'This line calls `addTax` and gives it `price`. The name in the brackets of the function, `amount`, is a box that waits for what the call gives.',
            question: {
                kind: 'choice',
                ask: 'What will the function get?',
                choices: ['The box price itself', 'A copy of the value 10'],
                inWords: true,
                answer: 'A copy of the value 10',
                why: 'The computer looks up `price`, finds 10, and puts a copy in the box `amount` on the new card. The function never touches the box `price`.',
            },
        },
        {
            at: { on: 'let tax = amount / 5' },
            say: 'The card of the call has its own memory. `amount` holds 10, and this line makes one more box there: `tax`.',
            question: {
                kind: 'choice',
                ask: 'What will `addTax(price)` give back?',
                choices: ['2', '10', '12'],
                answer: '12',
                why: '10 / 5 is 2, so `tax` holds 2. Then `amount + tax` is 12, and `return` sends it back.',
                proof: { variable: 'total', value: '12', at: { on: 'let large = addTax(50)' } },
            },
        },
        {
            at: { on: 'let large = addTax(50)' },
            say: 'The call is over. Its card stays on the canvas as a record, but its boxes `amount` and `tax` are finished: nobody can read them any more. Only the answer came back. Now the function is called again.',
            question: {
                kind: 'choice',
                ask: 'What is in `tax` when the second call starts?',
                choices: ['The 2 from the first call', 'Nothing: it is a new, empty box'],
                inWords: true,
                answer: 'Nothing: it is a new, empty box',
                why: 'Every call gets a **new card** with new boxes. Nothing is left over from the call before.',
            },
        },
        {
            at: { on: 'return amount + tax', visit: 2 },
            say: 'The second card has its own `amount` and its own `tax`: 50 and 10.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be at the end.',
                boxes: ['total', 'large'],
                extras: ['50', '10', '62'],
                why: '50 + 10 is 60, and that goes in `large`. `total` keeps its 12: the second call worked in boxes of its own.',
            },
        },
        {
            at: 'end',
            say: 'Two calls, two cards, and each one cleaned up after itself. The main program only ever saw the answers.',
        },
    ],
    learned: [
        'The names in the brackets of a function are boxes on the card of the call.',
        'A call gets **copies** of the values it is given.',
        '`let` inside a function makes a box that lives only during the call.',
        'Every call starts with new, empty boxes.',
    ],
    challenge: {
        task: 'Add the tax to 100. Add a variable `max` that holds what `addTax` gives back for 100.',
        hint: 'Start with `let max =`. Then call `addTax` and give it 100.',
        goal: { variable: 'max', equals: '120' },
        template: `let price = 10

function addTax(amount) {
  let tax = amount / 5
  return amount + tax
}

let total = addTax(price)
let large = addTax(50)
___
`,
        tiles: ['tax', 'addTax(100)', '=', 'max', 'let', 'amount'],
        answer: ['let', 'max', '=', 'addTax(100)'],
    },
}

const INPUTS: Lesson = {
    id: 'inputs',
    title: 'More than one input',
    summary: 'Hand a function two values, and see why their order counts.',
    words: ['(a, b)', 'order'],
    code: `function fullName(first, last) {
  return first + " " + last
}
let last = "Lee"
let first = "Ann"
let name = fullName(first, last)
let odd = fullName(last, first)
`,
    beats: [
        {
            at: 'start',
            say: 'A function can take more than one input. The boxes in its brackets are separated by commas, and so are the values of a call.',
        },
        {
            at: { on: 'let name = fullName(first, last)' },
            say: 'The main program has two boxes of its own: `last` holds "Lee" and `first` holds "Ann". Now it calls `fullName` and hands over two values.',
            question: {
                kind: 'choice',
                ask: 'Which box of the function gets "Ann"?',
                choices: ['first', 'last', 'name'],
                answer: 'first',
                why: 'The values go into the boxes in order. "Ann" is the first value of the call, so it goes into the first box of the function.',
            },
        },
        {
            at: { on: 'let odd = fullName(last, first)' },
            say: '`name` holds "Ann Lee". Now look closely at the next call. The two names stand in the other order: `last`, then `first`.',
            question: {
                kind: 'choice',
                ask: 'What will `odd` hold?',
                choices: ['"Ann Lee"', '"Lee Ann"', '"Lee Lee"'],
                answer: '"Lee Ann"',
                why: 'Only the **order** counts. The first value of the call is "Lee", so it goes into the first box of the function, whatever that box is called. The names in the call do not matter.',
                proof: { variable: 'odd', value: '"Lee Ann"' },
            },
        },
        {
            at: { on: 'return first + " " + last', visit: 2 },
            say: 'Look at the card of this call: here `first` holds "Lee" and `last` holds "Ann". In the main program it is the other way around. They are different boxes with the same names.',
        },
        {
            at: { on: 'let odd = fullName(last, first)', step: 'executed' },
            say: 'The same function and the same two texts, in another order: another answer.',
            question: {
                kind: 'choice',
                ask: 'What would `fullName("Mr", first)` give back here?',
                choices: ['"Mr Ann"', '"Ann Mr"', '"Mr Lee"'],
                answer: '"Mr Ann"',
                why: 'The first value is the text "Mr". The second is what `first` holds in the main program: "Ann". They go into the function in that order.',
            },
        },
        {
            at: 'end',
            say: 'When you call a function, check the order of its inputs. A wrong order is a common mistake, and no error message warns you.',
        },
    ],
    learned: [
        'A function can have several inputs, separated by commas.',
        'A call hands over its values in order: the first value goes into the first box.',
        'The names in the call do not matter. Only the order does.',
        'A wrong order gives a wrong answer, without an error.',
    ],
    challenge: {
        task: 'Finish `pay`: it gives back what you have, minus the cost. Make `rest` end as 6.',
        hint: 'In the call, 10 comes first, so it goes into `have`. The 4 goes into `cost`.',
        goal: { variable: 'rest', equals: '6' },
        template: `function pay(have, cost) {
  return ___
}
let rest = pay(10, 4)
`,
        tiles: ['cost', '-', 'have', '+', 'pay'],
        answer: ['have', '-', 'cost'],
    },
}

const HELPERS: Lesson = {
    id: 'helpers',
    title: 'Functions that call functions',
    summary: 'Build one function from another, and watch the calls pile up.',
    words: ['call', 'return'],
    code: `function addTip(bill) {
  return bill + 2
}
function share(bill) {
  let part = bill / 2
  return addTip(part)
}
let each = share(10)
`,
    beats: [
        {
            at: 'start',
            say: 'A function can call another function. That way, small functions become the building blocks of bigger ones. Here `share` uses `addTip` to do a part of its work.',
        },
        {
            at: { on: 'let each = share(10)' },
            say: 'Both functions are saved in memory. Nothing inside them has run yet. This is the first line that does something.',
            question: {
                kind: 'line',
                ask: 'Which line will the computer run next?',
                why: 'The line needs the answer of `share(10)` first. So the computer jumps into `share`, with 10 in `bill`. The main program waits.',
            },
        },
        {
            at: { on: 'return addTip(part)' },
            say: 'The card of `share` is open: `bill` holds 10 and `part` holds 5. Now `share` calls `addTip` and hands over `part`. A second card will open, with a `bill` of its own.',
            question: {
                kind: 'choice',
                ask: 'What will `bill` hold in the card of `addTip`?',
                choices: ['10', '5', '7'],
                answer: '5',
                why: 'Every call has its own boxes. `share` hands over the value of `part`, and that is 5. So the `bill` of `addTip` holds 5, while the `bill` of `share` still holds 10. One name, two boxes.',
            },
        },
        {
            at: { on: 'return bill + 2' },
            say: 'Three cards are in a pile now. The main program waits for `share`, and `share` waits for `addTip`. Only the top card runs. It will give back 5 + 2, and that is 7.',
            question: {
                kind: 'choice',
                ask: 'Where does the 7 go?',
                choices: ['To the main program, into each', 'Back to share, which waits for it', 'Into the box part'],
                inWords: true,
                answer: 'Back to share, which waits for it',
                why: 'A call gives its answer to the one who called it. `addTip` was called by `share`, so the 7 goes back to `share`. Then `share` gives it back to the main program.',
            },
        },
        {
            at: { on: 'return addTip(part)', step: 'executed' },
            say: 'The cards close in the opposite order: the last one that opened is the first one done. `share` got its 7 and now hands it on.',
            question: {
                kind: 'choice',
                ask: 'What would `share(20)` give back?',
                choices: ['12', '11', '22'],
                answer: '12',
                why: '`part` would be 10, and `addTip` adds 2 to it: that makes 12. The halving comes first, because `share` does it before it calls `addTip`.',
            },
        },
        {
            at: 'end',
            say: 'The pile of waiting cards has a name: the **call stack**. Every program runs on one, however big it is.',
        },
    ],
    learned: [
        'A function can call another function.',
        'The caller waits in the middle of its line until the answer comes back.',
        'Each call has its own boxes, even when the names are the same.',
        'The last call that started is the first one that finishes.',
    ],
    challenge: {
        task: 'Finish `dinner`: the bill with the tip, plus the drinks. Make `pay` end as 16.',
        hint: 'Do not add the tip yourself: `addTip(bill)` gives the bill with the tip. The drinks still have to be added to that.',
        goal: { variable: 'pay', equals: '16' },
        template: `function addTip(bill) {
  return bill + 2
}
function dinner(bill) {
  let drinks = 4
  return ___
}
let pay = dinner(10)
`,
        tiles: ['drinks', 'addTip(bill)', 'bill', '+', '2'],
        answer: ['addTip(bill)', '+', 'drinks'],
    },
}

const LISTS: Lesson = {
    id: 'lists',
    title: 'Lists of things',
    summary: 'Keep many values in order in one array.',
    words: ['[ ]', 'push', 'length'],
    code: `let scores = [3, 5]
scores.push(8)

let first = scores[0]
let count = scores.length
`,
    beats: [
        {
            at: 'start',
            say: 'An **array** is a list of values in order, written inside `[ ]`. With it, one variable can keep many values.',
        },
        {
            at: { on: 'scores.push(8)' },
            say: 'The list sits beside the card. The box `scores` holds a **link** to it, not the list itself. Now `push` adds a value to the list.',
            question: {
                kind: 'choice',
                ask: 'What will the list be after `scores.push(8)`?',
                choices: ['[8, 3, 5]', '[3, 5, 8]', '[3, 8]'],
                answer: '[3, 5, 8]',
                why: '`push` adds the new value at the **end** of the list. It also tells you how long the list is now, but this program does not use that.',
                proof: { variable: 'scores', value: '[3, 5, 8]' },
            },
        },
        {
            at: { on: 'let first = scores[0]' },
            say: 'Every place in a list has a number, and the counting starts at 0.',
            question: {
                kind: 'choice',
                ask: 'What is `scores[0]`?',
                choices: ['3', '5', '8'],
                answer: '3',
                why: 'Computers count from 0. `scores[0]` is the first value and `scores[1]` is the second.',
                proof: { variable: 'first', value: '3' },
            },
        },
        {
            at: { on: 'let count = scores.length' },
            say: '`.length` asks the list how many values it holds.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be at the end.',
                boxes: ['first', 'count'],
                extras: ['2', '8', '0'],
                why: '`first` got the value at place 0, a 3. The list started with 2 values and `push` added one more, so `count` is 3 too.',
            },
        },
        {
            at: 'end',
            say: 'One name, three values. Lists are how programs keep track of many things at once.',
        },
    ],
    learned: [
        '`[3, 5]` makes a list, called an array.',
        '`list.push(value)` adds a value at the end.',
        '`list[0]` reads the first value. The counting starts at 0.',
        '`list.length` is how many values the list holds.',
    ],
    challenge: {
        task: 'Read the last score. Add a variable `last` that holds 8, read from the list.',
        hint: 'The counting starts at 0, so the third place has the number 2.',
        goal: { variable: 'last', equals: '8' },
        template: `let scores = [3, 5]
scores.push(8)

let first = scores[0]
let count = scores.length
___
`,
        tiles: ['scores[3]', 'last', '=', 'scores[1]', 'let', 'scores[2]'],
        answer: ['let', 'last', '=', 'scores[2]'],
    },
}

const EACH: Lesson = {
    id: 'each',
    title: 'Visit every item',
    summary: 'Go through a list, one item at a time.',
    words: ['for', 'of'],
    code: `let prices = [4, 7, 2]
let total = 0

for (let price of prices) {
  total = total + price
}
`,
    beats: [
        {
            at: 'start',
            say: 'Lists and loops belong together. This kind of `for` loop **visits every item** of a list, one after the other. You do not have to count.',
        },
        {
            at: { on: 'for (let price of prices) {' },
            say: 'Read it like a sentence: for each `price` of `prices`. The loop makes a box called `price`, and before every round it puts the next item in it.',
            question: {
                kind: 'choice',
                ask: 'How many rounds will this loop run?',
                choices: ['1 round', '3 rounds, one for each item', '7 rounds'],
                inWords: true,
                answer: '3 rounds, one for each item',
                why: 'The list has 3 items, so the block runs 3 times. The loop keeps track of that for you.',
            },
        },
        {
            at: { on: 'total = total + price' },
            say: 'Round 1. `price` holds the first item, 4. Watch it get added to `total`.',
        },
        {
            at: { on: 'total = total + price', visit: 2 },
            say: 'Round 2. The loop put the next item in `price`: 7. `total` holds 4 from round 1.',
            question: {
                kind: 'choice',
                ask: 'What will `total` hold after this line?',
                choices: ['7', '11', '13'],
                answer: '11',
                why: '`total + price` is 4 + 7. The answer, 11, goes back in `total`.',
                proof: { variable: 'total', value: '11', at: { on: 'total = total + price', visit: 3 } },
            },
        },
        {
            at: { on: 'total = total + price', visit: 3 },
            say: 'Round 3, with the last item of the list.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be after this line.',
                boxes: ['price', 'total'],
                extras: ['11', '7', '4'],
                at: { on: 'total = total + price', step: 'evaluated', visit: 3 },
                why: '11 + 2 is 13. `price` still holds 2: only the loop changes it, at the start of a round.',
            },
        },
        {
            at: 'end',
            say: 'The list is used up, so the loop ended by itself. And the box `price` is gone: it lived only inside the loop.',
        },
    ],
    learned: [
        '`for (let item of list) { }` runs its block once for every item.',
        'Before each round, the next item goes in the box of the loop.',
        'The loop ends by itself after the last item.',
    ],
    challenge: {
        task: 'Put one more price in the list, so that `total` ends as 20.',
        hint: 'The three prices add up to 13. How much is missing?',
        goal: { variable: 'total', equals: '20' },
        template: `let prices = [4, 7, 2, ___]
let total = 0

for (let price of prices) {
  total = total + price
}
`,
        tiles: ['20', '5', '7', '9'],
        answer: ['7'],
    },
}

const STRINGS: Lesson = {
    id: 'strings',
    title: 'What text can do',
    summary: 'Call a method on a text, and keep what it gives back.',
    words: ['replace', 'includes'],
    code: `let word = "teapot"
let other = word.replace("tea", "flower")

word.replace("pot", "cup")
let label = word + "s"

word = word.replace("pot", "cup")
let found = word.includes("cup")
`,
    beats: [
        {
            at: 'start',
            say: 'A list has methods, like `push`. A text has methods too: jobs it can do for you, called with a dot. They hold one surprise.',
        },
        {
            at: { on: 'let other = word.replace("tea", "flower")' },
            say: '`replace` swaps a piece of the text for another piece. Here "tea" goes out and "flower" comes in.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be after this line.',
                boxes: ['word', 'other'],
                extras: ['"tea"', '"flower"'],
                at: { on: 'word.replace("pot", "cup")' },
                why: '`replace` did not touch `word`. It made a **new** text, and `=` put that new text in `other`.',
            },
        },
        {
            at: { on: 'word.replace("pot", "cup")' },
            say: 'Look closely at this line. It calls the method, but nothing catches what comes back: there is no box on the left.',
            question: {
                kind: 'choice',
                ask: 'What will `label` hold after the next line?',
                choices: ['"teacups"', '"teapots"', '"teapot"'],
                answer: '"teapots"',
                why: '`push` changes its list. A text is different: **no method can change it**. `replace` gave back a new text, nothing kept it, and `word` is still "teapot".',
                proof: { variable: 'label', value: '"teapots"' },
            },
        },
        {
            at: { on: 'word = word.replace("pot", "cup")' },
            say: 'To change what the box holds, put the new text **back in the box**.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be after this line.',
                boxes: ['word', 'label'],
                extras: ['"teacups"', '"teapot"'],
                at: { on: 'let found = word.includes("cup")' },
                why: 'Now `word` holds the new text. `label` was made earlier, from the old text. It is a text of its own and does not follow.',
            },
        },
        {
            at: { on: 'let found = word.includes("cup")' },
            say: '`includes` asks the text a question: is this piece inside you?',
            question: {
                kind: 'choice',
                ask: 'What will `found` hold?',
                choices: ['"cup"', 'true', 'false'],
                answer: 'true',
                why: '`word` holds "teacup" now, and "cup" is a piece of it. So `includes` answers `true`.',
                proof: { variable: 'found', value: 'true' },
            },
        },
        {
            at: 'end',
            say: 'A text never changes. Its methods hand you a new value, and you decide where to keep it.',
        },
    ],
    learned: [
        'A text has methods: `word.replace("pot", "cup")`, `word.includes("cup")`.',
        'A method **never changes** the text. It gives back a new value.',
        'Keep the new value with `=`, or it is lost: `word = word.replace("pot", "cup")`.',
        '`includes` answers `true` or `false`.',
    ],
    challenge: {
        task: 'The order must be "one ice tea". Change what `tea` holds on the empty line.',
        hint: '`replace` alone changes nothing. Put what it gives back in the box `tea`.',
        goal: { variable: 'order', equals: '"one ice tea"' },
        template: `let tea = "hot tea"
___
let order = "one " + tea
`,
        tiles: ['tea.replace("hot", "ice")', '=', 'tea', 'let', 'cold'],
        answer: ['tea', '=', 'tea.replace("hot", "ice")'],
    },
}

const OBJECTS: Lesson = {
    id: 'objects',
    title: 'Things with details',
    summary: 'Group details in an object, and see two names share it.',
    words: ['{ }', 'cat.name'],
    code: `let cat = { name: "Milo", age: 2 }
cat.age = cat.age + 1

let pet = cat
pet.name = "Max"
let name = cat.name
`,
    beats: [
        {
            at: 'start',
            say: 'An **object** groups the details of one thing. Every detail has a name and a value. This cat has a `name` and an `age`.',
        },
        {
            at: { on: 'cat.age = cat.age + 1' },
            say: 'The object sits beside the card, and `cat` holds a **link** to it. A dot reads one detail: `cat.age`.',
            question: {
                kind: 'choice',
                ask: 'What will the age of the cat be after this line?',
                choices: ['2', '3', '21'],
                answer: '3',
                why: '`cat.age` is read first: 2. Then 2 + 1 is stored back in the object.',
                proof: { variable: 'cat', value: '{ name: "Milo", age: 3 }', at: { on: 'let pet = cat' } },
            },
        },
        {
            at: { on: 'let pet = cat' },
            say: 'Look closely at this one. This line does not make a second cat. It copies the **link**. Two names, one object: see the same badge on both.',
        },
        {
            at: { on: 'pet.name = "Max"' },
            say: 'This line changes the name by going through `pet`.',
        },
        {
            at: { on: 'let name = cat.name' },
            say: 'The name was changed through `pet`. Now the program reads it through `cat`.',
            question: {
                kind: 'choice',
                ask: 'What is `cat.name` now?',
                choices: ['"Milo"', '"Max"'],
                answer: '"Max"',
                why: '`pet` and `cat` link to the **same object**. A change made through one name shows through the other.',
                proof: { variable: 'name', value: '"Max"' },
            },
        },
        {
            at: 'end',
            say: 'There was only ever one cat. This surprises many programmers, and you have now seen why it happens.',
        },
    ],
    learned: [
        '`{ name: "Milo" }` makes an object.',
        '`cat.name` reads or changes one detail.',
        'A variable holds a **link** to an object. Two names can share one object.',
    ],
    challenge: {
        task: 'Read the age of the cat through its other name, `pet`. A variable `years` should end as 3.',
        hint: 'Start with `let years =`. Then read the detail `age` through `pet`.',
        goal: { variable: 'years', equals: '3' },
        template: `let cat = { name: "Milo", age: 2 }
cat.age = cat.age + 1

let pet = cat
pet.name = "Max"
let name = cat.name
___
`,
        tiles: ['pet.age', '=', 'cat.name', 'years', 'let', 'pet.name'],
        answer: ['let', 'years', '=', 'pet.age'],
    },
}

const RECORDS: Lesson = {
    id: 'records',
    title: 'A list of things',
    summary: 'Put objects in a list, and find the one you want.',
    words: ['pets[0]', 'pet.age'],
    code: `let milo = { name: "Milo", age: 3 }
let rex = { name: "Rex", age: 7 }
let pets = [milo, rex]
let oldest = pets[0]

for (let pet of pets) {
  if (pet.age > oldest.age) {
    oldest = pet
  }
}
let winner = oldest.name
`,
    beats: [
        {
            at: 'start',
            say: 'Real programs keep many things of the same kind: pets, songs, messages. Each thing is an **object**, and a **list** keeps them together. This program finds the oldest pet.',
        },
        {
            at: { on: 'let pets = [milo, rex]' },
            say: 'Two objects sit beside the card: one for Milo and one for Rex. Now a list is made from the boxes `milo` and `rex`.',
            question: {
                kind: 'choice',
                ask: 'How many pet objects will there be after this line?',
                choices: ['2', '4'],
                answer: '2',
                why: 'The boxes `milo` and `rex` hold **links**. The list gets a copy of each link, not a copy of each pet. Follow the lines: they end at the same two objects.',
            },
        },
        {
            at: { on: 'let oldest = pets[0]' },
            say: 'The program needs a first guess for the oldest pet. It takes the pet at place 0 of the list.',
            question: {
                kind: 'choice',
                ask: 'Which pet will `oldest` link to after this line?',
                choices: ['{ name: "Milo", age: 3 }', '{ name: "Rex", age: 7 }'],
                answer: '{ name: "Milo", age: 3 }',
                why: 'Places start at 0, so `pets[0]` is the first link in the list. It leads to Milo.',
                proof: { variable: 'oldest', value: '{ name: "Milo", age: 3 }', at: { on: 'for (let pet of pets) {' } },
            },
        },
        {
            at: { on: 'if (pet.age > oldest.age) {' },
            say: 'The loop visits every pet. In this round `pet` is Milo. The question reads one detail of each object: is 3 greater than 3? No, so the block is skipped.',
        },
        {
            at: { on: 'if (pet.age > oldest.age) {', visit: 2 },
            say: 'Second round: `pet` is Rex now, and `oldest` is still Milo. Read the two ages from the objects.',
            question: {
                kind: 'line',
                ask: 'Which line will the computer run next?',
                why: 'Rex is 7 and Milo is 3. 7 is greater than 3, so the block runs: Rex is the oldest pet so far.',
            },
        },
        {
            at: { on: 'let winner = oldest.name' },
            say: 'The loop is done. `oldest` now links to the pet that won every comparison. This line reads the name of that pet.',
            question: {
                kind: 'choice',
                ask: 'What will `winner` hold?',
                choices: ['"Milo"', '"Rex"', '7'],
                answer: '"Rex"',
                why: '`oldest` links to Rex since the second round, and `oldest.name` reads the name from that object.',
                proof: { variable: 'winner', value: '"Rex"' },
            },
        },
        {
            at: 'end',
            say: 'You just read a real search: keep the best one so far, look at every item, and swap when a better one comes. No pet was copied on the way. Only links moved.',
        },
    ],
    learned: [
        'A list can hold objects. It holds **links** to them, not copies.',
        '`pets[0].name` and `pet.age` read a detail of an object in a list.',
        'To find the best item: keep the best so far, and compare it with every item in a loop.',
    ],
    challenge: {
        task: 'Find the **youngest** pet instead. Change the question so that `winner` ends as "Milo".',
        hint: 'The pet in the loop wins when its age is smaller. Which sign asks "is smaller than"?',
        goal: { variable: 'winner', equals: '"Milo"' },
        template: `let milo = { name: "Milo", age: 3 }
let rex = { name: "Rex", age: 7 }
let pets = [rex, milo]
let youngest = pets[0]

for (let pet of pets) {
  if (pet.age ___ youngest.age) {
    youngest = pet
  }
}
let winner = youngest.name
`,
        tiles: ['>', '>=', '<', '==='],
        answer: ['<'],
    },
}

const METHODS: Lesson = {
    id: 'methods',
    title: 'Objects that do things',
    summary: 'Give an object its own function, and meet the word this.',
    words: ['method', 'this'],
    code: `let jar = {
  coins: 2,
  add(n) {
    this.coins = this.coins + n
  }
}
let box = { coins: 9, add: jar.add }
jar.add(3)
box.add(3)
let first = jar.coins
let second = box.coins
`,
    beats: [
        {
            at: 'start',
            say: 'An object can hold more than details. It can hold a function too. A function that lives in an object is called a **method**.',
        },
        {
            at: { on: 'let box = { coins: 9, add: jar.add }' },
            say: 'The object `jar` is made. It has a detail, `coins`, and a method, `add`. Inside the method stands a new word: `this`. The second object, `box`, borrows the same method from `jar`.',
        },
        {
            at: { on: 'jar.add(3)' },
            say: 'A method is called with a dot, like `push` on a list. This time the method is our own.',
            question: {
                kind: 'line',
                ask: 'Which line will the computer run next?',
                why: 'A method is a function. The call jumps to its code: the line inside `add`. The 3 goes into `n`.',
            },
        },
        {
            at: { on: 'this.coins = this.coins + n' },
            say: 'A card is open for the call, with 3 in `n`. The line uses the word `this` twice.',
            question: {
                kind: 'choice',
                ask: 'Which object does the word `this` stand for here?',
                choices: ['jar', 'box', 'add'],
                answer: 'jar',
                why: '`this` is the object **before the dot** in the call. The call was `jar.add(3)`, so `this` is `jar`. The line adds 3 to the coins of `jar`.',
            },
        },
        {
            at: { on: 'box.add(3)' },
            say: 'The coins of `jar` went from 2 to 5. Now the same method is called once more, with `box` before the dot.',
            question: {
                kind: 'boxes',
                ask: 'What will `first` and `second` hold at the end?',
                boxes: ['first', 'second'],
                extras: ['8', '9'],
                at: 'end',
                why: 'The method is the same, but the call is `box.add(3)`. So now `this` is `box`: its 9 turns into 12. Nothing touches `jar`, so it keeps its 5.',
            },
        },
        {
            at: { on: 'let first = jar.coins' },
            say: 'One method worked on two objects. The word `this` is not fixed when the method is written. Every call fills it in again.',
        },
        {
            at: 'end',
            say: 'With methods, an object keeps its details and the code that changes them in one place.',
        },
    ],
    learned: [
        'A **method** is a function that lives in an object.',
        'Call it with a dot: `jar.add(3)`.',
        'Inside a method, `this` is the object before the dot in the call.',
        'The same method can work on different objects.',
    ],
    challenge: {
        task: 'Finish the method `fall`. Each call takes one life from the cat. Make `count` end as 7.',
        hint: 'Inside the method, the cat is `this`. So its lives are `this.lives`.',
        goal: { variable: 'count', equals: '7' },
        template: `let cat = {
  lives: 9,
  fall() {
    ___
  }
}
cat.fall()
cat.fall()
let count = cat.lives
`,
        tiles: ['lives - 1', 'this.lives', 'lives', '=', 'this.lives - 1'],
        answer: ['this.lives', '=', 'this.lives - 1'],
    },
}

const NOTHING: Lesson = {
    id: 'nothing',
    title: 'Nothing there',
    summary: 'Meet undefined, the value that means "nothing here".',
    words: ['undefined', 'TypeError'],
    stops: true,
    code: `let pet = { name: "Rex" }
let age = pet.age

function greet(name) {
  let text = "Hi " + name
}
let hello = greet(pet.name)

let city = pet.owner.city
`,
    beats: [
        {
            at: 'start',
            say: 'What do you get when you read a detail that an object does not have? Or when you ask a function for an answer, and it gives none? JavaScript has a value for that: `undefined`. It means **nothing here**.',
        },
        {
            at: { on: 'let age = pet.age' },
            say: 'The object has a `name`, but no `age`. This line reads `age` anyway.',
            question: {
                kind: 'choice',
                ask: 'What will the box `age` hold?',
                choices: ['0', 'undefined', 'Nothing: the program stops with an error'],
                inWords: true,
                answer: 'undefined',
                why: 'Reading a detail that is not there is no error. You get `undefined`, and the program goes on.',
                proof: { variable: 'age', value: 'undefined', at: { on: 'let hello = greet(pet.name)' } },
            },
        },
        {
            at: { on: 'let hello = greet(pet.name)' },
            say: 'Now a function. Look at its code first: it makes a text, but it has no `return`.',
        },
        {
            at: { on: 'let text = "Hi " + name', step: 'executed' },
            say: 'The text is made. It sits in the box `text`, on the card of the call. Now the function ends, and no line hands the text back.',
            question: {
                kind: 'choice',
                ask: 'What will `hello` hold?',
                choices: ['"Hi Rex"', 'undefined', '"Rex"'],
                answer: 'undefined',
                why: 'A function without `return` gives back `undefined`. The text stayed behind on the card of the call.',
                proof: { variable: 'hello', value: 'undefined', at: { on: 'let city = pet.owner.city' } },
            },
        },
        {
            at: { on: 'let city = pet.owner.city' },
            say: 'This line reads twice: first the `owner` of the pet, then the `city` of that owner. But the object has no `owner`.',
            question: {
                kind: 'choice',
                ask: 'What will happen on this line?',
                choices: ['city will hold undefined', 'The line is skipped', 'The program stops with an error'],
                inWords: true,
                answer: 'The program stops with an error',
                why: '`pet.owner` is `undefined`. A box can hold `undefined`, but you can\'t read a detail from it: nothing is there to read from. Programmers meet this error more often than any other.',
            },
        },
        {
            at: 'end',
            say: 'When you see `undefined`, ask where the nothing came from. A detail that is not there? A function without `return`? Find that place, and you have found the mistake.',
        },
    ],
    learned: [
        '`undefined` means: nothing here.',
        'A detail that an object does not have reads as `undefined`. So does the answer of a function without `return`.',
        'Reading a detail from `undefined` stops the program with a `TypeError`.',
    ],
    challenge: {
        task: 'Read the right detail of the pet, so that `city` ends as "Rome".',
        hint: 'Look at the names of the details inside the curly brackets. Only a name that is there gives a value.',
        goal: { variable: 'city', equals: '"Rome"' },
        template: `let pet = { name: "Rex", home: "Rome" }
let city = pet.___
`,
        tiles: ['city', 'home', 'owner.city', 'name'],
        answer: ['home'],
    },
}

const CONST: Lesson = {
    id: 'const',
    title: 'Boxes with a lock',
    summary: 'A box that keeps its first value for good.',
    words: ['const'],
    stops: true,
    code: `const price = 8
let count = 2
count = count + 1

const cart = ['pen']
cart.push('cup')

price = 9
`,
    beats: [
        {
            at: 'start',
            say: 'Some values should never change: a price, a name, the size of a board. `const` makes a box with a **lock**. It keeps its first value for good.',
        },
        {
            at: { on: 'const price = 8' },
            say: 'A locked box is made like a `let` box. Only the first word is different. From here on `price` holds 8, and no line can put another value in. See the small lock beside its name in memory.',
        },
        {
            at: { on: 'count = count + 1' },
            say: 'The box `count` was made with `let`, so it can get a new value as often as you like.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be after this line.',
                boxes: ['price', 'count'],
                extras: ['2', '9'],
                at: { on: 'count = count + 1', step: 'evaluated' },
                why: '`count` got a new value, 3. Nothing touched `price`: it holds 8.',
            },
        },
        {
            at: { on: 'const cart = [\'pen\']' },
            say: 'A locked box can hold a list too. Look at what the lock is on: the **box**, not the list. The box `cart` will lead to this same list for good.',
        },
        {
            at: { on: 'cart.push(\'cup\')' },
            say: 'This line puts no new value in the box `cart`. It follows the link to the list, and adds an item there.',
            question: {
                kind: 'choice',
                ask: '`cart` was made with `const`. What will this line do?',
                choices: ['The program stops with an error', 'The list gets a second item', 'Nothing happens'],
                inWords: true,
                answer: 'The list gets a second item',
                why: 'The lock keeps the box on the same list. The list itself can still grow and change.',
                proof: { variable: 'cart', value: '["pen", "cup"]', at: { on: 'price = 9' } },
            },
        },
        {
            at: { on: 'price = 9' },
            say: 'Now the code tries to put a new value in the locked box `price`.',
            question: {
                kind: 'choice',
                ask: 'What will happen on this line?',
                choices: ['price will hold 9', 'The line is skipped', 'The program stops with an error'],
                inWords: true,
                answer: 'The program stops with an error',
                why: 'A locked box takes no new value. The computer stops and names the box. That is a help: a value you count on can never change by mistake.',
            },
        },
        {
            at: 'end',
            say: 'The program stopped at that line, and `price` still holds 8. Which word should you pick? Many people make every box with `const`, and use `let` only for a box that must change.',
        },
    ],
    learned: [
        '`const` makes a box that keeps its first value for good.',
        'A line that puts a new value in a `const` box stops the program with an error.',
        'The lock is on the box. A list or an object in the box can still change.',
    ],
    challenge: {
        task: 'This program must run to its end, and `total` must end as 27. Pick the first word of the box `price`.',
        hint: 'Which box gets a new value further down? That box can\'t have a lock.',
        goal: { variable: 'total', equals: '27' },
        template: `___ price = 8
const count = 3

price = price + 1
const total = price * count
`,
        tiles: ['const', 'let', 'if', 'lock'],
        answer: ['let'],
    },
}

const TEMPLATES: Lesson = {
    id: 'templates',
    title: 'Text with holes',
    summary: 'Put values into a text without gluing pieces.',
    words: ['${ }'],
    code: 'let name = "Ada"\nconst count = 3\n\nconst hello = `Hi ${name}`\nconst note = `${name} has ${count * 2} points`\n\nname = "Bo"\nconst late = `Hi ${name}`\n',
    beats: [
        {
            at: 'start',
            say: 'You can glue text with `+`. With many pieces that gets hard to read. A **template** is a text with holes in it, and the computer fills the holes.',
        },
        {
            at: { on: 'const hello = `Hi ${name}`' },
            say: 'This text stands between two **backticks**, not between quotes. Inside it, a dollar sign and two braces make a hole: `${name}`. The computer puts the value of `name` there.',
            question: {
                kind: 'boxes',
                ask: 'What will `hello` hold?',
                boxes: ['hello'],
                extras: ['"Hi name"', '"Hi ${name}"'],
                at: { on: 'const note = `${name} has ${count * 2} points`' },
                why: 'The hole is filled with what `name` holds now, "Ada". The dollar sign and the braces are gone: only the value stays.',
            },
        },
        {
            at: { on: 'const note = `${name} has ${count * 2} points`' },
            say: 'A text can have many holes. And a hole can hold more than a name: any code that gives a value, like `count * 2`. The computer works it out first.',
            question: {
                kind: 'boxes',
                ask: 'What will `note` hold?',
                boxes: ['note'],
                extras: ['"Ada has 3 points"', '"Ada has count * 2 points"'],
                at: { on: 'name = "Bo"' },
                why: 'The first hole takes the value of `name`. The second one takes the value of `count * 2`, and that is 6.',
            },
        },
        {
            at: { on: 'name = "Bo"' },
            say: 'Now `name` gets a new value. Think about `hello`: it was made from `name` three lines up.',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be after this line.',
                boxes: ['name', 'hello'],
                extras: ['"Hi Bo"'],
                at: { on: 'const late = `Hi ${name}`' },
                why: 'A hole is filled **once**, when its line runs. After that `hello` is a plain text. It has no link to `name`.',
            },
        },
        {
            at: { on: 'const late = `Hi ${name}`' },
            say: 'This is the same template as on line 4. But it runs now, so its hole is filled with what `name` holds now.',
        },
        {
            at: 'end',
            say: 'Same template, two texts: `hello` holds "Hi Ada" and `late` holds "Hi Bo". Each one was filled at its own moment.',
        },
    ],
    learned: [
        'A template is a text between backticks. A dollar sign and two braces make a hole in it.',
        'The computer works out the code in a hole and puts the value into the text.',
        'A hole is filled once, when the line runs. Later changes do not reach the text.',
    ],
    challenge: {
        task: 'Make `tag` end as "tea costs 4". Pick what goes in the first hole.',
        hint: 'A hole takes code. Which box holds the word tea?',
        goal: { variable: 'tag', equals: '"tea costs 4"' },
        template: 'const item = "tea"\nconst price = 4\nconst tag = `${___} costs ${price}`\n',
        tiles: ['"item"', 'item', 'tea', 'price'],
        answer: ['item'],
    },
}

const ARROWS: Lesson = {
    id: 'arrows',
    title: 'Short functions',
    summary: 'A function in one line, written with an arrow.',
    words: ['=>'],
    code: `function double(n) {
  return n * 2
}
const triple = n => n * 3

let first = double(4)
let second = triple(4)
`,
    beats: [
        {
            at: 'start',
            say: 'You know functions made with the word `function`. In real code you will often meet a shorter way to write one: the **arrow function**. This program has one of each kind.',
        },
        {
            at: { on: 'const triple = n => n * 3' },
            say: 'Read the arrow as **gives**: this function takes `n` and gives `n * 3`. No word `function`, no braces, no `return`. A function is a value, so it can go in a box: here the box `triple`.',
            question: {
                kind: 'choice',
                ask: 'Will the computer work out `n * 3` on this line?',
                choices: ['Yes, right now', 'No, only when triple is called'],
                inWords: true,
                answer: 'No, only when triple is called',
                why: 'This line only **makes** the function and puts it in the box. Its code runs later, every time the function is called.',
            },
        },
        {
            at: { on: 'let first = double(4)' },
            say: 'First the long form, the way you know it. Watch the call card: `n` is 4, and `return` gives back the answer.',
        },
        {
            at: { on: 'let second = triple(4)' },
            say: 'Now the arrow function. You call it the same way: the name of its box, then the value in round brackets.',
            question: {
                kind: 'line',
                ask: 'The computer calls `triple`. Tap the line it jumps to.',
                why: 'The call jumps to the line where the arrow function is written. Its code runs there, on a new card.',
            },
        },
        {
            at: { on: 'n * 3', step: 'hoisting' },
            say: 'Here is the card of `triple(4)`, with `n` in its own memory. An arrow function without braces gives back what its code works out.',
            question: {
                kind: 'choice',
                ask: 'What will `second` hold?',
                choices: ['7', '12', '8'],
                answer: '12',
                why: 'The card works out 4 * 3. The answer, 12, goes back to the main program, without the word `return`.',
                proof: { variable: 'second', value: '12' },
            },
        },
        {
            at: 'end',
            say: 'Both functions did their job in the same way. The arrow form is handy for small functions. An arrow function with more than one line gets braces and a `return`, like the long form.',
        },
    ],
    learned: [
        '`n => n * 3` is a function: it takes `n` and gives `n * 3`.',
        'A function is a value. It can live in a box, and the name of the box calls it.',
        'Without braces, an arrow function gives back what its code works out.',
    ],
    challenge: {
        task: 'Finish the arrow function, so that `answer` ends as 20.',
        hint: 'The function is called with 4. What must happen to a 4 to make 20?',
        goal: { variable: 'answer', equals: '20' },
        template: `const grow = n => ___

let answer = grow(4)
`,
        tiles: ['5', '+', 'n', '*', '2'],
        answer: ['n', '*', '5'],
    },
}

const MAP: Lesson = {
    id: 'map',
    title: 'A new list from an old one',
    summary: 'Change every item, or keep only some.',
    words: ['map', 'filter'],
    code: `const prices = [4, 10, 6]
const double = n => n * 2

const doubled = prices.map(double)
const cheap = prices.filter(n => n < 7)
`,
    beats: [
        {
            at: 'start',
            say: 'Often you need a new list, made from a list you have: every price doubled, or only the cheap ones. A list can do that for you, when you hand it a **function**.',
        },
        {
            at: { on: 'const doubled = prices.map(double)' },
            say: '`map` makes a new list. It calls the function you hand over once for **every item**, and collects the answers. See that `double` has no brackets here: the code only hands it over, and `map` does the calling.',
            question: {
                kind: 'choice',
                ask: 'How many times will `map` call `double`?',
                choices: ['1 time', '3 times', '6 times'],
                inWords: true,
                answer: '3 times',
                why: 'Once for each item of the list: for 4, for 10 and for 6.',
            },
        },
        {
            at: { on: 'prices.map(double)', step: 'function_call', visit: 2 },
            say: 'The first answer, 8, went back to `map`. Now `map` calls `double` with the next item.',
            question: {
                kind: 'choice',
                ask: 'What will `doubled` hold when `map` is done?',
                choices: ['[4, 10, 6]', '[8, 20, 12]', '40'],
                answer: '[8, 20, 12]',
                why: 'One answer for each item, in the same order: 8, 20 and 12.',
                proof: { variable: 'doubled', value: '[8, 20, 12]', at: { on: 'const cheap = prices.filter(n => n < 7)' } },
            },
        },
        {
            at: { on: 'const cheap = prices.filter(n => n < 7)' },
            say: 'Look at `prices`: it did not change, because `map` made a **new** list. Next comes `filter`. Its function answers `true` or `false` for every item: keep it, or drop it. This time the function is written right inside the brackets.',
            question: {
                kind: 'choice',
                ask: 'What will `cheap` hold?',
                choices: ['[true, false, true]', '[10]', '[4, 6]'],
                answer: '[4, 6]',
                why: '4 and 6 are below 7, so the function said `true` for them. `filter` keeps the items themselves, not the answers.',
                proof: { variable: 'cheap', value: '[4, 6]' },
            },
        },
        {
            at: 'end',
            say: 'Three lists now, and `prices` is the same as at the start. `map` and `filter` never change a list: they always make a new one.',
        },
    ],
    learned: [
        '`list.map(fn)` makes a new list: the answer of `fn` for every item.',
        '`list.filter(fn)` makes a new list: only the items that `fn` says `true` for.',
        'Both leave the old list as it was.',
    ],
    challenge: {
        task: 'Finish the function, so that `big` ends as [10, 6].',
        hint: 'The function must say `true` for 10 and for 6, but not for 4.',
        goal: { variable: 'big', equals: '[10, 6]' },
        template: `const prices = [4, 10, 6]

const big = prices.filter(n => ___)
`,
        tiles: ['5', '<', 'n', '>', '*'],
        answer: ['n', '>', '5'],
    },
}

const CATCH: Lesson = {
    id: 'catch',
    title: 'Catch the error',
    summary: 'Let a program go on after an error, with try and catch.',
    words: ['try', 'catch'],
    code: `let pet = { name: "Rex" }
let city = "unknown"
let note = "start"
try {
  note = "looking"
  city = pet.owner.city
  note = "found"
} catch (error) {
  note = "no owner"
}
let label = pet.name + ": " + note
`,
    beats: [
        {
            at: 'start',
            say: 'You have seen a program stop with an error. A program can also **catch** an error and go on. That takes two blocks: `try` and `catch`.',
        },
        {
            at: { on: 'try {' },
            say: '`try` says: run these lines, and be ready for trouble. Remember this pet: it has a name, but no owner.',
        },
        {
            at: { on: 'city = pet.owner.city' },
            say: '`pet.owner` is `undefined`, so reading a detail of it is an error. Without `try`, the program would stop right here.',
            question: {
                kind: 'line',
                ask: 'The error happens on this line. Tap the line the computer runs next.',
                why: 'An error inside `try` makes the computer **jump** to the `catch` block. The rest of the `try` block is skipped. What ran before the error stays done: `note` holds "looking".',
            },
        },
        {
            at: { on: 'note = "no owner"' },
            say: 'The `catch` block runs only when something went wrong in the `try` block. It gets the error in a box of its own, here called `error`.',
            question: {
                kind: 'line',
                ask: 'Tap the line the computer runs after this one.',
                why: 'The computer does not go back into the `try` block. After `catch`, it goes on with the line below the two blocks.',
            },
        },
        {
            at: { on: 'let label = pet.name + ": " + note' },
            say: 'The program is still running. The error was caught, so it stopped nothing.',
            question: {
                kind: 'choice',
                ask: 'What will `label` hold?',
                choices: ['"Rex: found"', '"Rex: looking"', '"Rex: no owner"'],
                answer: '"Rex: no owner"',
                why: 'The line `note = "found"` was skipped, and the `catch` block put "no owner" in `note`.',
                proof: { variable: 'label', value: '"Rex: no owner"' },
            },
        },
        {
            at: 'end',
            say: 'Use `try` around a line that can fail, and say in `catch` what to do then. When nothing fails, the `catch` block is skipped.',
        },
    ],
    learned: [
        'An error inside `try { }` does not stop the program.',
        'The computer jumps to `catch`. The rest of the `try` block is skipped.',
        'After `catch`, the program goes on below the two blocks.',
        'When nothing fails, the `catch` block does not run.',
    ],
    challenge: {
        task: 'This pet has no owner. Make `label` end as "Rex from nowhere". Fill the `catch` block.',
        hint: 'The `catch` block runs after the error. Put "nowhere" in the box `city` there.',
        goal: { variable: 'label', equals: '"Rex from nowhere"' },
        template: `let pet = { name: "Rex" }
let city = "unknown"
try {
  city = pet.owner.city
} catch (error) {
  ___
}
let label = pet.name + " from " + city
`,
        tiles: ['"nowhere"', 'pet.owner', '=', 'city', 'error'],
        answer: ['city', '=', '"nowhere"'],
    },
}

const CLOSURES: Lesson = {
    id: 'closures',
    title: 'A function that remembers',
    summary: 'See a function keep the memory it was made in.',
    words: ['return add', 'click()'],
    code: `function makeCounter() {
  let count = 0
  function add() {
    count = count + 1
    return count
  }
  return add
}

let click = makeCounter()
let first = click()
let second = click()
`,
    beats: [
        {
            at: 'start',
            say: 'A function can make another function and hand it back. Here `makeCounter` makes a small function `add`. Watch what happens to the box `count` when `makeCounter` is done.',
        },
        {
            at: { on: 'let click = makeCounter()' },
            say: 'The program calls `makeCounter`. Its call gets a card and a memory of its own, as every call does.',
            question: {
                kind: 'line',
                ask: 'Which line will the computer run next?',
                why: 'A call jumps into the function. The first line inside `makeCounter` makes the box `count`.',
            },
        },
        {
            at: { on: 'return add' },
            say: 'The call has a box `count` with 0 in it, and a function `add`. This line hands back `add`: the function itself, not an answer from it.',
            question: {
                kind: 'choice',
                inWords: true,
                ask: 'The call ends after this line. What happens to its box `count`?',
                choices: ['It can never be used again', 'It is kept, because add still needs it'],
                answer: 'It is kept, because add still needs it',
                why: 'The lines of `add` read and change `count`. So the computer keeps that memory for as long as `add` can be called. A function together with the memory it keeps is a **closure**.',
            },
        },
        {
            at: { on: 'let first = click()' },
            say: 'The box `click` now holds the function `add`. Calling `click()` runs the lines of `add`. They use the `count` that was kept.',
            question: {
                kind: 'choice',
                ask: 'What will `click()` give back?',
                choices: ['0', '1', 'undefined'],
                answer: '1',
                why: 'The kept `count` held 0. The call adds 1, stores it back in `count`, and gives back 1.',
                proof: { variable: 'first', value: '1', at: { on: 'let second = click()' } },
            },
        },
        {
            at: { on: 'let second = click()' },
            say: 'Now `click` is called once more. This call gets a new card. But does it get a new `count`?',
            question: {
                kind: 'boxes',
                ask: 'Fill the boxes the way they will be at the end.',
                boxes: ['first', 'second'],
                extras: ['0', '3'],
                why: 'There is only one `count`, made by the one call of `makeCounter`. Both calls of `click` use it, so the second call finds 1 and makes it 2.',
            },
        },
        {
            at: 'end',
            say: 'The function remembered. Every call of `click` used the same kept `count`, and nothing outside the function can touch it. Counters, scores and timers in real programs work this way.',
        },
    ],
    learned: [
        'A function can `return` another function.',
        'A function keeps the memory it was made in. That is a **closure**.',
        'Each call of the kept function uses the same kept boxes, so values live on between calls.',
    ],
    challenge: {
        task: 'Count one more click. Add a variable `third` that ends as 3.',
        hint: 'Call the function in `click` once more, with round brackets: `click ()`',
        goal: { variable: 'third', equals: '3' },
        template: `function makeCounter() {
  let count = 0
  function add() {
    count = count + 1
    return count
  }
  return add
}

let click = makeCounter()
let first = click()
let second = click()
let third = ___
`,
        tiles: ['makeCounter', 'count', 'click', 'add', '()'],
        answer: ['click', '()'],
    },
}

const RECURSION: Lesson = {
    id: 'recursion',
    title: 'A function that calls itself',
    summary: 'Put it all together with the Fibonacci numbers.',
    words: ['fib(n - 1)', 'recursion'],
    code: `function fib(n) {
  if (n <= 1) {
    return n
  }
  return fib(n - 1) + fib(n - 2)
}

let result = fib(3)
`,
    beats: [
        {
            at: 'start',
            say: 'The Fibonacci numbers go 0, 1, 1, 2, 3, 5: each one is the two before it, added up. `fib` finds them by calling **itself**. You know every piece already: functions, `if` and math.',
        },
        {
            at: { on: 'fib(3)', step: 'function_call' },
            say: 'The main program calls `fib(3)` and waits for the answer. Watch a card open for the call, with `n` = 3.',
        },
        {
            at: { on: 'return fib(n - 1) + fib(n - 2)' },
            say: '3 is not `<= 1`, so the `if` block was skipped. Now `fib(3)` needs two answers that it does not know yet: `fib(2)` and `fib(1)`. So it calls for help.',
            question: {
                kind: 'choice',
                ask: 'What happens when `fib(3)` calls `fib(2)`?',
                choices: ['A new card opens with its own n', 'The n on this card changes to 2'],
                inWords: true,
                answer: 'A new card opens with its own n',
                why: 'Every call gets its own card and its own memory. `fib(3)` keeps its `n` = 3 and waits for the answer.',
            },
        },
        {
            at: { on: 'if (n <= 1) {', visit: 3 },
            say: 'Three cards deep. This one is `fib(1)`, so its `n` holds 1.',
            question: {
                kind: 'line',
                ask: 'Which line will this card run next?',
                why: '1 is `<= 1`, so the `if` block runs and gives back `n` right away. A call that needs no help is the **base case**. It is what makes the chain stop.',
            },
        },
        {
            at: { on: 'fib(n - 2)', step: 'evaluating' },
            say: 'The answer 1 went back down and took the place of `fib(1)` in the line that waited. Now `fib(2)` asks for its second answer: `fib(0)`.',
        },
        {
            at: { on: 'fib(n - 1) + fib(n - 2)', step: 'evaluated' },
            say: 'Both answers are in: 1 + 0 is 1. Now `fib(2)` can give its own answer back to `fib(3)`, which is still waiting.',
        },
        {
            at: { on: 'fib(n - 2)', step: 'evaluating', visit: 2 },
            say: '`fib(3)` has its first answer: 1. Now it calls `fib(1)`, which will give back 1.',
            question: {
                kind: 'choice',
                ask: 'What will `result` be in the end?',
                choices: ['1', '2', '3'],
                answer: '2',
                why: '`fib(3)` adds its two answers: 1 + 1 is 2. That goes back to the main program.',
                proof: { variable: 'result', value: '2' },
            },
        },
        {
            at: 'end',
            say: '`result` holds 2. Five cards opened and closed to get there. Each one did a tiny job and passed its answer back.',
        },
    ],
    learned: [
        'A function can call itself. That is **recursion**.',
        'Every call gets its own card and memory, and waits for the calls it makes.',
        'A **base case** answers without calling again, so the chain stops.',
    ],
    challenge: {
        task: 'Ask for a bigger number. Pick what to give `fib` so that `result` ends as 5. Then try the Overview button to see every card.',
        hint: 'The numbers go 0, 1, 1, 2, 3, 5. Count from 0 to find the place of the 5.',
        goal: { variable: 'result', equals: '5' },
        template: `function fib(n) {
  if (n <= 1) {
    return n
  }
  return fib(n - 1) + fib(n - 2)
}

let result = fib(___)
`,
        tiles: ['4', '6', '5', '2'],
        answer: ['5'],
    },
}

// The path is cut into units: a few lessons that build one idea, each on the one before.
export const UNITS: Unit[] = [
    { id: 'values', title: 'Values and memory', summary: 'Boxes with names, and what goes in them.', lessons: [VARIABLES, MATH, TEXT, COPIES, ERRORS], reading: VALUES_READING, puzzle: VALUES_PUZZLE, bug: VALUES_BUG, project: VALUES_PROJECT },
    { id: 'choices', title: 'Decisions', summary: 'Code that picks a way.', lessons: [DECISIONS, LOGIC, CHAINS], reading: CHOICES_READING, puzzle: CHOICES_PUZZLE, bug: CHOICES_BUG, project: CHOICES_PROJECT },
    { id: 'flow', title: 'Loops', summary: 'Code that repeats.', lessons: [LOOPS, REMAINDER, WHILE, BREAK], reading: FLOW_READING, puzzle: FLOW_PUZZLE, bug: FLOW_BUG, project: FLOW_PROJECT },
    { id: 'functions', title: 'Functions', summary: 'Recipes with a name, and the memory of a call.', lessons: [FUNCTIONS, SCOPE, INPUTS, HELPERS], reading: FUNCTIONS_READING, puzzle: FUNCTIONS_PUZZLE, bug: FUNCTIONS_BUG, project: FUNCTIONS_PROJECT },
    { id: 'data', title: 'Lists and text', summary: 'Many values under one name, and what text can do.', lessons: [LISTS, EACH, STRINGS], reading: DATA_READING, puzzle: DATA_PUZZLE, bug: DATA_BUG, project: DATA_PROJECT },
    { id: 'objects', title: 'Objects', summary: 'Things with details, and things that can do something.', lessons: [OBJECTS, RECORDS, METHODS, NOTHING], reading: OBJECTS_READING, puzzle: OBJECTS_PUZZLE, bug: OBJECTS_BUG, project: OBJECTS_PROJECT },
    { id: 'modern', title: 'Modern JavaScript', summary: 'Locked boxes, text with holes, short functions, and new lists from old ones.', lessons: [CONST, TEMPLATES, ARROWS, MAP], reading: MODERN_READING, puzzle: MODERN_PUZZLE, bug: MODERN_BUG, project: MODERN_PROJECT },
    { id: 'together', title: 'Going deeper', summary: 'Errors you catch, functions that remember, and functions that call themselves.', lessons: [CATCH, CLOSURES, RECURSION], reading: DEEPER_READING, puzzle: DEEPER_PUZZLE, bug: DEEPER_BUG, project: DEEPER_PROJECT },
]

export const LESSONS: Lesson[] = UNITS.flatMap(unit => unit.lessons)

export const getLesson = (id: string | undefined): Lesson | undefined => LESSONS.find(lesson => lesson.id === id)

export const getLessonNumber = (id: string) => LESSONS.findIndex(lesson => lesson.id === id) + 1
