// Where a learner goes after the path. The lessons end at closures and recursion. JavaScript
// goes on, and the simulator can show much of it: these examples of the menu are the next
// topics, in an order a learner of the path is ready for. `why` can mark `code`.
export type NextTopic = {
    // an example of src/configs/examples.ts
    exampleId: string
    title: string
    why: string
}

export const NEXT_TOPICS: NextTopic[] = [
    { exampleId: 'try', title: 'Catch an error', why: 'An error does not have to stop the program. `try` and `catch` let it go on.' },
    { exampleId: 'class', title: 'Classes', why: 'A blueprint that makes many objects of one kind, each with its own details.' },
    { exampleId: 'lost-this', title: 'The word this', why: 'Inside a method, `this` is the object the method was called on. Not always: watch when.' },
    { exampleId: 'map-set', title: 'Map and Set', why: 'Two more ways to keep many values: one with keys, one that keeps each value once.' },
    { exampleId: 'promise', title: 'Values that come later', why: 'A promise stands for a value that is not there yet, like an answer from a server.' },
    { exampleId: 'async-await', title: 'Waiting with await', why: 'A function that pauses until a promise has its value, while other code goes on.' },
    { exampleId: 'event-loop', title: 'What runs first', why: 'Plain lines, promises and timers wait in queues. See who goes first.' },
]

// Free books and references to read on with, outside this site.
export type ReadOn = {
    title: string
    url: string
    why: string
}

export const READ_ON: ReadOn[] = [
    { title: 'MDN JavaScript Guide', url: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide', why: 'The place programmers look things up. Its guide goes through the language step by step.' },
    { title: 'The Modern JavaScript Tutorial', url: 'https://javascript.info/', why: 'A free book from the basics to the hard parts, with small tasks after every chapter.' },
    { title: 'Eloquent JavaScript', url: 'https://eloquentjavascript.net/', why: 'A free book that goes deeper, with projects to build.' },
]
