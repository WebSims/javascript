import type { Level } from '@/lib/level'
import type { RunTree } from '@/core/runTree'

// What the stage is given for each step: layers, memory, values that move and one sentence.

// What a value is, in JavaScript's own words. The stage draws every value by its type.
export type ValueType = 'number' | 'string' | 'boolean' | 'undefined' | 'null' | 'symbol' | 'function' | 'object' | 'array' | 'promise'

// A value as the stage shows it: its text, its type and, for an object, an array, a promise or
// a function of the program, which one it is.
export type Shown = {
    text: string
    type: ValueType
    ref?: number
    // For a function of the program: its own symbol, like Ω, which is also on its scroll (ScrollItem).
    mark?: string
    // For a function that was written in a scope that has ended: the number of the memory it
    // keeps alive there (see MemoryCell.kept). The function can still use those variables.
    keeps?: number
}

// One variable. It is 'empty' until the program puts its first value in.
export type MemoryCell = {
    name: string
    value: string
    type: ValueType | 'empty'
    ref?: number
    mark?: string
    keeps?: number
    changed: boolean
    read: boolean
    // Set, with `changed`, at the step that sets the variable up: a scope makes room for all its
    // names at once. The stage marks those names together, not each variable with its value.
    isMade?: true
    // Set while the line the card is on is the one that puts a value in this variable, like
    // `apples` for `let apples = 3` or `total = total + 1`: the box the line is about.
    isTarget?: true
    // Set at the step that changes the variable, when it held another value until then: that
    // value. The stage shows it crossed out beside the new one.
    was?: Shown
    // the id of the scope the variable lives in
    scope: number
    // Set on a variable made with `const`: it keeps its first value for good. The stage shows
    // a lock beside its name.
    locked?: true
    // Set on a variable that lives only inside a part of the code: what that part is, in a word
    // or two, like 'for loop', 'if' or 'block'.
    block?: string
    // Set on a variable that cannot be used for now: a variable of the same name, made in a
    // part of the code that runs now, stands in front of it. Says what that part is, like `block`.
    hiddenBy?: string
    // Set when that scope has ended and the variable lives on, because a function written
    // there can still use it (a closure). Kept scopes are numbered in the order they ended.
    kept?: number
}

// What stays of the memory of a call that is over, at one step: the variables of its scopes
// that a function could still use when they ended.
export type KeptMemory = {
    // every such variable as it is now. The ones still alive have `kept`.
    cells: MemoryCell[]
    // the names under which the program holds the functions that keep it alive, like 'counter'.
    // Empty when nothing can reach it any more.
    users: string[]
}

export type Sub = Shown & {
    range: [number, number]
}

// 'paused': a call that has stopped in the middle and can go on later, like a generator between
// two next() calls. It is not on the stack then (StepView.paused).
export type LayerStatus = 'running' | 'waiting' | 'returning' | 'paused' | 'done'

export type Layer = {
    id: number
    depth: number
    scopeIndex: number
    title: string
    // The function a call runs: this card is a running copy of its scroll.
    fn?: { ref: number, mark: string }
    // Set on the main program before it starts to run: until then there is only its scroll, and
    // no card that runs a copy of it.
    isScroll?: true
    codeRange: [number, number]
    subs: Sub[]
    // Values inside a part that has a value of its own by now. They show again while that
    // outer value is still on its way.
    covered: Sub[]
    focus: [number, number] | null
    line: string
    lineRange: [number, number] | null
    memory: MemoryCell[]
    // The code the computer passes over for now: the side of an if, or of a `? :`, that its test
    // did not pick. It stays until that if is finished.
    skipped?: [number, number][]
    // What the test of each if came to, once the code has gone on: where the test ends in the
    // code, and whether it was true. The step that works the test out shows its value instead.
    // `isPast` once that if is over: the mark stays, in a quiet look.
    answers?: { at: number, isYes: boolean, isPast?: boolean }[]
    // Where an error stopped the code of this card: the end of each such line. `isPast` once
    // the try that took the error is over.
    errors?: { at: number, isPast?: boolean }[]
    // The code that an if, a switch, a try or a loop that is over did not run. It stays faded
    // until that code starts again, in the next round of a loop around it.
    passed?: [number, number][]
    // The loops that are over: where each one starts in the code, and how many rounds it ran.
    endedLoops?: { at: number, rounds: number }[]
    // The loops that run now, the inner one last: where each one starts in the code, and which
    // round it is in. A loop that has not started a round yet is not listed.
    loops?: { at: number, round: number }[]
    status: LayerStatus
    waitingFor?: string
    result?: Shown
    // An error stopped the code of this call, and no catch of the call has taken it.
    failed?: boolean
    // Set on a call that is over while its memory lives on: who can still use it (KeptMemory.users).
    keptFor?: string[]
    // Set on a call of a function that was written in a call that is over: the ids of the calls
    // whose kept memory it can use.
    uses?: number[]
}

// A place that a value can fly from or to. On a layer: a part of its code, the same part on the
// line it is waiting on ('summary'), one of its variables, or the answer it gives back ('result').
// Or a row of an object.
export type Anchor =
    | { layerId: number, place: 'code' | 'summary', range: [number, number] }
    // `scope` says which variable is meant when a layer has two of the same name: the id of its scope
    | { layerId: number, place: 'memory', name: string, scope?: number }
    | { layerId: number, place: 'result' }
    // A row of an object beside the calls: a property, or an item of an array. Objects belong to
    // no call, so `layerId` is -1.
    | { layerId: -1, place: 'object', ref: number, key: string }

export type FlightKind = 'read' | 'write' | 'argument' | 'answer'

// A value that visibly moves in this step: memory to code, code to memory, or between layers.
export type Flight = Shown & {
    kind: FlightKind
    from: Anchor
    to: Anchor
}

// One row of an object: a property, an item of an array, an entry of a Map or a Set.
export type ObjectEntry = Shown & {
    // the name as the code writes it: `name`, `#count`, `[Symbol(id)]`, or the key of a Map entry.
    // Empty for a value of a Set, which has no name.
    key: string
    changed: boolean
    // set at the step that changes the row, when it held another value until then: that value
    was?: Shown
    // what tells this row apart from the others of its object, where `key` may not
    id?: string
    // The property is a getter and/or a setter: reading or writing it runs a function.
    accessor?: 'get' | 'set' | 'get set'
    // a #private field: only the code of its class can use it
    isPrivate?: boolean
    // the value cannot be changed
    isReadonly?: boolean
    // a place of an array that holds nothing at all, not even undefined
    isEmpty?: boolean
    // a for...of loop, or a built-in like map, is at this item of the array right now
    isCurrent?: boolean
    // pop or shift takes this item out in this step: its row shows for the last time
    isLeaving?: boolean
    // This row stands for rows of a long object that are not drawn: how many. It has no value.
    more?: number
}

// What kind of thing an object is. A WeakMap shows as a 'map' and a WeakSet as a 'set'.
export type HeapItemType = 'object' | 'array' | 'map' | 'set' | 'promise'

export type HeapItem = {
    ref: number
    type: HeapItemType
    // An object or an array: its keys. A promise: what it ended with, under 'value' or 'error',
    // and nothing while it is pending.
    entries: ObjectEntry[]
    // set on a promise: whether it has its value yet
    status?: 'pending' | 'fulfilled' | 'rejected'
    // set on a promise: the code that made it, in a word or two, like `then()`, `greet()` or `new Promise`.
    // Set on an object that a class made, or a function called with new: `new Dog`.
    from?: string
    // Set when the object is closed for changes, by Object.freeze and the like.
    locked?: 'closed' | 'sealed' | 'frozen'
    // This card stands for objects that are not drawn, because the run has very many: how many.
    // It has no entries, and its ref is below zero.
    more?: number
    // Nothing links to the object any more: JavaScript throws it away. This is its last step
    // on the stage.
    isLoose?: boolean
    // The step itself took its last link away, and the sentence says so.
    isCut?: boolean
}

// A function, or a class, as it was written: a paper with instructions beside the main program.
// It has no memory. A call is a copy of it that runs (Layer.fn).
export type ScrollItem = {
    ref: number
    // its own symbol: every value that is this function shows it (Shown.mark)
    mark: string
    type: 'function' | 'class'
    // '' for a function without a name
    name: string
    // its code
    range: [number, number]
    // the number of the kept memory it can still use (Shown.keeps)
    keeps?: number
    // Nothing links to the function any more: JavaScript throws it away. This is its last step
    // on the stage.
    isLoose?: boolean
    // The step itself took its last link away, and the sentence says so.
    isCut?: boolean
    // This paper stands for functions that are not drawn, because there are very many: how many.
    more?: number
}

// Something that waits to run later, as the stage lists it.
export type QueueItem = {
    id: number
    // what will run, in a few words, like `setTimeout: tick`
    label: string
    // the symbol of the function that will run, when it is one of the program
    mark?: string
    // the value it will be given
    value?: Shown
    // a timer: the time on the clock at which it is due, in milliseconds
    time?: number
    // it joined its queue at this step
    isNew: boolean
}

// What waits to run later, at a step. Both lists are in the order they will run.
export type QueuesView = {
    // the microtask queue: callbacks of promises and the rest of async functions after an await
    jobs: QueueItem[]
    timers: QueueItem[]
    // the simulator's clock, in milliseconds
    clock: number
    // what runs now: the main program, something taken from a queue, nothing while the main
    // program waits at an await of its own ('waits'), or nothing once all is done
    running: QueueItem | 'main' | 'waits' | null
}

export type StepView = {
    index: number
    sentence: string
    layers: Layer[]
    leaving: Layer | null
    flights: Flight[]
    objects: HeapItem[]
    // the functions the program has made and can still use
    scrolls: ScrollItem[]
    // The function this step calls, and the call that calls it (`layerId`): the play button of
    // a link to it is pressed. Its own card opens at the next step.
    calling: { ref: number, mark: string, layerId: number } | null
    output: string[]
    // the memory that lives on of calls that are over, by the id of the call
    kept: Map<number, KeptMemory>
    // the calls that have paused and can go on later, by the id of the call. They are not in `layers`.
    paused: Map<number, Layer>
    // what waits to run later. null in a run where nothing ever waits.
    queues: QueuesView | null
}

// A value a variable was given at some step.
export type ValueChange = {
    // the step that gave it the value
    index: number
    value: Shown
    // the line of the code that step is on. Not set for what is saved before the code runs.
    line?: number
}

// How many objects stand beside the main program at some step, and how many rows they have together.
export type ShelfLoad = {
    objects: number
    rows: number
    // Set when the column would be too tall then, so it is not drawn whole (pickObjects): the
    // numbers are the most room a step takes then, not what the run has.
    isCut?: true
}

// The objects of a run, told apart: the stage draws each as a character of its own.
export type Crowd = {
    // the most objects there are at once, at any step of the run
    peak: number
    // A number for every object, by its ref. No two objects that are there together share one.
    slots: Map<number, number>
}

// The views of a run. The steps are read once when it is made. That gives what belongs to the
// whole run, like the tree of calls. The view of a single step is built when it is asked for.
export type StepViews = {
    // how many steps the run has
    length: number
    // the view of a step, or undefined when there is no such step
    at: (index: number) => StepView | undefined
    // every call of the run, under the call that made it
    tree: RunTree
    // a call as it looked at its last step
    lastOf: (id: number) => Layer | undefined
    // every type of value the program shows at some step, for the key on the stage
    types: Set<ValueType>
    // the deepest the engine's scopes are nested at any step
    maxScopeIndex: number
    // true when something in the run waits to run later: a promise job or a timer
    usesQueues: boolean
    // the objects at their fullest. Objects never go away, so there is one entry for each number
    // of objects the run ever had, with the most rows they had then.
    shelfLoads: ShelfLoad[]
    // The objects of the whole run, told apart. Worked out when it is first asked for.
    getCrowd: () => Crowd
    // The scrolls at the steps that make a function: the stage makes room for the most of them.
    scrollLoads: ScrollItem[][]
    // Every value a variable of a call was given up to the step `upTo`, oldest first: at most
    // the newest `limit` of them. `earlier` counts the ones before those.
    historyOf: (callId: number, name: string, upTo: number, limit?: number) => { changes: ValueChange[], earlier: number }
    // The most characters the name of a variable or the text of its value ever has: memory is
    // made wide enough to show both whole. A link counts as the word on it.
    widestCell: number
    // the words of the sentences: 'beginner' or 'advanced'
    level: Level
    // the same run, with the sentences in the words of another level
    inLevel: (level: Level) => StepViews
}
