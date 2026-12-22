import { LESSONS } from '@/lessons/lessons'
import { Lesson } from '@/lessons/types'

// The lessons talk in plain words: boxes, lists, details. Books, error messages and other
// programmers use other words for the same things. Each lesson ends with the few of them it
// has taught, so a learner can read on elsewhere. `means` can mark `code` and **key words**.
export type Word = {
    name: string
    means: string
}

// By the id of the lesson that teaches them. A word stands with the first lesson that shows it.
export const WORDS: Record<string, Word[]> = {
    variables: [
        { name: 'variable', means: 'A box with a name. It holds one value.' },
        { name: 'value', means: 'What a box holds: a number like `12`, a text like `"Sam"`.' },
        { name: 'assignment', means: 'Putting a value in a variable with `=`.' },
    ],
    math: [
        { name: 'operator', means: 'A sign that works something out: `+`, `-`, `*`, `/`.' },
        { name: 'expression', means: 'A piece of code that gives a value, like `price * count + 2`.' },
    ],
    text: [
        { name: 'string', means: 'A piece of text, written inside quotes.' },
        { name: 'concatenation', means: 'Gluing strings together with `+`.' },
        { name: 'property', means: 'A named fact about a value, read with a dot: `first.length`.' },
    ],
    copies: [
        { name: 'copy', means: '`spare = mine` puts a copy of the value in `spare`. The two boxes are not linked.' },
        { name: 'statement', means: 'One step of a program, mostly one line. The computer runs them from the top down.' },
    ],
    errors: [
        { name: 'error', means: 'The message the computer gives when it can\'t go on. The program stops there.' },
        { name: 'ReferenceError', means: 'The error for a name that no box has. Mostly a typing mistake.' },
        { name: 'bug', means: 'A mistake in a program. Finding and fixing one is called debugging.' },
    ],
    decisions: [
        { name: 'condition', means: 'The question in the round brackets of an `if`. Its answer is `true` or `false`.' },
        { name: 'block', means: 'The lines between `{` and `}`. They run together, or are skipped together.' },
        { name: 'comparison', means: 'Code that compares two values, like `temperature > 25`.' },
    ],
    logic: [
        { name: 'boolean', means: 'A yes-or-no value: `true` or `false`.' },
        { name: 'logical operator', means: '`&&` (and) and `||` (or): they join two booleans into one.' },
        { name: 'strict equality', means: '`===` asks: are these two values the same?' },
    ],
    chains: [
        { name: 'branch', means: 'One of the ways a program can go, like one block of an `if`.' },
        { name: 'control flow', means: 'The order in which the lines of a program run.' },
    ],
    loops: [
        { name: 'loop', means: 'Code that runs again and again.' },
        { name: 'iteration', means: 'One round of a loop.' },
        { name: 'counter', means: 'A variable that counts the rounds, like `i`.' },
        { name: 'increment', means: 'Adding 1 to a variable: `i++`.' },
    ],
    remainder: [
        { name: 'remainder', means: 'What is left over after a division: `17 % 5` is 2.' },
        { name: 'modulo', means: 'The name programmers use for the sign `%`.' },
        { name: 'even and odd', means: 'An even number leaves 0 when divided by 2. An odd number leaves 1.' },
    ],
    break: [
        { name: 'break', means: 'A word that ends a loop at once, from inside the loop.' },
        { name: 'early exit', means: 'Leaving a loop before its test turns false.' },
        { name: 'linear search', means: 'Trying the candidates one by one until one fits.' },
    ],
    while: [
        { name: 'while loop', means: 'A loop with only a test. It runs as long as the test is true.' },
        { name: 'infinite loop', means: 'A loop whose test never turns false. It never ends by itself.' },
    ],
    functions: [
        { name: 'function', means: 'A recipe with a name: code you write once and run as often as you like.' },
        { name: 'call', means: 'Running a function: its name, then round brackets, like `double(4)`.' },
        { name: 'parameter', means: 'The box in the brackets of a function, like `n`. Each call fills it.' },
        { name: 'argument', means: 'The value a call hands over, like the `4` in `double(4)`.' },
    ],
    inputs: [
        { name: 'positional', means: 'Matched by place, not by name: the first value of a call goes to the first parameter.' },
        { name: 'signature', means: 'The name of a function with its parameters: `fullName(first, last)`.' },
    ],
    helpers: [
        { name: 'caller', means: 'The code that called a function. The answer goes back to it.' },
        { name: 'helper function', means: 'A small function that other functions call for a part of their work.' },
        { name: 'stack frame', means: 'The card of one call: its boxes, and the place where it waits.' },
    ],
    scope: [
        { name: 'return value', means: 'The answer a call gives back with `return`.' },
        { name: 'local variable', means: 'A variable made inside a function. It belongs to one call.' },
        { name: 'scope', means: 'The part of a program where a variable can be read.' },
        { name: 'call stack', means: 'The cards of all calls that are not done yet, the newest on top.' },
    ],
    lists: [
        { name: 'array', means: 'A list of values in order, written inside `[ ]`.' },
        { name: 'element', means: 'One item of an array.' },
        { name: 'index', means: 'The place of an element, counted from 0: `scores[0]` is the first one.' },
        { name: 'method', means: 'A function that belongs to a value, called with a dot: `scores.push(8)`.' },
    ],
    each: [
        { name: 'for...of loop', means: 'A loop that visits every element of an array, one in each round.' },
        { name: 'accumulator', means: 'A variable that collects a result over the rounds, like `total`.' },
    ],
    strings: [
        { name: 'immutable', means: 'Not able to change. Every string is immutable: a method gives back a new one.' },
        { name: 'substring', means: 'A piece of a string, like "cup" in "teacup".' },
    ],
    objects: [
        { name: 'object', means: 'A thing with details, written inside `{ }`.' },
        { name: 'key', means: 'The name of a detail, like `age`. With its value it makes a property.' },
        { name: 'reference', means: 'The link from a variable to an object. Two variables can lead to the same object.' },
    ],
    records: [
        { name: 'dot notation', means: 'Reading a property with a dot: `pet.age`.' },
        { name: 'nested', means: 'One thing inside another: an object in an array, an `if` in a loop.' },
    ],
    methods: [
        { name: 'this', means: 'Inside a method: the object the method was called on.' },
        { name: 'receiver', means: 'The object before the dot in a method call: `jar` in `jar.add(3)`.' },
        { name: 'method shorthand', means: 'Writing a method in an object without the word `function`: `add(n) { }`.' },
    ],
    nothing: [
        { name: 'undefined', means: 'The value for "nothing there": a property that is missing, a function without `return`.' },
        { name: 'TypeError', means: 'The error for using a value in a way it can\'t be used, like reading a property of `undefined`.' },
    ],
    const: [
        { name: 'constant', means: 'A variable made with `const`. It keeps its first value for good.' },
        { name: 'declaration', means: 'The line that makes a variable, with `let` or `const`.' },
        { name: 'mutation', means: 'Changing an array or an object itself, like `cart.push(\'cup\')`. `const` does not stop that.' },
    ],
    templates: [
        { name: 'template literal', means: 'A text between backticks that can have holes.' },
        { name: 'placeholder', means: 'A hole in a template literal: `${name}`.' },
        { name: 'interpolation', means: 'Filling the placeholders with values.' },
    ],
    arrows: [
        { name: 'arrow function', means: 'The short way to write a function: `n => n * 3`.' },
        { name: 'implicit return', means: 'An arrow function without `{ }` gives back its value without the word `return`.' },
    ],
    map: [
        { name: 'callback', means: 'A function you hand to another function, which calls it for you.' },
        { name: 'map', means: 'Makes a new array: every element, changed by the callback.' },
        { name: 'filter', means: 'Makes a new array: only the elements the callback says `true` to.' },
    ],
    catch: [
        { name: 'exception', means: 'An error that happens while a program runs.' },
        { name: 'try...catch', means: 'Two blocks: one with code that can fail, one that runs when it did.' },
        { name: 'error handling', means: 'Catching an error and saying what to do then, so the program can go on.' },
    ],
    closures: [
        { name: 'closure', means: 'A function together with the variables it remembers from the call that made it.' },
        { name: 'state', means: 'What a program remembers between calls, like `count`.' },
    ],
    recursion: [
        { name: 'recursion', means: 'A function that calls itself.' },
        { name: 'base case', means: 'The case that gives an answer without one more call. It ends the recursion.' },
        { name: 'recursive call', means: 'The call a function makes to itself, with a smaller job.' },
    ],
}

export const getWords = (lessonId: string): Word[] => WORDS[lessonId] ?? []

export type TaughtWord = Word & { lesson: Lesson, lessonNumber: number }

// Every word, in the order of the path, with the lesson that teaches it.
export const ALL_WORDS: TaughtWord[] = LESSONS.flatMap((lesson, index) => getWords(lesson.id).map(word => ({ ...word, lesson, lessonNumber: index + 1 })))

// The words that have `text` in their name or in what they mean. All of them for no text.
export const findWords = (text: string): TaughtWord[] => {
    const wanted = text.trim().toLowerCase()
    if (wanted === '') return ALL_WORDS
    // a word that starts with the text comes before one that only holds it
    const byName = ALL_WORDS.filter(word => word.name.toLowerCase().includes(wanted))
    const starts = byName.filter(word => word.name.toLowerCase().startsWith(wanted))
    const holds = byName.filter(word => !starts.includes(word))
    const byMeaning = ALL_WORDS.filter(word => !byName.includes(word) && word.means.toLowerCase().includes(wanted))
    return [...starts, ...holds, ...byMeaning]
}
