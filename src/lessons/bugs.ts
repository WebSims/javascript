import { shuffle } from '@/lessons/shuffle'
import { BugHunt } from '@/lessons/types'

// The bug hunt of each unit: a program with one wrong line, built on a mistake that people
// who start to code often make.

export const VALUES_BUG: BugHunt = {
    id: 'bug-values',
    title: 'The swap that lost a key',
    story: 'This program should swap the two hands: `left` should end as "coin" and `right` as "key". But both hands end with the coin.',
    hint: 'Watch `left` in memory. After line 4 the key is gone from it. Which box still holds the key?',
    code: `let left = "key"
let right = "coin"
let spare = left
left = right
right = left
`,
    line: 4,
    fix: 'right = spare',
    wrong: ['right = "left"', 'spare = right'],
    goals: [{ variable: 'left', equals: '"coin"' }, { variable: 'right', equals: '"key"' }],
    found: 'Yes. When this line runs, `left` already holds the coin: line 4 put it there. The key is only in `spare` now.',
    learned: 'A line reads what a box holds **now**, not what it held before. To keep an old value, copy it to a spare box first, and read the spare box later.',
}

export const CHOICES_BUG: BugHunt = {
    id: 'bug-choices',
    title: 'Too small for the ride',
    story: 'You may go on the ride when you are 10 or older and also 130 or taller. Sam is 12 and 120 tall, so `ride` should end as false. But it ends as true.',
    hint: 'There are two questions in the round brackets. Which of them gets a yes for Sam? And what joins the two?',
    code: `let age = 12
let height = 120
let ride = false
if (age >= 10 || height >= 130) {
  ride = true
}
`,
    line: 3,
    fix: 'if (age >= 10 && height >= 130) {',
    wrong: ['if (age > 10 || height > 130) {', 'if (age >= 12 || height >= 130) {'],
    goals: [{ variable: 'ride', equals: 'false' }],
    found: 'Yes. With `||`, one yes is enough, and Sam is old enough. The rule wants a yes from both questions.',
    learned: '`&&` is true only when both sides are true. `||` is true when at least one side is. Mix them up, and the program lets in what should stay out.',
}

export const FLOW_BUG: BugHunt = {
    id: 'bug-flow',
    title: 'One round short',
    story: 'This program should add up the numbers 1, 2, 3 and 4, so `sum` should end as 10. But it ends as 6.',
    hint: 'Count the rounds of the loop while it runs. Which question decides whether there is one more round?',
    code: `let sum = 0
for (let i = 1; i < 4; i++) {
  sum = sum + i
}
`,
    line: 1,
    fix: 'for (let i = 1; i <= 4; i++) {',
    wrong: ['for (let i = 0; i < 4; i++) {', 'for (let i = 2; i < 4; i++) {'],
    goals: [{ variable: 'sum', equals: '10' }],
    found: 'Yes. `i < 4` is false when `i` is 4, so the loop stops before the round for 4.',
    learned: 'A loop runs while its question is true. `<` stops before the last number, and `<=` takes it along. One round too few or too many is the most common mistake in a loop.',
}

export const FUNCTIONS_BUG: BugHunt = {
    id: 'bug-functions',
    title: 'The answer that never came back',
    story: 'The function should add 2 for the delivery, so `bill` should end as 12. But `bill` ends as undefined.',
    hint: 'Watch the call. The function works out 12 and puts it in a box of its own. What happens to that box when the call ends?',
    code: `function addDelivery(amount) {
  let total = amount + 2
}
let bill = addDelivery(10)
`,
    line: 1,
    fix: 'return amount + 2',
    wrong: ['let bill = amount + 2', 'amount + 2'],
    goals: [{ variable: 'bill', equals: '12' }],
    found: 'Yes. This line keeps the 12 in a box inside the call. Nothing hands it back to the line that called.',
    learned: 'The boxes of a call end with the call. Only what comes after `return` gets back to the caller. A function without `return` gives back undefined.',
}

export const DATA_BUG: BugHunt = {
    id: 'bug-data',
    title: 'Past the end of the list',
    story: 'This program should put the last name of the list in `last`, so `last` should end as "Cy". But it ends as undefined.',
    hint: 'The list has 3 items. Look at the numbers of their places beside the list: at which place does "Cy" sit?',
    code: `let names = ["Ada", "Bo", "Cy"]
let count = names.length
let last = names[count]
`,
    line: 2,
    fix: 'let last = names[count - 1]',
    wrong: ['let last = names[count + 1]', 'let last = names.count'],
    goals: [{ variable: 'last', equals: '"Cy"' }],
    found: 'Yes. `count` is 3, but the places of this list are 0, 1 and 2. There is nothing at place 3.',
    learned: 'The places of a list start at 0, so the last item sits at `length - 1`. Reading a place that is not there gives undefined, without an error.',
}

export const OBJECTS_BUG: BugHunt = {
    id: 'bug-objects',
    title: 'The age that was not there',
    story: 'This program should write a note about the dog, so `note` should end as "Rex: 4". But it ends as "Rex: undefined".',
    hint: 'Watch what goes into `years`. Then compare the name after the dot with the names inside the object, letter by letter.',
    code: `let dog = { name: "Rex", age: 4 }
let years = dog.Age
let note = dog.name + ": " + years
`,
    line: 1,
    fix: 'let years = dog.age',
    wrong: ['let years = dog.years', 'let years = dog.name'],
    goals: [{ variable: 'note', equals: '"Rex: 4"' }],
    found: 'Yes. The detail is called `age`, with a small a. `dog.Age` is another name, and the object has no detail with that name.',
    learned: 'The name of a detail must match letter for letter, capitals too. Reading a detail that is not there gives undefined and no error. So the mistake shows up only later.',
}

export const MODERN_BUG: BugHunt = {
    id: 'bug-modern',
    title: 'The list that stayed the same',
    story: 'This program should double every price, so `first` should end as 8. But it ends as 4.',
    hint: 'Watch the lists beside the card while `map` works. Does `prices` change? Where does the new list go?',
    code: `let prices = [4, 10, 6]
const double = n => n * 2
prices.map(double)
let first = prices[0]
`,
    line: 2,
    fix: 'prices = prices.map(double)',
    wrong: ['prices = prices.filter(double)', 'double(prices)'],
    goals: [{ variable: 'first', equals: '8' }],
    found: 'Yes. `map` made a new list with the doubled prices, but no box got it. The new list was lost, and `prices` stayed as it was.',
    learned: '`map` never changes a list: it gives back a new one. Keep that list in a box, or it is lost.',
}

export const DEEPER_BUG: BugHunt = {
    id: 'bug-deeper',
    title: 'Everything times zero',
    story: 'This program should work out 3 * 2 * 1, so `result` should end as 6. But it ends as 0.',
    hint: 'Watch the answers come back, from the last call to the first. Which answer turns every multiplication into 0?',
    code: `function fact(n) {
  if (n === 0) {
    return 0
  }
  return n * fact(n - 1)
}
let result = fact(3)
`,
    line: 2,
    fix: 'return 1',
    wrong: ['return n', 'return 3'],
    goals: [{ variable: 'result', equals: '6' }],
    found: 'Yes. The last call gives back 0, and anything times 0 is 0. So every call that waits for it gives back 0 too.',
    learned: 'The call that stops a recursion gives the first real answer, and every other answer is built on it. One wrong value there spoils them all.',
}

export const BUGS: BugHunt[] = [VALUES_BUG, CHOICES_BUG, FLOW_BUG, FUNCTIONS_BUG, DATA_BUG, OBJECTS_BUG, MODERN_BUG, DEEPER_BUG]

// The lines of the program, as they are shown.
export const getBugLines = (bug: BugHunt) => bug.code.replace(/\n$/, '').split('\n')

// The lines to pick a fix from, mixed up, the same every time.
export const getFixes = (bug: BugHunt) => shuffle([bug.fix, ...bug.wrong], bug.code.length)

// The program with a line put in place of the wrong one, with the indent of that line.
export const fixProgram = (bug: BugHunt, fix: string) => {
    const lines = getBugLines(bug)
    const indent = /^\s*/.exec(lines[bug.line])?.[0] ?? ''
    lines[bug.line] = indent + fix
    return `${lines.join('\n')}\n`
}
