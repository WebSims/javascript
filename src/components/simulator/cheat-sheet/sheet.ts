import { say, type Level, type Words } from '@/lib/level'

// The map of the cheat sheet, after the owner's printed one: Data, Expressions and Statements,
// each cut into bands (Read, Write, New...), and in every band the kinds of code with their
// shape. An id is the path to a kind, like 'exp-read-var'; the parts of the code carry the same
// ids (code-view/kinds.ts), which links the two.

export type SheetEntry = {
    id: string
    // the id of the parts it lights up. Its own, but for a kind that has its place elsewhere: an
    // array is data, and the code that makes one is an expression.
    partId: string
    // a name of a word or three, for the button
    label: Words
    // the shape of the code, in one line. A blank stands in « », like `return «exp»`.
    pattern: string
    // what it does, in one sentence
    about: Words
    // a small piece of real code; a note has none
    example?: string
}

export type Band = {
    id: string
    // a scrap of code that stands for the band where only its name fits
    mark: string
    title: Words
    // it explains how values behave and stands for no part of the code
    isNote: boolean
    entries: SheetEntry[]
}

export type SheetGroup = {
    id: 'data' | 'exp' | 'st'
    title: Words
    bands: Band[]
}

type Row = [name: string, label: Words, pattern: string, about: Words, example?: string, partId?: string]

const toEntries = (bandId: string, rows: Row[]): SheetEntry[] =>
    rows.map(([name, label, pattern, about, example, partId]) => {
        const id = `${bandId}-${name}`
        return { id, partId: partId ?? id, label, pattern, about, example }
    })

const band = (id: string, mark: string, title: Words, rows: Row[]): Band =>
    ({ id, mark, title, isNote: false, entries: toEntries(id, rows) })

const note = (id: string, mark: string, title: Words, rows: Row[]): Band =>
    ({ id, mark, title, isNote: true, entries: toEntries(id, rows) })

export const SHEET: SheetGroup[] = [
    {
        id: 'data',
        title: say('Data', 'Data'),
        bands: [
            band('data-value', '42', say('Simple values', 'By value'), [
                ['boolean', say('True or false', 'Boolean'), 'true  false', say('An answer to a yes or no question.', 'One of the two logical values.'), 'true'],
                ['number', say('Number'), '42  -1.5', say('A number, whole or with a point.', 'A 64-bit floating point number.'), '42'],
                ['string', say('Text', 'String'), '"text"  `text`', say('Letters between quotes.', 'An immutable sequence of characters.'), '"hello"'],
                ['undefined', say('No value yet', 'undefined'), 'undefined', say('What a variable holds before it gets a value.', 'The value of anything not assigned.'), 'undefined'],
                ['null', say('Empty on purpose', 'null'), 'null', say('Someone chose to leave it empty.', 'An intentional absence of any object.'), 'null'],
            ]),
            band('data-ref', '{}', say('Bigger things', 'By reference'), [
                ['function', say('Function'), '() => {}', say('Code kept as a value. A variable holds a link to it.', 'A callable object. Variables hold a reference to it.'), '(a) => a * 2', 'exp-new-func'],
                ['object', say('Object'), '{}', say('Values with names. A variable holds a link to it.', 'Keyed properties on the heap. Variables hold a reference.'), '{ name: "Ada" }', 'exp-new-object'],
                ['array', say('List', 'Array'), '[]', say('Values in a row. A variable holds a link to it.', 'An indexed object on the heap. Variables hold a reference.'), '[1, 2, 3]', 'exp-new-array'],
            ]),
            note('data-tobool', '!!', say('Turned into true or false', 'To boolean'), [
                ['falsy', say('Acts as false', 'Falsy'), 'false 0 "" undefined null NaN', say('A test takes these values as false.', 'These values coerce to false.')],
                ['truthy', say('Acts as true', 'Truthy'), '-1 "false" [] {} «func»', say('A test takes every other value as true.', 'Everything that is not falsy coerces to true.')],
            ]),
            note('data-tostring', '""', say('Turned into text', 'To string'), [
                ['value', say('Simple value', 'Primitive'), '1 → "1"', say('A value joined to a text becomes text.', 'A primitive becomes its literal text.')],
                ['array', say('List', 'Array'), '[1,2,3] → "1,2,3"', say('A list becomes its items with commas between.', 'An array joins its items with commas.')],
                ['object', say('Object'), '{age: 1} → "[object Object]"', say('An object does not show what is in it.', 'A plain object gives its default tag.')],
            ]),
            note('data-tonumber', '0', say('Turned into a number', 'To number'), [
                ['numeric', say('Number as text', 'Numeric string'), '"-44.5" → -44.5', say('Text that reads as a number becomes that number.', 'A numeric string parses to its number.')],
                ['other', say('Other text', 'Other string'), '"1x" → NaN', say('Other text becomes NaN: not a number.', 'Any other string gives NaN.')],
            ]),
        ],
    },
    {
        id: 'exp',
        title: say('Values', 'Expressions'),
        bands: [
            band('exp-read', 'x', say('Read', 'Read from memory'), [
                ['var', say('A variable', 'Variable'), '«name»', say('Gives the value the variable holds.', 'Resolves a name in the nearest scope. this works the same way.'), 'count'],
                ['static', say('Part of an object', 'Property, static key'), '«exp_obj».«keyName»', say('Gives the value with that name in the object.', 'Reads a property by a key written in the code.'), 'user.name'],
                ['dynamic', say('Item of a list', 'Property, dynamic key'), '«exp_arr»[«exp_n»]', say('Gives the item at that place, or with that worked-out name.', 'Reads a property or an index by an evaluated key.'), 'list[0]'],
            ]),
            band('exp-write', '=', say('Change', 'Write to memory'), [
                ['assign', say('Put a value in', 'Assign'), '«mem» = «exp»', say('Puts a new value in place of the old one.', 'Stores the value of the right side in the left side.'), 'count = 5'],
                ['short', say('Change by some', 'Update shorthand'), '«mem» += «exp»', say('Works with the old value and keeps the answer.', 'Applies an operator to the old value and stores the result.'), 'total += price'],
                ['update', say('One more or less', 'Update'), '«mem»++  «mem»--', say('Adds one, or takes one away.', 'Increments or decrements in place.'), 'count++'],
            ]),
            band('exp-call', 'f()', say('Run a function', 'Function call'), [
                ['func', say('Call'), '«exp_func»(«args»)', say('Runs the function and gives back its answer.', 'Pushes a frame on the call stack; gives its return value.'), 'add(2, 3)'],
                ['iife', say('Make and call', 'IIFE'), '(() => {})()', say('Makes a function and runs it right away.', 'Immediately invoked function expression.'), '(() => 42)()'],
            ]),
            band('exp-num', '+', say('Numbers and text', 'Numbers & strings'), [
                ['math', say('Math', 'Arithmetic'), '«exp_n» + «exp_n»', say('Works out a number: + - * / % **', 'Works on two numbers: + - * / % ** and bitwise.'), 'a * b'],
                ['negate', say('Minus', 'Negate'), '-«exp_n»', say('Turns the sign of a number around.', 'Flips the sign of a number.'), '-price'],
                ['plus', say('Into a number', 'To number'), '+«exp_s»', say('Turns a text into a number.', 'Converts its operand to a number.'), '+"42"'],
                ['join', say('Join text', 'Concatenation'), '«exp_s» + «exp»', say('Puts two texts together into one.', 'Joins strings; the other side converts to a string.'), '"Hi " + name'],
            ]),
            band('exp-logic', '?', say('True or false', 'Booleans & logic'), [
                ['compare', say('Compare', 'Comparison'), '«exp» === «exp»', say('Answers true or false: === !== < > <= >=', 'Compares two values: === !== == != < > <= >='), 'age >= 18'],
                ['andor', say('And, or', 'Logical'), '«exp_b» && «exp_b»', say('Joins two tests: && is and, || is or.', 'Short-circuits: && || ??'), 'isOpen && hasKey'],
                ['not', say('Not'), '!«exp_b»', say('Turns true into false, and false into true.', 'Negates the truthiness of its operand.'), '!done'],
                ['pick', say('Pick one of two', 'Conditional (ternary)'), '«exp_b» ? «exp» : «exp»', say('Gives the first value when the test is true, or else the second.', 'Evaluates one of two expressions by a test.'), 'ok ? "yes" : "no"'],
            ]),
            note('exp-order', '( )', say('What comes first', 'Reordering'), [
                ['parens', say('Brackets first', 'Grouping'), '«exp» * ( «exp» + «exp» )', say('The part in ( ) is worked out first.', 'Parentheses override operator precedence.'), '2 * (3 + 4)'],
            ]),
            band('exp-new', 'new', say('Make new', 'New by reference'), [
                ['object', say('Object'), '{ «key»: «exp» }', say('Makes a new object with these values.', 'Allocates an object on the heap.'), '{ name: "Ada" }'],
                ['array', say('List', 'Array'), '[«exp», «exp»]', say('Makes a new list with these items.', 'Allocates an array on the heap.'), '[1, 2, 3]'],
                ['constructed', say('From a class', 'Constructed object'), 'new «Class»(«args»)', say('Makes a new object the way the class says.', 'Runs a constructor on a fresh object.'), 'new Date()'],
                ['func-arrow', say('Short function', 'Arrow function'), '(«args») => «exp»', say('Makes a function in a short way.', 'A function expression with lexical this.'), '(a) => a * 2'],
                ['func-classic', say('Function', 'Function expression'), 'function () {}', say('Makes a function with no name of its own.', 'A function value, a closure over its scope.'), 'function () { }'],
            ]),
            band('exp-oop', 'in', say('Ask about objects', 'OOP'), [
                ['typeof', say('Which kind', 'Get type'), 'typeof «exp»', say('Gives the kind of a value, as text.', 'Gives the type of its operand as a string.'), 'typeof age'],
                ['in', say('Has this name', 'Check key exists'), '«exp_s» in «exp_obj»', say('Is there a value with this name in the object?', 'Tests for a key, along the prototype chain.'), '"name" in user'],
                ['instanceof', say('Made by a class', 'Check instance'), '«exp» instanceof «Class»', say('Was the object made by this class?', 'Tests the prototype chain of an object.'), 'pet instanceof Cat'],
                ['spread', say('Unpack', 'Spread'), '...«exp»', say('Takes every item out, one by one.', 'Expands an iterable or an object in place.'), '[...list]'],
                ['delete', say('Take out', 'Delete property'), 'delete «exp_obj».«keyName»', say('Takes a value out of an object.', 'Removes a property from an object.'), 'delete user.age'],
            ]),
        ],
    },
    {
        id: 'st',
        title: say('Steps', 'Statements'),
        bands: [
            band('st-dec', 'let', say('Make a name', 'Declaration'), [
                ['var', say('Variable'), 'let «mem»', say('Makes a variable with no value yet.', 'Declares a scoped name; its value is undefined.'), 'let count'],
                ['assign', say('With a value', 'Variable & assign'), 'let «mem» = «exp»', say('Makes a variable and puts a value in it. const never changes.', 'Declares and initializes: let, const or var.'), 'let count = 0'],
                ['func', say('Function', 'Named function'), 'function «mem»() {}', say('Makes a function with a name, to call later.', 'Declares a function; hoisted with its body.'), 'function add(a, b) { }'],
                ['class', say('Class'), 'class «mem» {}', say('Makes a plan for objects of one kind.', 'Declares a constructor and its prototype.'), 'class Cat { }'],
            ]),
            band('st-exp', 'f()', say('Just do it', 'Expression only'), [
                ['call', say('Call a function', 'Useful: call'), '«exp_func»(«args»)', say('Runs a function for what it does.', 'A call, run for its side effects.'), 'console.log(1)'],
                ['write', say('Change a value', 'Useful: write'), '«mem» = «exp»', say('Changes what a variable or an object holds.', 'A write to memory.'), 'count = count + 1'],
                ['useless', say('No effect', 'Useless: other'), '«exp»', say('Works out a value that nobody keeps.', 'Any other expression; its value is dropped.'), '5 + 2'],
            ]),
            band('st-cond', 'if', say('Choose', 'Conditional'), [
                ['if', say('If'), 'if («exp_b») «statement»', say('Runs the step only when the test is true.', 'Runs the statement when the test is truthy.'), 'if (age > 17) { }'],
                ['else', say('If, or else', 'If else'), 'if («exp_b») … else …', say('Runs one step when the test is true, and the other when it is not.', 'Runs one of two statements by a test.'), 'if (ok) { } else { }'],
                ['switch', say('One of many', 'Switch'), 'switch («exp») { case … }', say('Goes to the case that has the same value.', 'Jumps to the case that is === the value.'), 'switch (color) { }'],
            ]),
            band('st-loop', 'for', say('Repeat', 'Loops'), [
                ['for', say('Count', 'For'), 'for (…; «exp_b»; …)', say('Repeats with a counter, while the test is true.', 'Init; test; update, around a body.'), 'for (let i = 0; i < 3; i++) { }'],
                ['of', say('Each item', 'For of'), 'for («mem» of «exp_arr»)', say('Goes over the items of a list, one by one.', 'Iterates the values of an iterable.'), 'for (const item of list) { }'],
                ['in', say('Each name', 'For in'), 'for («mem» in «exp_obj»)', say('Goes over the names in an object, one by one.', 'Iterates the enumerable keys of an object.'), 'for (const key in user) { }'],
                ['while', say('While'), 'while («exp_b»)', say('Checks first, then runs, again and again.', 'Tests before each round.'), 'while (count < 3) { }'],
                ['do', say('Run, then check', 'Do while'), 'do … while («exp_b»)', say('Runs once, then checks if it goes again.', 'Tests after each round.'), 'do { } while (count < 3)'],
                ['break', say('Leave the loop', 'Break'), 'break', say('Stops the loop and goes on after it.', 'Exits the nearest loop or switch.'), 'break'],
                ['continue', say('Next round', 'Continue'), 'continue', say('Skips the rest of this round.', 'Jumps to the next iteration.'), 'continue'],
            ]),
            band('st-end', 'return', say('Finish a function', 'Finish function'), [
                ['value', say('With an answer', 'Return value'), 'return «exp»', say('Ends the function and gives back a value.', 'Pops the frame with a value.'), 'return total'],
                ['empty', say('With no answer', 'Return undefined'), 'return', say('Ends the function and gives back nothing.', 'Pops the frame with undefined.'), 'return'],
                ['throw', say('With an error', 'Throw an error'), 'throw «exp»', say('Stops with an error, until something catches it.', 'Unwinds the call stack to the nearest catch.'), 'throw new Error("oops")'],
            ]),
            band('st-error', 'try', say('Catch errors', 'Errors'), [
                ['catch', say('Try and catch', 'Try catch'), 'try {} catch («mem») {}', say('Runs the first block; if it fails, runs the second.', 'Handles anything thrown in the try block.'), 'try { } catch (error) { }'],
                ['finally', say('And always', 'Finally'), 'try {} … finally {}', say('The last block runs, error or not.', 'Runs after try and catch, thrown or not.'), 'try { } catch (error) { } finally { }'],
            ]),
        ],
    },
]

// The groups' entries that stand for parts of the code.
export const getKinds = (group: SheetGroup): SheetEntry[] =>
    group.bands.filter(item => !item.isNote).flatMap(item => item.entries)

// What fits a blank, in the words of a beginner. An advanced learner reads the blank as the
// printed sheet names it: `exp_b` is an expression that gives a boolean.
const BLANKS: Record<string, string> = {
    exp: 'value',
    exp_b: 'test',
    exp_n: 'number',
    exp_s: 'text',
    exp_obj: 'object',
    exp_arr: 'list',
    exp_func: 'name',
    func: 'function',
    mem: 'name',
    name: 'name',
    key: 'name',
    keyName: 'name',
    args: 'values',
    statement: 'step',
    Class: 'Class',
}

// What a blank takes, which gives it its color: a value, a name in memory, or a step.
export type BlankSort = 'value' | 'name' | 'step'

const NAMES = ['mem', 'name', 'key', 'keyName', 'Class']

export type Piece = { text: string, blank?: BlankSort }

// The shape of a kind, cut into code and blanks.
export const readPattern = (pattern: string, level: Level): Piece[] =>
    pattern.split(/(«\w+»)/).filter(Boolean).map(text => {
        if (!text.startsWith('«')) return { text }
        const name = text.slice(1, -1)
        return {
            text: level === 'advanced' ? name : BLANKS[name],
            blank: name === 'statement' ? 'step' : NAMES.includes(name) ? 'name' : 'value',
        }
    })

// How the map is drawn: every kind with its name and its shape, the shapes alone, or the bands as
// tiles that open.
export type Look = 'names' | 'shapes' | 'tiles'

export type Way = {
    look: Look
    // how many columns each group has
    columns: Record<SheetGroup['id'], number>
    // smaller letters
    isSmall: boolean
    // rows closer together
    isSnug: boolean
}

const WIDE = { data: 2, exp: 3, st: 2 }
const WIDEST = { data: 2, exp: 3, st: 3 }
const NARROW = { data: 1, exp: 2, st: 2 }

export const TILES: Way = { look: 'tiles', columns: { data: 5, exp: 4, st: 3 }, isSmall: false, isSnug: false }

// The ways to draw the whole map, the best first. The names go only when nothing else makes it
// fit, and the tiles are for the smallest pages.
export const WAYS: Way[] = [
    { look: 'names', columns: WIDE, isSmall: false, isSnug: false },
    { look: 'names', columns: WIDEST, isSmall: false, isSnug: false },
    { look: 'names', columns: WIDE, isSmall: true, isSnug: false },
    { look: 'names', columns: WIDE, isSmall: true, isSnug: true },
    { look: 'names', columns: NARROW, isSmall: false, isSnug: false },
    { look: 'names', columns: NARROW, isSmall: true, isSnug: true },
    { look: 'shapes', columns: WIDE, isSmall: false, isSnug: false },
    { look: 'shapes', columns: WIDEST, isSmall: false, isSnug: false },
    { look: 'shapes', columns: WIDE, isSmall: true, isSnug: true },
    TILES,
]

// The rows a band takes: its name and its kinds.
const getHeight = (bands: Band[]) => bands.reduce((sum, item) => sum + 1 + item.entries.length, 0)

// Cuts the bands of a group into columns, in their order, so that the tallest is as short as it
// can be.
export const splitBands = (bands: Band[], count: number): Band[][] => {
    if (count <= 1 || bands.length <= 1) return [bands]
    const splits = bands.slice(1).map((_, index) => [bands.slice(0, index + 1), ...splitBands(bands.slice(index + 1), count - 1)])
    const getTallest = (columns: Band[][]) => Math.max(...columns.map(getHeight))
    return splits.reduce((best, split) => getTallest(split) < getTallest(best) ? split : best)
}
