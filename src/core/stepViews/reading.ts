import * as ESTree from 'estree'
import { ExecStep, Heap, JSValue, Scope } from '@/core/types'
import type { Flight, Layer, LayerStatus, Shown, Sub, ValueType } from '@/core/stepViews/types'
import { KeptNumbers, Memory, formatSaid } from '@/core/stepViews/values'
import { say } from '@/core/stepViews/level'
import { ChoiceNode, Deciders, LoopNode, LoopPlace, Member, RangedNode, isInside } from '@/core/stepViews/code'
import { groupScopesByLayer } from '@/core/stepViews/memory'
import type { CompareCall, ItemCall, ItemSpot } from '@/core/stepViews/readItems'
import type { Building } from '@/core/stepViews/building'
import type { Dropped, Taken } from '@/core/stepViews/taken'

// What the reader of the steps keeps and passes around. The reader goes through the engine's
// steps in order: `Reading` is what it knows so far, `StepNote` is what it says about one step.

// A card on the stack: the main program or a call, as the reader knows it.
export type FrameState = {
    id: number
    title: string
    // the function a call runs, by its ref
    fn?: number
    codeRange: [number, number]
    headerRange: [number, number] | null
    root: RangedNode | null
    subs: Map<string, Sub>
    // the parts of the line that are functions, by their place: they keep their code
    functions?: Set<string>
    status: LayerStatus
    waitingAt: [number, number] | null
    waitingFor?: string
    result?: string
    resultShown?: Shown
    resultRange?: [number, number]
    argRanges: [number, number][]
    // The built-in that called this function, like 'map': its answer goes back there, not into the code.
    calledBy?: string
    // The item of an array this call is for, when a built-in like map made it.
    itemCall?: ItemCall
    // The two items this call compares, when a sort made it.
    compare?: CompareCall
    // The array that a map or a filter this card waits for has made so far.
    building?: Building
    // A getter or a setter: the code never calls it by name, a read or a write of a property does.
    accessor?: 'get' | 'set'
    // The answer does not take the place of the code that made the call (a setter, a read with no place of its own).
    keepsCode?: boolean
    // Set on a call that can pause, like a generator's: the number its memory is kept under
    // while it is paused (memorySnapshot.paused).
    pauseId?: number
    // A call of an async function: its answer goes into a promise, not back to a line of code.
    isAsync?: boolean
    // A call of an async generator function: each item it yields goes into a promise.
    isAsyncGenerator?: boolean
    // Set once an async call has paused: the code that called it has its promise and went on.
    hasLeft?: boolean
    // Set on the main program while it waits at an await of its own: the place of that await.
    // What the event loop runs meanwhile opens on top of its card.
    awaitsAt?: [number, number]
    // whether that await is the wait of a `for await` loop for its next item
    awaitsLoop?: boolean
    // The function this card called last, when that call ended without a return: its answer is
    // undefined, and the step that reads the answer says why. Gone after that step.
    // `missedNew`: the function builds an object on `this`, and was called without `new`.
    // `returns`: where the returns with a value stand in its code, when it has any.
    endedBare?: { name: string, missedNew?: boolean, returns?: 'own' | 'inner' | 'empty' }
    // This call ended at a `return` with no value after it.
    returnedNothing?: boolean
    // The inputs of this call that the call gave no value for: they are undefined.
    missing?: string[]
    // The values the call gave past the last input of the function: nothing takes them.
    extra?: string[]
    // the names of the inputs, in their order
    params?: string[]
    // The inputs that take the value after their = (`b = 10`): the call gave none, or gave
    // undefined (`isGiven`).
    defaults?: { name: string, isGiven: boolean }[]
    // Set once this call has used `this` to build an object, though it was called without `new`.
    missedNew?: boolean
    // `let a = 1, b = 2` makes its variables one after the other: the statement, and which
    // of its variables is being made now.
    declaring?: { node: ESTree.Node, index: number }
    // The loops it is in, the inner one last: for each, how many rounds it has started.
    // `item` is set while a for...of loop works on an item of an array: where that item is.
    // `source`: the object a for...of or for...in loop goes through, by its ref.
    loops?: { node: LoopNode, rounds: number, item?: ItemSpot, source?: number }[]
    // The ifs and the `? :` whose test has its value while the code they decide is still running.
    choices?: Choice[]
    // What the ifs, switches, tries and loops that are over left behind (see Trace).
    traces?: Trace[]
    // Where the code of this call stopped for an error that no catch has taken yet: the end of
    // that line.
    failedAt?: number
    // A constructor: called with `new`, or by the `super(...)` of the class that extends it.
    // Its `this` is the new object.
    made?: 'new' | 'super'
    // A method that was called on an object: that object as the code writes it, like `user`
    // in user.greet(). Its `this` is that object.
    calledOn?: string
    // Set once a sentence has said what `this` is in this call.
    saidThis?: boolean
}

// An if or a `? :` that has picked its way. Or a `&&`, `||` or `??` that does not need its
// right side, a switch with a case that did not match, or a try: an error passes over the
// rest of its block, and no error passes over its catch.
export type Choice = {
    node: ChoiceNode | ESTree.LogicalExpression | ESTree.SwitchStatement | ESTree.TryStatement
    // the code it passes over. null when nothing is passed over: an if without else that runs.
    skipped: [number, number] | null
    // The if has finished in this step: it still shows what it skipped, and is gone at the next step.
    isOver: boolean
    // What the test of an if came to, and where the test is written.
    answer?: { range: [number, number], isYes: boolean }
    // A try whose catch took an error: the end of the line the error stopped.
    failedAt?: number
}

// What stays of an if, a switch, a try or a loop that is over, so the card keeps showing
// which code did not run. It goes when that code starts again: the next round of a loop
// around it, or the end of that loop.
export type Trace = {
    // the whole statement, in the code
    range: [number, number]
    // the code it did not run. null when it ran all of its code.
    skipped: [number, number] | null
    // an if: what its test came to
    answer?: Choice['answer']
    // a loop: how many rounds it ran
    rounds?: number
    // a try whose catch took an error: the end of the line the error stopped
    failedAt?: number
    // the code after the line of an error that ends the card
    isRest?: boolean
}

// Drops the traces of the code in `range`: that code starts again.
export const forgetTraces = (frame: FrameState, range: [number, number]) => {
    if (frame.traces?.some(trace => isInside(trace.range, range))) frame.traces = frame.traces.filter(trace => !isInside(trace.range, range))
}

export type PendingCall = {
    title: string
    fn?: number
    params: string[]
    args: string[]
    argRanges: [number, number][]
    codeRange: [number, number]
    headerRange: [number, number] | null
    callRange: [number, number]
    calledBy?: string
    itemCall?: ItemCall
    compare?: CompareCall
    accessor?: 'get' | 'set'
    keepsCode?: boolean
    isAsync?: boolean
    isAsyncGenerator?: boolean
    made?: 'new' | 'super'
    calledOn?: string
    missing?: string[]
    extra?: string[]
    // The inputs that take the value after their = (`b = 10`): the call gave none, or gave
    // undefined (`isGiven`).
    defaults?: { name: string, isGiven: boolean }[]
}

// What the reader knows after a step, and needs to read the next one.
export type Reading = {
    frames: FrameState[]
    nextFrameId: number
    pendingCall: PendingCall | null
    // how many lines the program has printed
    printed: number
    // the cards of the calls that have paused, by the number their memory is kept under
    paused: Map<number, FrameState>
    // the titles of the calls of async functions, by the promise each one gave back
    asyncCalls: Map<number, string>
    // the title of an async call that closed in the step before: its promise gets the answer next
    closedAsync: string | null
    // the place the last step marked on the top card in place of its own code
    markedAt: [number, number] | null
}

// The call a card waited for is over or has paused: the card goes on. The main program that
// waits at an await of its own goes back to waiting there.
export const release = (caller: FrameState) => {
    caller.status = caller.awaitsAt ? 'paused' : 'running'
    caller.waitingAt = caller.awaitsAt ?? null
    caller.waitingFor = undefined
}

const copyFrame = (frame: FrameState): FrameState => ({ ...frame, subs: new Map(frame.subs), functions: frame.functions && new Set(frame.functions), loops: frame.loops?.map(loop => ({ ...loop })), choices: frame.choices?.map(choice => ({ ...choice })) })

export const copyReading = (reading: Reading): Reading => ({
    ...reading,
    frames: reading.frames.map(copyFrame),
    paused: new Map([...reading.paused].map(([id, frame]) => [id, copyFrame(frame)])),
    asyncCalls: new Map(reading.asyncCalls),
})

// What one step does: in words, and as values that move.
export type StepNote = {
    sentence: string
    // the item of an array that the call which closes in this step was for
    itemSpot?: ItemSpot
    // the two items that the call which closes in this step compared for a sort
    compared?: ItemSpot[]
    // the array of a map or a filter that got an item in this step
    added?: Building
    // the items that a pop, a shift, a splice or a shorter length takes out of an array in this step
    taken?: Taken
    // the property that a delete takes out of an object in this step
    dropped?: Dropped
    flights: Flight[]
    leaving: Layer | null
    focusOverride: [number, number] | null
}

// What is kept at a step, worked out once for all the steps that share the same memory.
export type Kept = {
    // the ended scopes a function can still reach
    alive: Set<number>
    // every ended scope, under the call it belonged to
    byOwner: Map<number, Scope[]>
    // for a call with a scope that is alive: the names under which the program holds the functions that use it
    users: Map<number, string[]>
}

// One step, as its reader gets it.
export type Moment = {
    reading: Reading
    frames: FrameState[]
    // the card on top when the step starts
    frame: FrameState
    step: ExecStep
    before: ExecStep | undefined
    node: RangedNode
    memory: Memory
    heap: Heap
    // the value the step ends with, and how a sentence says it
    value: JSValue | undefined
    valueText: string
    // The card of a call that closes is only built when asked for.
    wantsLeaving: boolean
    // The step is the one on the screen. Every other step is read for what it changes in the
    // cards only, so a reader may skip the work that goes into its words alone.
    isShown: boolean
    // What the step does. Its reader fills it in.
    note: StepNote
}

// The moment of one step, as its reader gets it. The text of the value is written out when a
// reader first asks for it: most steps say nothing of it, and a long run has a million steps.
export class StepMoment implements Moment {
    reading: Reading
    frames: FrameState[]
    frame: FrameState
    step: ExecStep
    before: ExecStep | undefined
    node: RangedNode
    memory: Memory
    heap: Heap
    value: JSValue | undefined
    wantsLeaving: boolean
    isShown: boolean
    note: StepNote
    private text: string | undefined = undefined

    constructor(reading: Reading, frame: FrameState, step: ExecStep, before: ExecStep | undefined, value: JSValue | undefined, wantsLeaving: boolean, note: StepNote) {
        this.reading = reading
        this.frames = reading.frames
        this.frame = frame
        this.step = step
        this.before = before
        this.node = step.node as RangedNode
        this.memory = step.memorySnapshot
        this.heap = step.memorySnapshot.heap
        this.value = value
        this.wantsLeaving = wantsLeaving
        this.isShown = wantsLeaving
        this.note = note
    }

    get valueText(): string {
        this.text ??= formatSaid(this.value, this.heap)
        return this.text
    }
}

// What a reader can use of the run as a whole.
export type Tools = {
    code: string
    // the head of each loop, by the nodes that run when a round starts again
    heads: Map<ESTree.Node, ESTree.Node>
    // the if or the `? :` that each test decides
    tests: Map<ESTree.Node, ChoiceNode>
    // the loop or the switch that each `break` and each `continue` leaves
    jumps: Map<ESTree.Node, ESTree.Node>
    // the arrays map and filter made, by the step of their first call: the number each has in memory
    built: Map<number, number>
    // the loops written inside each other: which one is the outer, the middle, the inner one
    nests: Map<ESTree.Node, LoopPlace>
    // the left sides of `&&`, `||`, `??` and the values of the cases of every switch
    deciders: Deciders
    // the functions written as a method, a getter or a setter
    members: Map<ESTree.Node, Member>
    // the numbers of the kept scopes, in the order they ended, and the marks of the functions
    numbers: KeptNumbers
    // the code of a node, on one line
    src: (node: ESTree.Node) => string
    show: (value: JSValue | undefined, memory: Memory) => Shown
    // puts a value in the place of a part of the code
    setSub: (frame: FrameState, range: [number, number], shown: Shown) => void
    // a type of value shows on the stage
    noteType: (type: ValueType) => void
    // the call whose memory holds a scope: one that runs, or the one that left the scope behind
    findOwner: (frames: FrameState[], step: ExecStep, scopeIndex: number, scopeId: number | undefined) => number | undefined
    // where a variable lives that is not in a scope on the stack, for a sentence
    keptPlace: (owner: number, reading: Reading) => string
    findKept: (memory: Memory) => Kept | null
    // what the part of the code is that a scope belongs to, like 'for loop', when it is such a part
    blockOf: (scopeId: number | undefined) => string | undefined
    toLayer: (frame: FrameState, depth: number, isTop: boolean, step: ExecStep, groups: ReturnType<typeof groupScopesByLayer>, readScope: number, focusOverride: [number, number] | null) => Layer
}

// Reads one kind of step: moves the reading on by it, and notes what the step does.
export type Reader = (tools: Tools, moment: Moment) => void

// The name of the function a card runs, from its title: `play` for `rex.play(2)`.
export const functionOf = (title: string) => title.replace(/\(.*$/s, '').split('.').pop() as string

export const nameOf = (frame: FrameState | undefined, atStart = false) => {
    if (!frame) return ''
    if (frame.id === 0) return say(atStart ? 'The main program' : 'the main program', atStart ? 'The global code' : 'the global code')
    return frame.title
}
