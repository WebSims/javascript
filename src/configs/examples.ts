// The example programs of the menu. Their code is in src/examples/<id>/.
export const examplesCategories = [
    'basics',
    'functions',
    'classes',
    'advanced'
] as const

export interface ExampleConfig {
    id: string
    title: string
    description: string
    category: (typeof examplesCategories)[number]
    active: boolean
} 

export const EXAMPLES_CONFIG: ExampleConfig[] = [
    {
        id: 'binary',
        title: 'Binary Operations',
        description: 'Math and true/false values, solved one piece at a time',
        category: 'basics',
        active: true
    },
    {
        id: 'fibonacci',
        title: 'Fibonacci',
        description: 'A function that calls itself to add up numbers',
        category: 'functions',
        active: true
    },
    {
        id: 'class',
        title: 'Class Definition',
        description: 'A blueprint for objects, with methods, getters and a child class',
        category: 'classes',
        active: false
    },
    {
        id: 'for-loop',
        title: 'For Loop',
        description: 'A block of code that repeats while a counter goes up',
        category: 'basics',
        active: true
    },
    {
        id: 'function-call',
        title: 'Function Execution',
        description: 'Functions that call each other, and what happens when one throws an error',
        category: 'functions',
        active: true
    },
    {
        id: 'property',
        title: 'Property Access',
        description: 'Reading and writing the values inside an object by name',
        category: 'advanced',
        active: true
    },
    {
        id: 'try',
        title: 'Try-Catch Blocks',
        description: 'Catching an error so the program can go on, and default values for parameters',
        category: 'advanced',
        active: true
    },
    {
        id: 'wtf',
        title: 'JavaScript WTF',
        description: 'Surprising answers when JavaScript turns one type of value into another',
        category: 'advanced',
        active: true
    },
    {
        id: 'if-statement',
        title: 'If Statements',
        description: 'Code that runs only when a condition is true',
        category: 'basics',
        active: true
    },
    {
        id: 'object',
        title: 'Object Relationships',
        description: 'Objects that point at each other, like a family tree',
        category: 'basics',
        active: true
    },
    {
        id: 'closure',
        title: 'Closure: a Counter',
        description: 'A function that remembers a variable after the call that made it has ended',
        category: 'functions',
        active: true
    },
    {
        id: 'generator',
        title: 'Generator: a Countdown',
        description: 'A function that pauses at every yield and goes on when it is asked for the next value',
        category: 'functions',
        active: true
    },
    {
        id: 'iterator',
        title: 'Iterator: a Range to Loop Over',
        description: 'An object that hands out its items one by one, so a loop, spread and destructuring can use it',
        category: 'advanced',
        active: true
    },
    {
        id: 'module-pattern',
        title: 'Module Pattern',
        description: 'A counter that keeps its number hidden inside a function',
        category: 'functions',
        active: true
    },
    {
        id: 'bubble-sort',
        title: 'Bubble Sort: Swap in Place',
        description: 'Two items of a list change places in one line, until the list is in order',
        category: 'basics',
        active: true
    },
    {
        id: 'copies',
        title: 'Same Object or a Copy?',
        description: 'Two names for one object, a copy one level deep, a copy all the way down, and a frozen object',
        category: 'basics',
        active: true
    },
    {
        id: 'bind',
        title: 'this and bind',
        description: 'A method taken off its object forgets who this is, and bind ties it back',
        category: 'functions',
        active: true
    },
    {
        id: 'tagged-template',
        title: 'Tagged Templates',
        description: 'A function that gets the pieces of a text and the values between them',
        category: 'functions',
        active: true
    },
    {
        id: 'regex',
        title: 'Regular Expressions',
        description: 'Patterns that find, check and replace parts of a text',
        category: 'advanced',
        active: true
    },
    {
        id: 'dates',
        title: 'Dates',
        description: 'Days between two dates, and a date that moves into the next month',
        category: 'advanced',
        active: true
    },
    {
        id: 'event-loop',
        title: 'Event Loop: What Runs First',
        description: 'Plain lines, a promise and a timer: see the order they run in, and the queues they wait in',
        category: 'advanced',
        active: true
    },
    {
        id: 'promise',
        title: 'Promise: a Value That Comes Later',
        description: 'A promise that gets its value after two seconds, and the functions that wait for it',
        category: 'advanced',
        active: true
    },
    {
        id: 'async-await',
        title: 'Async and Await: Making Tea',
        description: 'A function that pauses at await until a promise has its value, while the other code goes on',
        category: 'advanced',
        active: true
    },
    {
        id: 'getter-setter',
        title: 'Getters and Setters',
        description: 'A property that runs a function when you read it or give it a value',
        category: 'classes',
        active: true
    },
    {
        id: 'private-field',
        title: 'Private Fields',
        description: 'A value with a # that only the code inside its class can touch',
        category: 'classes',
        active: true
    },
    {
        id: 'map-set',
        title: 'Map and Set',
        description: 'A set keeps each value once, a map keeps a value for each key',
        category: 'advanced',
        active: true
    },
    {
        id: 'frozen-object',
        title: 'Frozen Objects',
        description: 'An object that can no longer change after Object.freeze',
        category: 'advanced',
        active: true
    }
]

export const getExampleById = (id: string): ExampleConfig | undefined => {
    return EXAMPLES_CONFIG.find(example => example.id === id)
}
