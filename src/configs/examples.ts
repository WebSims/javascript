// The example programs of the menu. Their code is in src/examples/<id>/.
// The groups are in the order of the menu, and inside a group the easiest example comes first:
// a new example goes where a learner is ready for it, not at the end.
export const examplesCategories = [
    'basics',
    'functions',
    'classes',
    'advanced',
    'async',
] as const

export type ExampleCategory = (typeof examplesCategories)[number]

// What the menu calls each group.
export const CATEGORY_TITLES: Record<ExampleCategory, string> = {
    basics: 'Basics',
    functions: 'Functions',
    classes: 'Objects and classes',
    advanced: 'Going further',
    async: 'Code that waits',
}

export interface ExampleConfig {
    id: string
    title: string
    description: string
    category: ExampleCategory
    active: boolean
}

export const EXAMPLES_CONFIG: ExampleConfig[] = [
    {
        id: 'binary',
        title: 'Math and Logic',
        description: 'Math and true/false values, solved one piece at a time',
        category: 'basics',
        active: true
    },
    {
        id: 'if-statement',
        title: 'If Statements',
        description: 'Code that runs only when a condition is true, and what runs when it is not',
        category: 'basics',
        active: true
    },
    {
        id: 'for-loop',
        title: 'For Loop',
        description: 'A block of code that repeats while a counter goes up, and adds the counter to a total',
        category: 'basics',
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
        id: 'const-let',
        title: 'const Stays, let Changes',
        description: 'A let variable gets a new value. A const variable refuses one: the program stops with an error that says why',
        category: 'basics',
        active: true
    },
    {
        id: 'endless-loop',
        title: 'A Loop That Never Ends',
        description: 'A while loop whose test stays true, because nothing in it changes the variable. The simulator stops it and says why',
        category: 'basics',
        active: true
    },
    {
        id: 'ask-name',
        title: 'Ask and Answer',
        description: 'prompt asks for a text, confirm asks yes or no, alert shows a message: the boxes of the browser',
        category: 'basics',
        active: true
    },
    {
        id: 'console-tools',
        title: 'More Than console.log',
        description: 'A list as a table, lines kept together in a group, a counter and a check',
        category: 'basics',
        active: true
    },
    {
        id: 'function-call',
        title: 'Functions Calling Functions',
        description: 'A function that calls another function twice and adds up the two answers',
        category: 'functions',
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
        id: 'closure',
        title: 'Closure: a Counter',
        description: 'A function that remembers a variable after the call that made it has ended',
        category: 'functions',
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
        id: 'lost-this',
        title: 'this: Who Is It Here?',
        description: 'One method called on its object, then on its own: this is the object first, then the global object',
        category: 'functions',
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
        id: 'generator',
        title: 'Generator: a Countdown',
        description: 'A function that pauses at every yield and goes on when it is asked for the next value',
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
        id: 'property',
        title: 'Properties of an Object',
        description: 'Reading, changing and adding the values inside an object and a list',
        category: 'classes',
        active: true
    },
    {
        id: 'object',
        title: 'Object Relationships',
        description: 'Objects that point at each other, like a family tree',
        category: 'classes',
        active: true
    },
    {
        id: 'copies',
        title: 'Same Object or a Copy?',
        description: 'Two names for one object, a copy one level deep, a copy all the way down, and a frozen object',
        category: 'classes',
        active: true
    },
    {
        id: 'empty-places',
        title: 'Empty Places in an Array',
        description: 'A place that holds nothing: a skipped comma, a write far past the end, delete. The length counts it, forEach passes over it',
        category: 'classes',
        active: true
    },
    {
        id: 'frozen-object',
        title: 'Frozen Objects',
        description: 'An object that can no longer change after Object.freeze',
        category: 'classes',
        active: true
    },
    {
        id: 'map-set',
        title: 'Map and Set',
        description: 'A set keeps each value once, a map keeps a value for each key',
        category: 'classes',
        active: true
    },
    {
        id: 'class',
        title: 'Classes',
        description: 'A blueprint for objects with a method, and a child class that adds one more',
        category: 'classes',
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
        id: 'object-to-text',
        title: 'toString and valueOf',
        description: 'How an object turns itself into text for a template and into a number for +',
        category: 'classes',
        active: true
    },
    {
        id: 'try',
        title: 'Try and Catch',
        description: 'A function throws an error. The program catches it and goes on',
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
        id: 'wrapper-objects',
        title: 'Number or new Number?',
        description: 'new Number(5) makes an object around the number: typeof says "object", === says false, and new Boolean(false) counts as true',
        category: 'advanced',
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
        id: 'formats',
        title: 'Prices and Dates, Written Nicely',
        description: 'Intl writes a number as money, a date in words and a list with "and", the way a language does',
        category: 'advanced',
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
        id: 'json-text',
        title: 'JSON: Object to Text and Back',
        description: 'A function that leaves a secret out of the text, and one that turns a date back into a date',
        category: 'advanced',
        active: true
    },
    {
        id: 'promise',
        title: 'Promise: a Value That Comes Later',
        description: 'A promise that gets its value after two seconds, and the functions that wait for it',
        category: 'async',
        active: true
    },
    {
        id: 'async-await',
        title: 'Async and Await: Making Tea',
        description: 'A function that pauses at await until a promise has its value, while the other code goes on',
        category: 'async',
        active: true
    },
    {
        id: 'await-main',
        title: 'await in the Main Program',
        description: 'The main program itself pauses at an await, and a timer runs while it waits',
        category: 'async',
        active: true
    },
    {
        id: 'for-await',
        title: 'for await: Orders That Come Later',
        description: 'A loop that waits for each promise of an array in turn, also when a later one is ready first',
        category: 'async',
        active: true
    },
    {
        id: 'async-generator',
        title: 'Async Generator: Pages That Load One by One',
        description: 'A function that waits, hands over a page, and waits again, while a for await loop takes each page',
        category: 'async',
        active: true
    },
    {
        id: 'event-loop',
        title: 'Event Loop: What Runs First',
        description: 'Plain lines, a promise and a timer: see the order they run in, and the queues they wait in',
        category: 'async',
        active: true
    }
]

export const getExampleById = (id: string): ExampleConfig | undefined => {
    return EXAMPLES_CONFIG.find(example => example.id === id)
}

export type ExampleGroup = {
    category: ExampleCategory
    title: string
    examples: ExampleConfig[]
}

// The examples as the menu shows them: group after group, each in the order of the list above.
export const getExampleGroups = (): ExampleGroup[] => examplesCategories.map(category => ({
    category,
    title: CATEGORY_TITLES[category],
    examples: EXAMPLES_CONFIG.filter(example => example.category === category),
}))

// Where an example opens: in the run view when the learner is in the run view.
export const getExamplePath = (id: string, isRunning: boolean) => ({
    pathname: `/examples/${id}`,
    search: isRunning ? '?mode=run' : '',
})

// The example to go on with after a run: the one after this example in the menu, or the first
// one after the learner's own code. Null after the last example.
export const getNextExample = (id?: string): ExampleConfig | null => {
    const examples = getExampleGroups().flatMap(group => group.examples).filter(example => example.active)
    if (!id) return examples[0] ?? null
    const index = examples.findIndex(example => example.id === id)
    return index === -1 ? examples[0] ?? null : examples[index + 1] ?? null
}
