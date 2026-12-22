import { shuffle } from '@/lessons/shuffle'
import { Puzzle } from '@/lessons/types'

// The puzzle of each unit: a program of what the unit taught, with its lines mixed up.

export const VALUES_PUZZLE: Puzzle = {
    id: 'puzzle-values',
    title: 'The bill',
    task: 'Three cakes cost 8 each, and the bag costs 2 more. Put the lines in order so that `label` ends as "Total: 26".',
    hint: 'A box has to be made with `let` before a line can read it. And the 2 for the bag has to be in `total` before `label` reads it.',
    lines: [
        'let price = 8',
        'let count = 3',
        'let total = price * count',
        'total = total + 2',
        'let label = "Total: " + total',
    ],
    goals: [{ variable: 'label', equals: '"Total: 26"' }],
    learned: 'The computer runs the lines from the top down. A line can only read a box that a line above it has filled.',
}

export const CHOICES_PUZZLE: Puzzle = {
    id: 'puzzle-choices',
    title: 'Not enough coins',
    task: 'A game costs 8 coins. You pay only when you have enough. Put the lines in order so that `coins` ends as 5 and `note` ends as "too little".',
    hint: 'The line that pays may run only when the question is true: it belongs in the first block. The line with "too little" belongs in the `else` block.',
    lines: [
        'let coins = 5',
        'let note = "bought"',
        'if (coins >= 8) {',
        '  coins = coins - 8',
        '} else {',
        '  note = "too little"',
        '}',
    ],
    goals: [{ variable: 'coins', equals: '5' }, { variable: 'note', equals: '"too little"' }],
    learned: 'An `if` with `else` runs one of its two blocks, never both. A line inside a block runs only when its block is picked.',
}

export const FLOW_PUZZLE: Puzzle = {
    id: 'puzzle-flow',
    title: 'Five days of coins',
    task: 'On day 1 you get 1 coin, on day 2 you get 2, and so on for 5 days. Put the lines in order so that `coins` ends as 15 and `rich` ends as true.',
    hint: 'The line that adds the coins of a day belongs between the `{` and the `}` of the loop. `rich` looks at the coins once, so it comes after the loop.',
    lines: [
        'let coins = 0',
        'for (let day = 1; day <= 5; day++) {',
        '  coins = coins + day',
        '}',
        'let rich = coins > 10',
    ],
    goals: [{ variable: 'coins', equals: '15' }, { variable: 'rich', equals: 'true' }],
    learned: 'What stands between the braces of a loop runs every round. What comes after the `}` runs once, when the loop is done.',
}

export const FUNCTIONS_PUZZLE: Puzzle = {
    id: 'puzzle-functions',
    title: 'Double it twice',
    task: 'The function `double` gives back two times what it gets. Put the lines in order so that `twelve` ends as 12.',
    hint: 'Inside the function, `result` has to be made before `return` hands it back. Outside, `six` has to hold a value before `double(six)` reads it.',
    lines: [
        'function double(n) {',
        '  let result = n * 2',
        '  return result',
        '}',
        'let six = double(3)',
        'let twelve = double(six)',
    ],
    goals: [{ variable: 'twelve', equals: '12' }],
    learned: 'A call runs the lines of its function from the top down, and `return` ends it. The answer of one call can be the input of the next.',
}

export const DATA_PUZZLE: Puzzle = {
    id: 'puzzle-data',
    title: 'Add up the list',
    task: 'The last price in the list is wrong: it has to be 6. Then the program adds up all the prices. Put the lines in order so that `sum` ends as 20.',
    hint: 'The 6 has to be in the list before the loop is done with it. And `sum` needs a box before the loop adds to it.',
    lines: [
        'let prices = [4, 10, 9]',
        'prices[2] = 6',
        'let sum = 0',
        'for (let price of prices) {',
        '  sum = sum + price',
        '}',
    ],
    goals: [{ variable: 'sum', equals: '20' }],
    learned: 'A loop over a list reads each item when it gets to it. What changes in the list after the loop is not added up.',
}

export const OBJECTS_PUZZLE: Puzzle = {
    id: 'puzzle-objects',
    title: 'A cup and a mug',
    task: 'In the end, `mug` must hold the object with size 5, and `cup` a new object with size 3. Put the lines in order so that `sum` ends as 8.',
    hint: '`let mug = cup` makes no new object: both names share one. So `mug` has to take the first object before `cup` gets a new one.',
    lines: [
        'let cup = { size: 2 }',
        'let mug = cup',
        'mug.size = 5',
        'cup = { size: 3 }',
        'let sum = cup.size + mug.size',
    ],
    goals: [{ variable: 'sum', equals: '8' }],
    learned: 'A name holds a link to an object. `=` with a name on the right copies the link. `=` with new braces makes a new object.',
}

export const MODERN_PUZZLE: Puzzle = {
    id: 'puzzle-modern',
    title: 'Big ones at half price',
    task: 'A shop puts its big prices on sale: every price over 5 is cut in half. Put the lines in order so that `list` ends as [5, 3] and `first` as 5.',
    hint: 'Pick first, then cut: once 10 and 6 are cut in half, they are not over 5 any more. And a box has to be made before a line uses it.',
    lines: [
        'const half = n => n / 2',
        'let list = [4, 10, 6]',
        'list = list.filter(n => n > 5)',
        'list = list.map(half)',
        'const first = list[0]',
    ],
    goals: [{ variable: 'list', equals: '[5, 3]' }, { variable: 'first', equals: '5' }],
    learned: 'The order of `filter` and `map` matters: each one works on the list that the line before it made.',
}

export const DEEPER_PUZZLE: Puzzle = {
    id: 'puzzle-deeper',
    title: 'Add up to four',
    task: 'The function `sum` adds up the numbers from `n` down to 1, by calling itself. Put the lines in order so that `total` ends as 10.',
    hint: 'A function that calls itself needs a way out. The question that stops it has to come before the line where it calls itself.',
    lines: [
        'function sum(n) {',
        '  if (n === 0) {',
        '    return 0',
        '  }',
        '  return n + sum(n - 1)',
        '}',
        'let total = sum(4)',
    ],
    goals: [{ variable: 'total', equals: '10' }],
    learned: 'A function that calls itself has to ask first whether it is done. When the call comes before that question, the calls never end.',
}

export const PUZZLES: Puzzle[] = [VALUES_PUZZLE, CHOICES_PUZZLE, FLOW_PUZZLE, FUNCTIONS_PUZZLE, DATA_PUZZLE, OBJECTS_PUZZLE, MODERN_PUZZLE, DEEPER_PUZZLE]

export const getPuzzle = (id: string | undefined) => PUZZLES.find(puzzle => puzzle.id === id)

// The order the lines start in, as places in `puzzle.lines`: mixed up, the same every time.
export const getStartOrder = (puzzle: Puzzle) => shuffle(puzzle.lines.map((_, index) => index), puzzle.lines.length)

// The program the lines make in an order.
export const buildProgram = (puzzle: Puzzle, order: number[]) => `${order.map(index => puzzle.lines[index]).join('\n')}\n`

// Takes a line out of its place and puts it in at another.
export const moveLine = (order: number[], from: number, to: number) => {
    const moved = [...order]
    moved.splice(to, 0, ...moved.splice(from, 1))
    return moved
}
