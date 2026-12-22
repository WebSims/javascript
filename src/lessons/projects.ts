import { Project } from '@/lessons/types'

// The project of each unit: a program the learner writes alone, with what the unit taught.

export const VALUES_PROJECT: Project = {
    id: 'project-values',
    title: 'The pizza bill',
    task: 'Three friends order pizza and split the bill. Write the program that works out what each one pays.',
    given: `let guests = 3
let pizzaPrice = 8
`,
    otherGiven: `let guests = 2
let pizzaPrice = 10
`,
    jobs: [
        {
            say: 'The party needs 3 pizzas. Make a box `pizzas` that holds 3.',
            variable: 'pizzas',
            equals: '3',
            otherEquals: '3',
            hint: 'A box is made with `let`, then its name, then `=` and the value.',
            how: 'let pizzas = 3',
        },
        {
            say: 'Work out what the pizzas cost together, in a box `cost`. With these numbers it ends as 24.',
            variable: 'cost',
            equals: '24',
            otherEquals: '30',
            hint: 'Multiply two boxes with `*`. Use the names of the boxes, not the numbers in them.',
            how: `let pizzas = 3
let cost = pizzaPrice * pizzas`,
        },
        {
            say: 'The friends split the bill. Put what each one pays in a box `share`. It ends as 8.',
            variable: 'share',
            equals: '8',
            otherEquals: '15',
            hint: 'Divide with `/`: the cost by the number of guests.',
            how: `let pizzas = 3
let cost = pizzaPrice * pizzas
let share = cost / guests`,
        },
        {
            say: 'Make a text for the group chat in a box `note`. It ends as "Each pays 8".',
            variable: 'note',
            equals: '"Each pays 8"',
            otherEquals: '"Each pays 15"',
            hint: 'A text in quotes and a box can be put together with `+`.',
            how: `let pizzas = 3
let cost = pizzaPrice * pizzas
let share = cost / guests
let note = "Each pays " + share`,
        },
    ],
    learned: 'A program works its answers out from its boxes. Change a number at the top, and every line below it gives a new answer.',
}

export const CHOICES_PROJECT: Project = {
    id: 'project-choices',
    title: 'The cinema ticket',
    task: 'A cinema sells tickets. The price depends on your age and on the hour. Write the program that works out what you pay and where you sit.',
    given: `let age = 15
let hour = 21
`,
    otherGiven: `let age = 8
let hour = 14
`,
    jobs: [
        {
            say: 'A ticket costs 12. Children under 12 pay only 6. Make a box `price` that holds the right price for `age`. Here it ends as 12.',
            variable: 'price',
            equals: '12',
            otherEquals: '6',
            hint: 'Start with `let price = 12`. Then an `if` asks whether `age` is below 12, and its block puts 6 in `price`.',
            how: `let price = 12
if (age < 12) {
  price = 6
}`,
        },
        {
            say: 'A show that starts at 20 or later is a late show. Make a box `late` that holds true for a late show, and false for any other. Here it ends as true.',
            variable: 'late',
            equals: 'true',
            otherEquals: 'false',
            hint: 'A question like `hour >= 20` gives true or false. Its answer can go straight into a box.',
            how: `let price = 12
if (age < 12) {
  price = 6
}
let late = hour >= 20`,
        },
        {
            say: 'A late show costs 2 more. Make a box `total` that holds `price`, plus 2 when the show is late. Here it ends as 14.',
            variable: 'total',
            equals: '14',
            otherEquals: '6',
            hint: 'Start with `let total = price`. A box that holds true or false can stand alone in the round brackets: `if (late) {`.',
            how: `let price = 12
if (age < 12) {
  price = 6
}
let late = hour >= 20
let total = price
if (late) {
  total = total + 2
}`,
        },
        {
            say: 'Pick the seat. Make a box `seat` that holds "front" when `total` is below 8, "middle" when it is below 14, and "back" in every other case. Here it ends as "back".',
            variable: 'seat',
            equals: '"back"',
            otherEquals: '"front"',
            hint: 'Three ways need a chain: `if`, then `else if`, then `else`. The first question that gets a yes wins.',
            how: `let price = 12
if (age < 12) {
  price = 6
}
let late = hour >= 20
let total = price
if (late) {
  total = total + 2
}
let seat = "back"
if (total < 8) {
  seat = "front"
} else if (total < 14) {
  seat = "middle"
}`,
        },
    ],
    learned: 'One decision can build on another. A program asks a question, keeps the answer in a box, and asks the next question with it.',
}

export const FLOW_PROJECT: Project = {
    id: 'project-flow',
    title: 'Saving up',
    task: 'You save the same number of coins every week, until you have enough for a game. Write the program that counts the weeks.',
    given: `let goal = 50
let weekly = 8
`,
    otherGiven: `let goal = 24
let weekly = 6
`,
    jobs: [
        {
            say: 'Make a box `saved` that starts at 0. With a loop, add `weekly` to it again and again, until `saved` is not below `goal` any more. With these numbers it ends as 56.',
            variable: 'saved',
            equals: '56',
            otherEquals: '24',
            hint: 'A `while` loop repeats as long as its question is true. Here the question is whether `saved` is still below `goal`.',
            how: `let saved = 0
while (saved < goal) {
  saved = saved + weekly
}`,
        },
        {
            say: 'Count the weeks it takes, in a box `weeks`. It ends as 7.',
            variable: 'weeks',
            equals: '7',
            otherEquals: '4',
            hint: 'Make the box `weeks` with 0 above the loop. Inside the loop, add 1 to it in every round.',
            how: `let saved = 0
let weeks = 0
while (saved < goal) {
  saved = saved + weekly
  weeks = weeks + 1
}`,
        },
        {
            say: 'Is there money left for sweets? Make a box `treat` that holds true when `saved` is greater than `goal`, and false when it is not. Here it ends as true.',
            variable: 'treat',
            equals: 'true',
            otherEquals: 'false',
            hint: 'A question like `saved > goal` gives true or false. Its answer can go straight into a box.',
            how: `let saved = 0
let weeks = 0
while (saved < goal) {
  saved = saved + weekly
  weeks = weeks + 1
}
let treat = saved > goal`,
        },
    ],
    learned: 'A loop can count its own rounds. And the answer of a question is a value like any other: it fits in a box.',
}

export const FUNCTIONS_PROJECT: Project = {
    id: 'project-functions',
    title: 'Paint the room',
    task: 'A wall and a square floor get new paint. Write one function that works out a size, and use it for both.',
    given: `let width = 4
let height = 3
`,
    otherGiven: `let width = 5
let height = 2
`,
    jobs: [
        {
            say: 'Write a function `area` that takes two numbers and gives back the first times the second. Call it with `width` and `height`, and keep the answer in a box `wall`. It ends as 12.',
            variable: 'wall',
            equals: '12',
            otherEquals: '10',
            hint: 'A function starts with `function`, its name and its inputs in round brackets. It hands its answer back with `return`.',
            how: `function area(a, b) {
  return a * b
}
let wall = area(width, height)`,
            needs: { pattern: 'function\\s+area\\s*\\(', say: 'Job 1 asks for a function with the name `area`. The box `wall` gets what a call of it gives back.' },
        },
        {
            say: 'The floor is a square: `width` long on each side. Call the same function for it, and keep the answer in a box `floor`. It ends as 16.',
            variable: 'floor',
            equals: '16',
            otherEquals: '25',
            hint: 'Call `area` once more. The same box can be both inputs.',
            how: `function area(a, b) {
  return a * b
}
let wall = area(width, height)
let floor = area(width, width)`,
        },
        {
            say: 'Paint costs 2 for each square. Put the price for the wall and the floor together in a box `price`. It ends as 56.',
            variable: 'price',
            equals: '56',
            otherEquals: '70',
            hint: 'Add the two boxes first, inside round brackets. Then multiply by 2.',
            how: `function area(a, b) {
  return a * b
}
let wall = area(width, height)
let floor = area(width, width)
let price = (wall + floor) * 2`,
        },
    ],
    learned: 'Write a function once, and call it as often as you like with other inputs. That keeps a program short.',
}

export const DATA_PROJECT: Project = {
    id: 'project-data',
    title: 'The price list',
    task: 'A shop keeps its prices in a list. Write the program that counts them, adds them up and finds the lowest one.',
    given: `let prices = [4, 10, 6]
`,
    otherGiven: `let prices = [7, 2, 9, 1]
`,
    jobs: [
        {
            say: 'Put the number of prices in a box `count`. It ends as 3.',
            variable: 'count',
            equals: '3',
            otherEquals: '4',
            hint: 'A list knows how many items it has: read its `length`.',
            how: 'let count = prices.length',
        },
        {
            say: 'Add up all the prices with a loop, in a box `sum`. It ends as 20.',
            variable: 'sum',
            equals: '20',
            otherEquals: '19',
            hint: 'Make the box `sum` with 0. A `for` loop with `of` visits every price: add each one to `sum`.',
            how: `let count = prices.length
let sum = 0
for (let price of prices) {
  sum = sum + price
}`,
        },
        {
            say: 'Find the lowest price, in a box `cheapest`. It ends as 4.',
            variable: 'cheapest',
            equals: '4',
            otherEquals: '1',
            hint: 'Take the first price as your best guess so far. In a loop, swap it when a price is smaller.',
            how: `let count = prices.length
let sum = 0
for (let price of prices) {
  sum = sum + price
}
let cheapest = prices[0]
for (let price of prices) {
  if (price < cheapest) {
    cheapest = price
  }
}`,
        },
    ],
    learned: 'Code that reads the length and the items of a list works for a list of any size. That is why the numbers are not typed in.',
}

export const OBJECTS_PROJECT: Project = {
    id: 'project-objects',
    title: 'The pet show',
    task: 'Two pets are in a show. Write the program that finds the older one, gives it a birthday, and makes its name card.',
    given: `let first = { name: "Rex", age: 7 }
let second = { name: "Mia", age: 2 }
`,
    otherGiven: `let first = { name: "Bo", age: 1 }
let second = { name: "Kit", age: 5 }
`,
    jobs: [
        {
            say: 'Add up the ages of the two pets in a box `total`. It ends as 9.',
            variable: 'total',
            equals: '9',
            otherEquals: '6',
            hint: 'Read a detail with a dot: `first.age`.',
            how: 'let total = first.age + second.age',
        },
        {
            say: 'Find the older pet. Make a box `older` that holds the object of the pet with the higher age. Then put its name in a box `winner`. Here it ends as "Rex".',
            variable: 'winner',
            equals: '"Rex"',
            otherEquals: '"Kit"',
            hint: 'Start with `let older = first`. An `if` compares the two ages, and its block puts `second` in `older`. No copy is made: `older` is a second name for one of the pets.',
            how: `let total = first.age + second.age
let older = first
if (second.age > first.age) {
  older = second
}
let winner = older.name`,
        },
        {
            say: 'The older pet has a birthday. Add 1 to its age through `older`. Then put `first.age` in a box `now`. Here it ends as 8.',
            variable: 'now',
            equals: '8',
            otherEquals: '1',
            hint: '`older.age = older.age + 1` changes the object that `older` points at. Do not write `first` there: with other pets, the older one can be the second.',
            how: `let total = first.age + second.age
let older = first
if (second.age > first.age) {
  older = second
}
let winner = older.name
older.age = older.age + 1
let now = first.age`,
        },
        {
            say: 'Make the name card: an object `card` with a detail `text` that holds `winner`, and a method `shout` that adds "!" to the text. Call `card.shout()` and put `card.text` in a box `sign`. Here it ends as "Rex!".',
            variable: 'sign',
            equals: '"Rex!"',
            otherEquals: '"Kit!"',
            hint: 'Write the method inside the braces of the object, like `shout() { }`. Inside the method, the object is `this`, so its text is `this.text`.',
            how: `let total = first.age + second.age
let older = first
if (second.age > first.age) {
  older = second
}
let winner = older.name
older.age = older.age + 1
let now = first.age
let card = {
  text: winner,
  shout() {
    this.text = this.text + "!"
  },
}
card.shout()
let sign = card.text`,
        },
    ],
    learned: 'An object keeps what belongs together in one place. A second name for an object lets a program pick one thing and change it.',
}

export const MODERN_PROJECT: Project = {
    id: 'project-modern',
    title: 'The test scores',
    task: 'A teacher keeps the scores of a test in a list. Write the program that finds the scores that pass, counts them, and gives everyone bonus points.',
    given: `const scores = [40, 75, 90, 55]
`,
    otherGiven: `const scores = [80, 20, 65, 60, 99]
`,
    jobs: [
        {
            say: 'A score of 60 or more passes. With `filter` and an arrow function, put the scores that pass in a box `passed`. It ends as [75, 90].',
            variable: 'passed',
            equals: '[75, 90]',
            otherEquals: '[80, 65, 60, 99]',
            hint: 'Write an arrow function that takes a score and says `true` when it is 60 or more: use `>=`. Then hand that function to `scores.filter`.',
            how: `const isPass = n => n >= 60
const passed = scores.filter(isPass)`,
            needs: { pattern: '\\.filter\\s*\\(', say: 'Job 1 asks for `filter`: hand it a function that says `true` for a score that passes.' },
        },
        {
            say: 'Count the scores that pass, in a box `count`. It ends as 2.',
            variable: 'count',
            equals: '2',
            otherEquals: '4',
            hint: 'The list `passed` knows how many items it has: read its `length`.',
            how: `const isPass = n => n >= 60
const passed = scores.filter(isPass)
const count = passed.length`,
        },
        {
            say: 'Everyone gets 5 bonus points. With `map`, make a list `bonus` with every score plus 5. It ends as [45, 80, 95, 60].',
            variable: 'bonus',
            equals: '[45, 80, 95, 60]',
            otherEquals: '[85, 25, 70, 65, 104]',
            hint: 'Write an arrow function that takes a score and gives the score plus 5. Then hand it to `scores.map`.',
            how: `const isPass = n => n >= 60
const passed = scores.filter(isPass)
const count = passed.length
const addFive = n => n + 5
const bonus = scores.map(addFive)`,
            needs: { pattern: '\\.map\\s*\\(', say: 'Job 3 asks for `map`: hand it a function that gives a score plus 5.' },
        },
    ],
    learned: '`filter` and `map` do the loop for you. You only write the small function that decides about one item, or changes it.',
}

export const DEEPER_PROJECT: Project = {
    id: 'project-deeper',
    title: 'The piggy bank',
    task: 'A piggy bank keeps its coins where nobody else can touch them. Write a function that makes such a bank.',
    given: `let gift = 5
`,
    otherGiven: `let gift = 3
`,
    jobs: [
        {
            say: 'Write a function `makeBank`. It makes a box `saved` with 0, and hands back a function that takes coins, adds them to `saved` and gives `saved` back. Make a bank, pay `gift` in, and keep the answer in a box `first`. It ends as 5.',
            variable: 'first',
            equals: '5',
            otherEquals: '3',
            hint: 'Think of the counter in the lesson on functions that remember: a function inside `makeBank` uses a box of `makeBank`, and `return` hands that function back.',
            how: `function makeBank() {
  let saved = 0
  function pay(coins) {
    saved = saved + coins
    return saved
  }
  return pay
}
let bank = makeBank()
let first = bank(gift)`,
            needs: { pattern: 'function\\s+makeBank\\s*\\(', say: 'Job 1 asks for a function with the name `makeBank`. The box `first` gets what a call of your bank gives back.' },
        },
        {
            say: 'Pay `gift` into the same bank once more, and keep the answer in a box `second`. It ends as 10: the bank remembered.',
            variable: 'second',
            equals: '10',
            otherEquals: '6',
            hint: 'Call the bank you have. A new bank would start at 0 again.',
            how: `function makeBank() {
  let saved = 0
  function pay(coins) {
    saved = saved + coins
    return saved
  }
  return pay
}
let bank = makeBank()
let first = bank(gift)
let second = bank(gift)`,
        },
        {
            say: 'Now make a second bank and pay `gift` in there, into a box `other`. It ends as 5: each bank keeps its own coins.',
            variable: 'other',
            equals: '5',
            otherEquals: '3',
            hint: 'Call `makeBank` once more and keep what it hands back in a new box. Then call that one.',
            how: `function makeBank() {
  let saved = 0
  function pay(coins) {
    saved = saved + coins
    return saved
  }
  return pay
}
let bank = makeBank()
let first = bank(gift)
let second = bank(gift)
let bank2 = makeBank()
let other = bank2(gift)`,
        },
    ],
    learned: 'Every call of `makeBank` makes a new kept box. A function carries the memory it was made in, and no other code can reach it.',
}

export const PROJECTS: Project[] = [VALUES_PROJECT, CHOICES_PROJECT, FLOW_PROJECT, FUNCTIONS_PROJECT, DATA_PROJECT, OBJECTS_PROJECT, MODERN_PROJECT, DEEPER_PROJECT]
