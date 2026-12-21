import * as ESTree from 'estree'
import Simulator, { primitive } from '@/core/simulator'
import { Native, NativeCall, UNDEFINED, arg } from '@/core/nativeCall'
import {
    BUBBLE_UP_TYPE,
    BubbleUp,
    EXEC_STEP_TYPE,
    FunctionObject,
    HeapRef,
    JSValue,
    JSValueReference,
    MAIN_PAUSE_ID,
    WaitPause,
    PromiseState,
    QueuedJob,
    Queues,
    Resume,
    Run,
} from '@/core/types'

// Code that runs later: promises, async functions and timers, and the queues they wait in.
//
// JavaScript runs one thing at a time. What cannot run now waits in a queue:
// - a promise job (a callback given to then, or the rest of an async function after await)
//   waits in the microtask queue. All of them run as soon as the code that runs now is over.
// - a timer's callback waits until its time has come. One runs when no promise job is left.
// The main program is the first thing that runs. When it is over, the event loop takes what
// waits, one at a time, until nothing is left (runEventLoop).
//
// Time is the simulator's own: code takes no time to run, and the clock jumps to the time of
// the next timer when nothing else is left to do.

const toReference = (ref: HeapRef): JSValueReference => ({ type: 'reference', ref })

export type Settled = 'fulfilled' | 'rejected'

// What runs when a promise gets its value: a function of the program, or work JavaScript does
// itself. It gets the value (or the error) and its answer goes to the next promise.
type Handler = JSValueReference | ((this: Simulator, value: JSValue) => JSValue)

// Someone who waits for a promise: `then`, `catch`, `finally`, an `await`, or JavaScript itself.
type Reaction = {
    kind: QueuedJob['kind']
    // where in the code the waiting was set up
    node: ESTree.Node
    onFulfilled?: Handler
    onRejected?: Handler
    // the function of the program that will run, when a handler wraps it (finally)
    shown?: JSValueReference
    // the promise that gets the handler's answer. An await has none.
    result?: HeapRef
    // the async call that waits here
    call?: AsyncCall
    // the async generator whose yield, or whose end, waits here
    owner?: HeapRef
    // kind 'item': what the `for await` loop waits for (see QueuedJob)
    loopWait?: QueuedJob['loopWait']
}

// Something that waits in the microtask queue: what the views see of it, and what it does.
type Job = {
    info: QueuedJob
    run: (this: Simulator, info: QueuedJob) => void
}

// A timer that waits for its time.
type Timer = {
    info: QueuedJob
    timerId: number
    fn: JSValueReference
    args: JSValue[]
    delay: number
    repeats: boolean
    cleared: boolean
    // how many timers in a row led to this one: 1 for a timer the main program set, one more
    // for a timer set while another ran, and for each new wait of a setInterval
    round: number
}

// The two functions that settle a promise share this: only the first call of either counts.
type Resolvers = {
    promise: HeapRef
    done: boolean
}

// A call of an async function. It runs until its first await, then again each time the
// promise it waits for has its value.
export type AsyncCall = {
    // the promise the call gave back. For an async generator, which gives a promise for each
    // item, the generator itself. The paused call is kept under this number.
    promise: HeapRef
    // the call in the code
    node: ESTree.Node
    run: Run<unknown>
    // where the call sits on the stacks while it runs
    scopeIndex: number
    memvalHeight: number
    // the main program, run like a call: an await of its own pauses it. It gives no promise
    // (MAIN_PAUSE_ID stands in), stays on the stacks while it waits, and an error nothing
    // catches in it stops the program.
    isMain?: boolean
    // the call is off the stacks, waiting
    isPaused: boolean
    // the code that called it has its promise: the call runs from the queue now
    handedOver: boolean
    // an async generator: what it does when its code yields, and when its code is over. An
    // async function has none: its answer goes into its promise.
    generator?: {
        onYield: (pause: WaitPause) => void
        onEnd: (status: Settled, value: JSValue) => void
    }
}

export type EventLoop = {
    // the microtask queue, first in first out
    jobs: Job[]
    // the timers, the one that runs first in front
    timers: Timer[]
    // the timer whose callback runs now
    runningTimer: Timer | null
    // what was taken from a queue and runs now, as the views see it
    running: QueuedJob | null
    // the simulator's time, in milliseconds
    clock: number
    lastJobId: number
    lastTimerId: number
    // who waits for each promise that has no value yet
    reactions: Map<HeapRef, Reaction[]>
    // the resolve and reject functions handed to the program, by the ref of the function
    resolvers: Map<HeapRef, Resolvers>
    // rejected promises nobody waits for. One that is still here when the queue is empty stops the program.
    unhandled: Set<HeapRef>
    // the error that stopped the program came out of a promise
    inPromise: boolean
    // the round of the timer that ran last: 0 until the first one runs
    round: number
    // set when the run was stopped because timers kept setting new timers: after how many rounds
    stoppedAfter: number | null
}

export const createEventLoop = (): EventLoop => ({
    jobs: [],
    timers: [],
    runningTimer: null,
    running: null,
    clock: 0,
    lastJobId: 0,
    lastTimerId: 0,
    reactions: new Map(),
    resolvers: new Map(),
    unhandled: new Set(),
    inPromise: false,
    round: 0,
    stoppedAfter: null,
})

// Most programs never use a queue. Their steps all share this.
const NO_QUEUES: Queues = Object.freeze({ jobs: Object.freeze([]) as unknown as QueuedJob[], timers: Object.freeze([]) as unknown as QueuedJob[], clock: 0 })

// The queues as a step's memory keeps them.
export const describeQueues = (loop: EventLoop): Queues => {
    if (loop.jobs.length === 0 && loop.timers.length === 0 && loop.clock === 0 && !loop.running) return NO_QUEUES
    const queues: Queues = { jobs: loop.jobs.map(job => job.info), timers: loop.timers.map(timer => timer.info), clock: loop.clock }
    if (loop.running) queues.running = loop.running
    return queues
}

/* Promises */

const PENDING: PromiseState = Object.freeze({ status: 'pending' })

// The ref of a value that is a promise, or undefined for any other value.
export const asPromise = (simulator: Simulator, value: JSValue): HeapRef | undefined =>
    value.type === 'reference' && simulator.getHeapObject(value.ref).promise !== undefined ? value.ref : undefined

// A new promise without a value yet. A hidden one is JavaScript's own: the program can never
// hold it, so the views leave it out.
// `origin` is the code that made it: the views name the promise after it.
function createPromise(this: Simulator, origin: ESTree.Node, hidden = false): HeapRef {
    const { ref } = this.createObject({}, this.getPrototype('Promise.prototype'))
    const object = this.getHeapObject(ref)
    object.promise = PENDING
    object.origin = origin
    if (hidden) object.builtin = 'Promise'
    return ref
}

const getState = (simulator: Simulator, promise: HeapRef) => simulator.getHeapObject(promise).promise as PromiseState

// What a waiting promise keeps alive: the callbacks that wait for it and the promises they feed.
function updateHolds(this: Simulator, promise: HeapRef) {
    const holds: JSValue[] = []
    for (const reaction of this.loop.reactions.get(promise) ?? []) {
        for (const handler of [reaction.onFulfilled, reaction.onRejected, reaction.shown]) {
            if (handler && typeof handler !== 'function') holds.push(handler)
        }
        if (reaction.result !== undefined) holds.push(toReference(reaction.result))
    }
    const object = this.getHeapObject(promise)
    if (holds.length > 0) object.holds = holds
    else delete object.holds
    this.touchObject(promise)
}

// Gives a promise its value, or its error, for good. Everyone who waited for it goes to the queue.
function settle(this: Simulator, promise: HeapRef, status: Settled, value: JSValue) {
    const reactions = this.loop.reactions.get(promise) ?? []
    this.loop.reactions.delete(promise)
    this.getHeapObject(promise).promise = { status, value }
    updateHolds.call(this, promise)
    if (status === 'rejected' && reactions.length === 0) this.loop.unhandled.add(promise)
    for (const reaction of reactions) queueReaction.call(this, reaction, status, value)
}

// Resolves a promise with a value. A value that is itself a promise (or has a then method) is
// waited for first: the promise takes over what that one ends with.
function resolvePromise(this: Simulator, promise: HeapRef, resolution: JSValue, node: ESTree.Node) {
    if (resolution.type === 'reference') {
        if (resolution.ref === promise) {
            settle.call(this, promise, 'rejected', this.createError('TypeError', 'Chaining cycle detected for promise #<Promise>'))
            return
        }
        const then = this.readProperty(resolution, 'then')
        if (this.isCallable(then)) {
            queueThenable.call(this, promise, resolution, then, node)
            return
        }
    }
    settle.call(this, promise, 'fulfilled', resolution)
}

// JavaScript's own promise, which the program can never hold.
const isHidden = (simulator: Simulator, value: JSValue | undefined) =>
    value?.type === 'reference' && simulator.getHeapObject(value.ref).builtin === 'Promise'

// A step that says what became of a promise. One of JavaScript's own gets no step: the views
// leave it out. Nor does a promise that only starts to wait for one of those (`given`).
function addSettleStep(this: Simulator, node: ESTree.Node, promise: HeapRef, given?: JSValue) {
    if (isHidden(this, toReference(promise))) return
    if (isHidden(this, given) && getState(this, promise).status === 'pending') return
    this.noteExtra({ settled: promise })
    this.addStep(node, EXEC_STEP_TYPE.SETTLE)
}

function resolveWith(this: Simulator, resolvers: Resolvers, value: JSValue, node: ESTree.Node) {
    if (resolvers.done) return
    resolvers.done = true
    resolvePromise.call(this, resolvers.promise, value, node)
    addSettleStep.call(this, node, resolvers.promise)
}

function rejectWith(this: Simulator, resolvers: Resolvers, reason: JSValue, node: ESTree.Node) {
    if (resolvers.done) return
    resolvers.done = true
    settle.call(this, resolvers.promise, 'rejected', reason)
    addSettleStep.call(this, node, resolvers.promise)
}

// The resolve and reject functions of a promise, as functions the program can call.
function createResolvingFunctions(this: Simulator, resolvers: Resolvers): [JSValueReference, JSValueReference] {
    const make = (native: string) => {
        const fn = this.createNativeFunction(native)
        this.loop.resolvers.set(fn.ref, resolvers)
        this.getHeapObject(fn.ref).holds = [toReference(resolvers.promise)]
        return fn
    }
    return [make('resolve'), make('reject')]
}

// Runs a handler and says how it ended: with an answer, or with an error it threw.
function runHandler(this: Simulator, run: () => JSValue): { status: Settled, value: JSValue } {
    const height = this.getMemvalHeight()
    try {
        return { status: 'fulfilled', value: run() }
    } catch (bubbleUp) {
        if (bubbleUp !== BUBBLE_UP_TYPE.THROW) throw bubbleUp
        this.clearMemval(height)
        return { status: 'rejected', value: this.thrownValue }
    }
}

/* The microtask queue */

function queueJob(this: Simulator, info: Omit<QueuedJob, 'id'>, run: Job['run']) {
    this.loop.jobs.push({ info: { ...info, id: ++this.loop.lastJobId }, run })
    this.touchQueues()
}

// A step that says which waiting job runs now.
function addJobStep(this: Simulator, info: QueuedJob) {
    this.noteExtra({ job: info })
    this.addStep(info.node, EXEC_STEP_TYPE.JOB)
}

// A function whose steps come after the step that says its job starts: one with code, or the
// resolve or reject of a promise, which says in a step of its own what became of the promise.
// Any other built-in, like console.log, has no steps: it runs within the step of its job.
const hasOwnSteps = (simulator: Simulator, fn: JSValueReference) =>
    !(simulator.getHeapObject(fn.ref) as FunctionObject).native || simulator.loop.resolvers.has(fn.ref)

// Jobs of JavaScript's own that keep their name whether they bring a value or an error.
const OWN_JOBS: QueuedJob['kind'][] = ['item', 'yield', 'close']

// A promise has its value: whoever waited for it gets a place in the queue.
function queueReaction(this: Simulator, reaction: Reaction, status: Settled, value: JSValue) {
    const handler = status === 'fulfilled' ? reaction.onFulfilled : reaction.onRejected
    let kind = reaction.kind
    if (!handler && !OWN_JOBS.includes(kind)) kind = 'pass'
    else if (kind === 'then' && status === 'rejected') kind = 'catch'
    const fn = reaction.shown ?? (handler && typeof handler !== 'function' ? handler : undefined)
    // A job that only tells a for await loop that it is over shows no value.
    const { loopWait } = reaction
    const shown = loopWait && loopWait !== 'item' && status === 'fulfilled' ? undefined : value
    queueJob.call(this, { kind, node: reaction.node, status, value: shown, fn, promise: reaction.call?.promise ?? reaction.owner, ...(loopWait ? { loopWait } : null) }, function (info) {
        runReaction.call(this, reaction, status, value, info)
    })
}

function runReaction(this: Simulator, reaction: Reaction, status: Settled, value: JSValue, info: QueuedJob) {
    const handler = status === 'fulfilled' ? reaction.onFulfilled : reaction.onRejected
    // The rest of an async function says itself that it goes on.
    if (reaction.call) {
        (handler as (this: Simulator, value: JSValue) => JSValue).call(this, value)
        return
    }
    let outcome = { status, value }
    if (!handler) {
        addJobStep.call(this, info)
    } else if (typeof handler === 'function') {
        addJobStep.call(this, info)
        outcome = runHandler.call(this, () => handler.call(this, value))
    } else if (hasOwnSteps(this, handler)) {
        addJobStep.call(this, info)
        outcome = runHandler.call(this, () => this.callValue(reaction.node, handler, [value], UNDEFINED, reaction.kind))
    } else {
        // A built-in function like console.log has no code to step through: it runs in this step.
        outcome = runHandler.call(this, () => this.callValue(reaction.node, handler, [value], UNDEFINED, reaction.kind))
        addJobStep.call(this, info)
    }
    if (reaction.result === undefined) return
    if (outcome.status === 'rejected') settle.call(this, reaction.result, 'rejected', outcome.value)
    else resolvePromise.call(this, reaction.result, outcome.value, reaction.node)
    addSettleStep.call(this, reaction.node, reaction.result, outcome.value)
}

// Waits for a promise: now if it has no value yet, or straight into the queue if it has.
function performThen(this: Simulator, promise: HeapRef, reaction: Reaction) {
    const state = getState(this, promise)
    if (state.status === 'pending') {
        const reactions = this.loop.reactions.get(promise)
        if (reactions) reactions.push(reaction)
        else this.loop.reactions.set(promise, [reaction])
        updateHolds.call(this, promise)
        return
    }
    this.loop.unhandled.delete(promise)
    queueReaction.call(this, reaction, state.status, state.value)
}

// A promise was resolved with another promise, or with an object that has a then method.
// A job asks that one to tell the promise when it is done.
function queueThenable(this: Simulator, promise: HeapRef, thenable: JSValueReference, then: JSValueReference, node: ESTree.Node) {
    queueJob.call(this, { kind: 'thenable', node, value: thenable }, function (info) {
        const resolvers: Resolvers = { promise, done: false }
        addJobStep.call(this, info)
        const thenFn = this.getHeapObject(then.ref) as FunctionObject
        if (thenFn.native === 'Promise.prototype.then' && asPromise(this, thenable) !== undefined) {
            performThen.call(this, thenable.ref, {
                kind: 'pass',
                node,
                onFulfilled: value => { resolveWith.call(this, resolvers, value, node); return UNDEFINED },
                onRejected: reason => { rejectWith.call(this, resolvers, reason, node); return UNDEFINED },
            })
            return
        }
        const [resolve, reject] = createResolvingFunctions.call(this, resolvers)
        const outcome = runHandler.call(this, () => this.callValue(node, then, [resolve, reject], thenable, 'then'))
        if (outcome.status === 'rejected') rejectWith.call(this, resolvers, outcome.value, node)
    })
}

// The promise for a value: the value itself when it is a promise, or else a new promise
// resolved with it.
function promiseResolve(this: Simulator, value: JSValue, node: ESTree.Node, hidden: boolean): HeapRef {
    const given = asPromise(this, value)
    if (given !== undefined) return given
    const promise = createPromise.call(this, node, hidden)
    resolvePromise.call(this, promise, value, node)
    return promise
}

/* Async functions */

// A `{ value, done }` object the program never sees: the views leave it out.
export function hiddenResult(this: Simulator, value: JSValue, done: boolean): JSValueReference {
    const result = this.createObject({ value, done: primitive(done) })
    this.getHeapObject(result.ref).builtin = 'iterator result'
    return result
}

// A promise that has its value already, for JavaScript's own work.
export function readyPromise(this: Simulator, value: JSValue, node: ESTree.Node): JSValueReference {
    const promise = createPromise.call(this, node, true)
    settle.call(this, promise, 'fulfilled', value)
    return toReference(promise)
}

// What a `for await` loop waits for when the list hands its items out at once, like an array
// of promises: a promise for the value of the item. JavaScript takes one more turn of the
// microtask queue for it than a plain `await item` would.
// With `done`, the promise is for `{ value, done }`, as the next() of an async iterator gives it.
export function awaitItem(this: Simulator, item: JSValue, node: ESTree.Node, loopWait: NonNullable<QueuedJob['loopWait']>, done?: boolean): JSValue {
    const waited = promiseResolve.call(this, item, node, true)
    const wrap = (value: JSValue) => done === undefined ? value : hiddenResult.call(this, value, done)
    return then.call(this, waited, { kind: 'item', node, onFulfilled: wrap, loopWait }, true)
}

// Calls an async function: its code runs right away, up to its first await. The code that
// called it gets a promise as the answer, on top of memval, and goes on.
export function callAsync(this: Simulator, node: ESTree.Node, run: Run<BubbleUp | undefined>, memvalHeight: number) {
    const call: AsyncCall = {
        promise: createPromise.call(this, node),
        node,
        run,
        scopeIndex: this.getLastScopeIndex() + 1,
        memvalHeight,
        isPaused: false,
        handedOver: false,
    }
    driveAsync.call(this, call)
    call.handedOver = true
    // A call that paused has left its promise on memval already (pauseAsync).
    if (!call.isPaused) this.pushMemval(toReference(call.promise))
}

// Runs the main program until it is over or waits at an await of its own. The event loop
// wakes it from there.
export function runMain(this: Simulator, node: ESTree.Node, run: Run<unknown>) {
    driveAsync.call(this, { promise: MAIN_PAUSE_ID, node, run, scopeIndex: 0, memvalHeight: 0, isPaused: false, handedOver: true, isMain: true })
}

// Runs an async call on, from its start or from the await it paused at, until it pauses again
// or is over.
export function driveAsync(this: Simulator, call: AsyncCall, sent?: Resume) {
    let result: IteratorResult<WaitPause, unknown>
    try {
        result = this.runAtBase(call.memvalHeight, () => this.drive(call.run, sent))
    } catch (bubbleUp) {
        if (bubbleUp !== BUBBLE_UP_TYPE.THROW || call.isMain) throw bubbleUp
        // Nothing inside the function caught the error: it goes into the promise.
        this.clearMemval(call.memvalHeight)
        if (call.generator) return call.generator.onEnd('rejected', this.thrownValue)
        settle.call(this, call.promise, 'rejected', this.thrownValue)
        addSettleStep.call(this, call.node, call.promise)
        return
    }
    if (result.done) {
        if (call.isMain) return
        if (call.generator) return call.generator.onEnd('fulfilled', this.popMemval())
        // What the function gives back goes into the promise.
        resolvePromise.call(this, call.promise, this.popMemval(), call.node)
        addSettleStep.call(this, call.node, call.promise)
        return
    }
    if (result.value.kind === 'yield' && call.generator) return call.generator.onYield(result.value)
    pauseAsync.call(this, call, result.value)
}

// Waits for a value as an await does, for JavaScript's own work: `then` runs one turn of the
// microtask queue later, or when the promise the value is has ended.
export function waitFor(this: Simulator, value: JSValue, reaction: Pick<Reaction, 'kind' | 'node' | 'call' | 'owner'>, then: (status: Settled, value: JSValue) => void) {
    const react = (status: Settled) => (settled: JSValue) => {
        then(status, settled)
        return UNDEFINED
    }
    performThen.call(this, promiseResolve.call(this, value, reaction.node, true), { ...reaction, onFulfilled: react('fulfilled'), onRejected: react('rejected') })
}

// A new promise for an answer JavaScript gives later, like the next item of an async generator.
// A hidden one never reaches the program.
export function makePromise(this: Simulator, node: ESTree.Node, hidden: boolean): HeapRef {
    return createPromise.call(this, node, hidden)
}

// That promise gets its value or its error, in a step of its own when the program can see it.
export function settlePromise(this: Simulator, promise: HeapRef, status: Settled, value: JSValue, node: ESTree.Node) {
    settle.call(this, promise, status, value)
    addSettleStep.call(this, node, promise)
}

// The call reached an await: it waits for that value off the stacks, and the code that called
// it (or the event loop) goes on.
function pauseAsync(this: Simulator, call: AsyncCall, pause: WaitPause) {
    const node = pause.node ?? call.node
    const { value } = pause
    const resume = (kind: 'value' | 'throw') => function (this: Simulator, value: JSValue) {
        resumeAsync.call(this, call, node, { kind, value })
        return UNDEFINED
    }
    const reaction: Reaction = { kind: 'await', node, onFulfilled: resume('value'), onRejected: resume('throw'), call }
    const awaited = asPromise(this, value)
    if (awaited !== undefined) {
        performThen.call(this, awaited, reaction)
    } else if (value.type === 'reference' && this.isCallable(this.readProperty(value, 'then'))) {
        // An object with a then method is asked through a promise of JavaScript's own.
        performThen.call(this, promiseResolve.call(this, value, node, true), reaction)
    } else {
        // `await 5` waits too: the rest of the function goes to the queue with the value as it is.
        queueReaction.call(this, reaction, 'fulfilled', value)
    }
    call.isPaused = true
    if (call.isMain) {
        this.addMainStep(node, 'pause')
        return
    }
    // The first time, the code that called the function gets its promise as the answer. Later
    // nobody waits for an answer: the event loop goes on to the next job.
    this.addPauseStep(node, call.promise, 'async', 'await', call.scopeIndex, call.memvalHeight, toReference(call.promise))
    if (call.handedOver) this.popMemval()
}

// The promise an async call waited for has its value: the call comes back on the stacks and
// runs on from its await.
function resumeAsync(this: Simulator, call: AsyncCall, node: ESTree.Node, sent: Resume) {
    call.isPaused = false
    if (call.isMain) {
        this.addMainStep(node, sent.kind)
    } else {
        const place = this.addResumeStep(node, call.promise, sent.kind, false)
        call.scopeIndex = place.scopeIndex
        call.memvalHeight = place.memvalHeight
    }
    driveAsync.call(this, call, sent)
}

/* Timers */

function addTimer(this: Simulator, call: NativeCall, repeats: boolean): JSValue {
    const fn = arg(call, 0)
    if (!this.isCallable(fn)) {
        return this.throwError(call.node, 'TypeError', `The "callback" argument must be of type function. Received ${this.describeValue(fn)}`)
    }
    const { loop } = this
    const given = this.toNumber(arg(call, 1))
    const delay = Number.isFinite(given) && given > 0 ? given : 0
    const timerId = ++loop.lastTimerId
    const info: QueuedJob = {
        id: ++loop.lastJobId,
        kind: repeats ? 'interval' : 'timeout',
        node: call.node,
        fn,
        args: call.args.slice(2),
        delay,
        // JavaScript waits at least 1 millisecond, also when asked for 0.
        time: loop.clock + Math.max(1, delay),
    }
    insertTimer(loop, { info, timerId, fn, args: call.args.slice(2), delay, repeats, cleared: false, round: loop.round + 1 })
    this.touchQueues()
    return primitive(timerId)
}

// Timers run in the order of their times. Two with the same time run in the order they were set.
const insertTimer = (loop: EventLoop, timer: Timer) => {
    const time = timer.info.time as number
    let position = loop.timers.length
    while (position > 0 && (loop.timers[position - 1].info.time as number) > time) position--
    loop.timers.splice(position, 0, timer)
}

function clearTimer(this: Simulator, call: NativeCall): JSValue {
    const { loop } = this
    const id = arg(call, 0)
    const timerId = id.type === 'primitive' ? id.value : undefined
    const position = loop.timers.findIndex(timer => timer.timerId === timerId)
    if (position >= 0) {
        loop.timers.splice(position, 1)
        this.touchQueues()
    }
    const running = loop.runningTimer
    if (running && running.timerId === timerId) running.cleared = true
    return UNDEFINED
}

function runTimer(this: Simulator, timer: Timer) {
    const { loop } = this
    loop.clock = Math.max(loop.clock, timer.info.time as number)
    loop.round = timer.round
    loop.runningTimer = timer
    loop.running = timer.info
    this.touchQueues()
    if (hasOwnSteps(this, timer.fn)) {
        addJobStep.call(this, timer.info)
        this.callValue(timer.info.node, timer.fn, timer.args, UNDEFINED, timer.repeats ? 'setInterval' : 'setTimeout')
    } else {
        this.callValue(timer.info.node, timer.fn, timer.args, UNDEFINED, timer.repeats ? 'setInterval' : 'setTimeout')
        addJobStep.call(this, timer.info)
    }
    loop.runningTimer = null
    loop.running = null
    this.touchQueues()
    // A timer set with setInterval waits again, unless the program cleared it.
    if (timer.repeats && !timer.cleared) {
        insertTimer(loop, { ...timer, round: timer.round + 1, info: { ...timer.info, id: ++loop.lastJobId, time: loop.clock + Math.max(1, timer.delay) } })
        this.touchQueues()
    }
}

/* The event loop */

// Runs what waits, after the main program is over: every promise job, then the next timer,
// then every promise job again, until nothing waits any more.
export function runEventLoop(this: Simulator) {
    const { loop } = this
    for (; ;) {
        while (loop.jobs.length > 0) {
            const job = loop.jobs.shift() as Job
            loop.running = job.info
            this.touchQueues()
            job.run.call(this, job.info)
            loop.running = null
            this.touchQueues()
        }
        // A promise that was rejected, and nobody waits for it: its error stops the program.
        for (const promise of loop.unhandled) {
            loop.unhandled.clear()
            loop.inPromise = true
            this.thrownValue = (getState(this, promise) as { value: JSValue }).value
            throw BUBBLE_UP_TYPE.THROW
        }
        const timer = loop.timers[0] as Timer | undefined
        if (!timer) return
        // Timers that keep setting new timers would never end: the run stops here, with what
        // still waits left in its queue.
        if (timer.round > this.limits.maxTimerRounds) {
            loop.stoppedAfter = this.limits.maxTimerRounds
            return
        }
        loop.timers.shift()
        runTimer.call(this, timer)
    }
}

/* What the program can call */

function thisPromise(this: Simulator, call: NativeCall, method: string): HeapRef {
    const promise = asPromise(this, call.thisValue)
    if (promise === undefined) {
        return this.throwError(call.node, 'TypeError', `Method Promise.prototype.${method} called on incompatible receiver ${this.toString(call.thisValue)}`)
    }
    return promise
}

const callable = (simulator: Simulator, value: JSValue): JSValueReference | undefined => simulator.isCallable(value) ? value : undefined

// promise.then(onFulfilled, onRejected): a new promise for what the callback gives back.
function then(this: Simulator, promise: HeapRef, reaction: Omit<Reaction, 'result'>, hidden = false): JSValue {
    const result = createPromise.call(this, reaction.node, hidden)
    performThen.call(this, promise, { ...reaction, result })
    return toReference(result)
}

// The items of Promise.all and the others, each as a promise.
function eachPromise(this: Simulator, call: NativeCall, wait: (promise: HeapRef, index: number) => void): number {
    const items = this.iterate(call.node, arg(call, 0))
    items.forEach((item, index) => wait(promiseResolve.call(this, item, call.node, true), index))
    return items.length
}

// Promise.all, allSettled, race and any: one promise for many. `wait` says what happens when
// one of them has its value, with the functions that settle the one promise.
const combine = (wait: (this: Simulator, call: NativeCall, promise: HeapRef, index: number, done: { values: JSValue[], left: number, resolve: (value: JSValue) => void, reject: (reason: JSValue) => void }) => void, whenEmpty: (this: Simulator) => { status: Settled, value: JSValue } | null): Native => function (call) {
    const result = createPromise.call(this, call.node)
    const resolvers: Resolvers = { promise: result, done: false }
    const done = {
        values: [] as JSValue[],
        left: 0,
        resolve: (value: JSValue) => resolveWith.call(this, resolvers, value, call.node),
        reject: (reason: JSValue) => rejectWith.call(this, resolvers, reason, call.node),
    }
    let count: number
    try {
        count = eachPromise.call(this, call, (promise, index) => {
            done.values[index] = UNDEFINED
            done.left++
            wait.call(this, call, promise, index, done)
        })
    } catch (bubbleUp) {
        if (bubbleUp !== BUBBLE_UP_TYPE.THROW) throw bubbleUp
        // What was given is not a list: the promise is rejected with that error.
        settle.call(this, result, 'rejected', this.thrownValue)
        return toReference(result)
    }
    const empty = count === 0 ? whenEmpty.call(this) : null
    if (empty) {
        resolvers.done = true
        settle.call(this, result, empty.status, empty.value)
    }
    return toReference(result)
}

export const PROMISE_NATIVES: Record<string, Native> = {
    'Promise': function (call) {
        if (!call.isNew) return this.throwError(call.node, 'TypeError', "Promise constructor cannot be invoked without 'new'")
        const executor = arg(call, 0)
        const given = executor.type === 'reference' ? '#<Object>' : this.toString(executor)
        if (!this.isCallable(executor)) {
            return this.throwError(call.node, 'TypeError', `Promise resolver ${given} is not a function`)
        }
        const promise = createPromise.call(this, call.node)
        const resolvers: Resolvers = { promise, done: false }
        const [resolve, reject] = createResolvingFunctions.call(this, resolvers)
        // The function given to new Promise runs right away, before new Promise gives back.
        const outcome = runHandler.call(this, () => this.callValue(call.node, executor, [resolve, reject], UNDEFINED, 'new Promise'))
        if (outcome.status === 'rejected') rejectWith.call(this, resolvers, outcome.value, call.node)
        return toReference(promise)
    },
    'resolve': function (call) {
        const resolvers = call.callee && this.loop.resolvers.get(call.callee.ref)
        if (resolvers) resolveWith.call(this, resolvers, arg(call, 0), call.node)
        return UNDEFINED
    },
    'reject': function (call) {
        const resolvers = call.callee && this.loop.resolvers.get(call.callee.ref)
        if (resolvers) rejectWith.call(this, resolvers, arg(call, 0), call.node)
        return UNDEFINED
    },
    'Promise.prototype.then': function (call) {
        const promise = thisPromise.call(this, call, 'then')
        return then.call(this, promise, { kind: 'then', node: call.node, onFulfilled: callable(this, arg(call, 0)), onRejected: callable(this, arg(call, 1)) })
    },
    'Promise.prototype.catch': function (call) {
        const promise = thisPromise.call(this, call, 'catch')
        return then.call(this, promise, { kind: 'catch', node: call.node, onRejected: callable(this, arg(call, 0)) })
    },
    // promise.finally(callback): the callback runs either way, and the value or the error passes on.
    'Promise.prototype.finally': function (call) {
        const promise = thisPromise.call(this, call, 'finally')
        const onFinally = callable(this, arg(call, 0))
        if (!onFinally) return then.call(this, promise, { kind: 'finally', node: call.node })
        const after = (pass: (this: Simulator, value: JSValue) => JSValue): Handler => function (value) {
            const answer = this.callValue(call.node, onFinally, [], UNDEFINED, 'finally')
            // What the callback gives back is waited for, then the first value goes on.
            const waited = promiseResolve.call(this, answer, call.node, true)
            return then.call(this, waited, { kind: 'pass', node: call.node, onFulfilled: () => pass.call(this, value) }, true)
        }
        return then.call(this, promise, {
            kind: 'finally',
            node: call.node,
            shown: onFinally,
            onFulfilled: after(value => value),
            onRejected: after(function (reason) {
                this.thrownValue = reason
                throw BUBBLE_UP_TYPE.THROW
            }),
        })
    },
    // Promise.withResolvers(): a new promise, together with the two functions that settle it.
    'Promise.withResolvers': function (call) {
        const promise = createPromise.call(this, call.node)
        const [resolve, reject] = createResolvingFunctions.call(this, { promise, done: false })
        return this.createObject({ promise: toReference(promise), resolve, reject })
    },
    'Promise.resolve': function (call) {
        return toReference(promiseResolve.call(this, arg(call, 0), call.node, false))
    },
    'Promise.reject': function (call) {
        const promise = createPromise.call(this, call.node)
        settle.call(this, promise, 'rejected', arg(call, 0))
        return toReference(promise)
    },
    // Fulfilled with the list of all values once every promise is fulfilled. Rejected as soon as one is.
    'Promise.all': combine(function (call, promise, index, done) {
        performThen.call(this, promise, {
            kind: 'pass',
            node: call.node,
            onFulfilled: value => {
                done.values[index] = value
                if (--done.left === 0) done.resolve(this.createArray(done.values))
                return UNDEFINED
            },
            onRejected: reason => { done.reject(reason); return UNDEFINED },
        })
    }, function () { return { status: 'fulfilled', value: this.createArray([]) } }),
    // Fulfilled with how each promise ended, once all of them have ended.
    'Promise.allSettled': combine(function (call, promise, index, done) {
        const keep = (status: Settled, key: string) => (value: JSValue) => {
            done.values[index] = this.createObject({ status: primitive(status), [key]: value })
            if (--done.left === 0) done.resolve(this.createArray(done.values))
            return UNDEFINED
        }
        performThen.call(this, promise, { kind: 'pass', node: call.node, onFulfilled: keep('fulfilled', 'value'), onRejected: keep('rejected', 'reason') })
    }, function () { return { status: 'fulfilled', value: this.createArray([]) } }),
    // Ends the way the first promise that ends does.
    'Promise.race': combine(function (call, promise, _, done) {
        performThen.call(this, promise, {
            kind: 'pass',
            node: call.node,
            onFulfilled: value => { done.resolve(value); return UNDEFINED },
            onRejected: reason => { done.reject(reason); return UNDEFINED },
        })
    }, () => null),
    // Fulfilled with the first value. Rejected only when every promise is rejected.
    'Promise.any': combine(function (call, promise, index, done) {
        performThen.call(this, promise, {
            kind: 'pass',
            node: call.node,
            onFulfilled: value => { done.resolve(value); return UNDEFINED },
            onRejected: reason => {
                done.values[index] = reason
                if (--done.left === 0) done.reject(createAggregateError.call(this, done.values))
                return UNDEFINED
            },
        })
    }, function () { return { status: 'rejected', value: createAggregateError.call(this, []) } }),

    'setTimeout': function (call) { return addTimer.call(this, call, false) },
    'setInterval': function (call) { return addTimer.call(this, call, true) },
    'clearTimeout': clearTimer,
    'clearInterval': clearTimer,
    // Puts a function straight into the microtask queue.
    'queueMicrotask': function (call) {
        const fn = arg(call, 0)
        if (!this.isCallable(fn)) {
            return this.throwError(call.node, 'TypeError', `The "callback" argument must be of type function. Received ${this.describeValue(fn)}`)
        }
        queueJob.call(this, { kind: 'microtask', node: call.node, fn }, function (info) {
            if (hasOwnSteps(this, fn)) {
                addJobStep.call(this, info)
                this.callValue(call.node, fn, [], UNDEFINED, 'queueMicrotask')
            } else {
                this.callValue(call.node, fn, [], UNDEFINED, 'queueMicrotask')
                addJobStep.call(this, info)
            }
        })
        return UNDEFINED
    },
}

function createAggregateError(this: Simulator, errors: JSValue[]): JSValue {
    const error = this.createError('AggregateError', 'All promises were rejected')
    this.writeProperty(error.ref, 'errors', this.createArray(errors))
    return error
}
