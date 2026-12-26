// What a first visit finds in the playground: a short program that shows values kept in
// memory, a bit of math and one function call. It is small enough to read without knowing code.
export const STARTER_CODE = `let apples = 3
let pears = 2
let fruit = apples + pears

function double(amount) {
  return amount * 2
}

let jam = double(fruit)
`

// The first change the playground asks a newcomer to make, after they watched the program run
// as it came: one number on the first line. `name` is the variable the invitation asks about.
const FIRST_LINE = STARTER_CODE.split('\n')[0]
export const STARTER_CHANGE = {
    from: '3',
    to: '10',
    line: 1,
    column: FIRST_LINE.indexOf('3') + 1,
    name: 'jam',
}

export const STARTER_FILE = 'src/main.js'

export const getStarterFiles = (): Record<string, string> => ({ [STARTER_FILE]: STARTER_CODE })

// Examples a beginner can read, easiest first. An empty editor offers them.
export const FIRST_EXAMPLES = ['if-statement', 'for-loop', 'fibonacci']
