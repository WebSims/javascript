import * as ESTree from 'estree'
import Simulator, { primitive } from '@/core/simulator'
import { BUBBLE_UP_TYPE, JS_VALUE_UNDEFINED, JSValue, JSValueReference, HeapRef, Resume, Run } from '@/core/types'
import { receive } from '@/core/generators'
import { AsyncCall, Settled, awaitItem, driveAsync, hiddenResult, makePromise, readyPromise, settlePromise, waitFor } from '@/core/promises'
import { callMethod, openIterator } from '@/core/iteration'
import { ASYNC_ITERATOR_KEY, ASYNC_ITERATOR_METHOD } from '@/core/keys'

// Async generator functions: async function*, with yield and await in one body.
// Calling one runs none of its code and gives back a generator, as function* does. But next()
// on that generator gives a promise for `{ value, done }`: the code may wait at an await before
// it reaches its next yield. A `for await` loop asks for the items one at a time.
//
// Whoever asks gets in line (next(), return() and throw() can be called again before the first
// answer is there), and the code serves one request at a time. A yield waits for its value as
// an await does, so its item is handed over one turn of the microtask queue later.

// What an async generator does when it is asked. `calledBy` names who asks when no code writes
// the call, like the loop of a `for await`: the promise for the answer never reaches the
// program then, and the views leave it out.
export type NativeAsyncIterator = Record<'next' | 'return' | 'throw', (at: ESTree.Node, value: JSValue, calledBy?: string) => JSValueReference>

// One call of next(), return() or throw() that waits for its answer.
type Request = {
    // what the code goes on with
    sent: Resume
    // the promise the call gave back
    promise: HeapRef
    // the code that asked
    at: ESTree.Node
    calledBy?: string
}

// Makes the generator of a call to an async generator function, and leaves it on memval as the
// call's answer. The arguments are on memval, as for any call (Simulator.callFunction).
export function startAsyncGenerator(this: Simulator, node: ESTree.Function, fnRef: JSValueReference, thisValue: JSValue, argCount: number): undefined {
    const scopeIndex = this.getScopeCount()
    const memvalHeight = this.getMemvalHeight() - argCount - 1
    const body = this.runBody(node, fnRef, thisValue, function* (): Run {
        // The parameters are set. The code itself waits for the first next().
        receive.call(this, node.body, yield { kind: 'yield', value: JS_VALUE_UNDEFINED, node: node.body })
    })
    // Runs the call up to its first line: the scope opens and the parameters get their values.
    this.runAtBase(memvalHeight, () => this.drive(body))

    // start: before its first line. yield: paused at a yield, its item handed over.
    // running: its code runs, or waits at an await or for the value of a yield.
    // closing: told to stop while it was not running, it waits for the value to end with.
    let state: 'start' | 'yield' | 'running' | 'closing' | 'done' = 'start'
    let hasStarted = false
    // where the code paused last
    let pausedAt: ESTree.Node = node.body
    const queue: Request[] = []

    // The request that waits longest gets its answer: an item, the end, or an error.
    const answer = (status: Settled, value: JSValue, done: boolean) => {
        const request = queue.shift()
        if (!request) return
        let result = value
        if (status === 'fulfilled') {
            result = request.calledBy === undefined ? this.createObject({ value, done: primitive(done) }) : hiddenResult.call(this, value, done)
        }
        settlePromise.call(this, request.promise, status, result, request.at)
    }

    // The generator is over: everyone who still waits is told so, in the order they asked.
    const drain = () => {
        while (queue.length > 0) {
            const { sent } = queue[0]
            if (sent.kind === 'return') return close()
            answer(sent.kind === 'throw' ? 'rejected' : 'fulfilled', sent.kind === 'throw' ? sent.value : JS_VALUE_UNDEFINED, true)
        }
    }

    // return(value) on a generator that is not in the middle of its code: none of its code
    // runs. The value is waited for, and is the last answer.
    const close = () => {
        state = 'closing'
        const { sent, at } = queue[0]
        waitFor.call(this, sent.value, { kind: 'close', node: at, owner: generator.ref }, (status, value) => {
            state = 'done'
            answer(status, value, true)
            drain()
        })
    }

    // Puts the call back on the stacks and runs its code on. The code that asked wakes it
    // (`calledBy` names it when no code writes the call), or the event loop does.
    const wake = (sent: Resume, at: ESTree.Node, calledBy?: string, fromQueue = false) => {
        const place = this.addResumeStep(at, generator.ref, sent.kind, !hasStarted, calledBy, fromQueue ? 'async' : undefined)
        hasStarted = true
        call.scopeIndex = place.scopeIndex
        call.memvalHeight = place.memvalHeight
        call.isPaused = false
        driveAsync.call(this, call, sent)
    }

    // The code goes on with what the first request in line asks for.
    const serve = (fromQueue: boolean) => {
        const { sent, at, calledBy } = queue[0]
        state = 'running'
        if (sent.kind !== 'return' || !hasStarted) return wake(sent, fromQueue ? pausedAt : at, calledBy, fromQueue)
        // return(value) at a yield: the value is waited for first, then the code returns from there.
        waitFor.call(this, sent.value, { kind: 'await', node: pausedAt, call }, (status, value) => {
            wake(status === 'rejected' ? { kind: 'throw', value } : { kind: 'return', value }, pausedAt, undefined, true)
        })
    }

    const ask = (kind: Resume['kind']) => (at: ESTree.Node, value: JSValue, calledBy?: string): JSValueReference => {
        const promise = makePromise.call(this, at, calledBy !== undefined)
        queue.push({ sent: { kind, value }, promise, at, calledBy })
        // An error thrown into code that has not started ends the generator.
        if (kind === 'throw' && state === 'start') state = 'done'
        if (state === 'done') drain()
        else if (state === 'start' && kind === 'return') close()
        else if (state === 'start' || state === 'yield') serve(false)
        return { type: 'reference', ref: promise }
    }

    const generator = this.createNativeAsyncIterator({ next: ask('value'), return: ask('return'), throw: ask('throw') })
    const call: AsyncCall = {
        promise: generator.ref,
        node: node.body as ESTree.Node,
        run: body,
        scopeIndex,
        memvalHeight,
        isPaused: true,
        handedOver: true,
        generator: {
            onYield: pause => {
                pausedAt = pause.node ?? node.body
                if (pause.isReady) {
                    // An item a yield* hands on was waited for already: it is the answer now.
                    answer('fulfilled', pause.value, false)
                    // Someone asked for more already: the code goes on without a pause.
                    if (queue.length > 0 && queue[0].sent.kind !== 'return') return driveAsync.call(this, call, queue[0].sent)
                    this.addPauseStep(pausedAt, generator.ref, 'generator', 'yield', call.scopeIndex, call.memvalHeight, pause.value)
                    this.popMemval()
                    call.isPaused = true
                    if (queue.length > 0) serve(true)
                    else state = 'yield'
                    return
                }
                // The item is waited for as an await would, so it is handed over one turn later.
                waitFor.call(this, pause.value, { kind: 'yield', node: pausedAt, owner: generator.ref }, (status, value) => {
                    // A rejected promise throws its error at the yield.
                    if (status === 'rejected') return wake({ kind: 'throw', value }, pausedAt, undefined, true)
                    answer('fulfilled', value, false)
                    // Someone asked for more already: the code goes on at once.
                    if (queue.length > 0) serve(true)
                    else state = 'yield'
                })
                this.addPauseStep(pausedAt, generator.ref, 'generator', 'yield', call.scopeIndex, call.memvalHeight, pause.value)
                this.popMemval()
                call.isPaused = true
            },
            onEnd: (status, value) => {
                state = 'done'
                answer(status, value, true)
                drain()
            },
        },
    }
    this.addPauseStep(node.body, generator.ref, 'generator', 'start', scopeIndex, memvalHeight, generator)
    return undefined
}

// An iterator whose answers come later, with one way to ask it whoever made it. Each answer is
// something to wait for: a promise for `{ value, done }`.
type AsyncIteration = {
    next: (sent: JSValue) => JSValue
    // undefined when the iterator has no such method
    throw: (error: JSValue) => JSValue | undefined
    return: (value: JSValue) => JSValue | undefined
}

const isNullish = (value: JSValue) => value.type === 'primitive' && (value.value === undefined || value.value === null)

// The async iterator of `value`: an async generator, an object with [Symbol.asyncIterator],
// or a plain list, whose items are each waited for.
function openAsyncIterator(this: Simulator, node: ESTree.Node, value: JSValue, calledBy: string): AsyncIteration {
    const method = isNullish(value) ? JS_VALUE_UNDEFINED : this.readProperty(value, ASYNC_ITERATOR_KEY, node)
    if (!this.isCallable(method)) {
        const iterator = openIterator.call(this, node, value, calledBy)
        const wait = (step: { value: JSValue, done: boolean }) => awaitItem.call(this, step.value, node, step.done ? 'none' : 'item', step.done)
        return {
            next: sent => wait(iterator.next(node, sent, calledBy)),
            throw: error => {
                const ask = iterator.throw
                return ask && wait(ask(node, error, calledBy))
            },
            return: given => {
                const ask = iterator.return
                return ask ? wait(ask(node, given, calledBy)) : readyPromise.call(this, hiddenResult.call(this, given, true), node)
            },
        }
    }
    const iterator = callMethod.call(this, node, method, ASYNC_ITERATOR_METHOD, value, calledBy)
    if (iterator.type !== 'reference') return this.throwError(node, 'TypeError', 'Result of the Symbol.asyncIterator method is not an object')
    const native = this.getNativeAsyncIterator(iterator.ref)
    if (native) {
        return {
            next: sent => native.next(node, sent, calledBy),
            throw: error => native.throw(node, error, calledBy),
            return: given => native.return(node, given, calledBy),
        }
    }
    const ask = (name: 'next' | 'throw' | 'return') => (sent: JSValue) => {
        const found = this.readProperty(iterator, name, node)
        if (this.isCallable(found)) return callMethod.call(this, node, found, name, iterator, calledBy, [sent])
        return name === 'next' ? this.throwError(node, 'TypeError', `${this.describeValue(found)} is not a function`) : undefined
    }
    return { next: ask('next') as AsyncIteration['next'], throw: ask('throw'), return: ask('return') }
}

// The yield* waits here for an answer of the iterator it hands on, as an await does. A
// rejected promise throws its error at this place.
function* waitAtYield(this: Simulator, node: ESTree.YieldExpression, value: JSValue): Run<JSValue> {
    const answer = yield { kind: 'await', value, node }
    if (answer.kind === 'throw') {
        this.pushMemval(answer.value)
        this.addThrownStep(node)
    }
    return answer.value
}

// yield* items in an async generator: hands on every item of another async generator, or of
// any list a `for await` loop takes. It waits for each answer of that iterator, as an await
// does, and what the code outside sends goes on to it. The iterable is on top of memval.
// Leaves the value of the yield* there: what the inner generator returned.
export function* delegateAsyncYield(this: Simulator, node: ESTree.YieldExpression): Run {
    const argument = node.argument ?? node
    const inner = openAsyncIterator.call(this, argument, this.popMemval(), 'yield*')
    const wait = (value: JSValue) => waitAtYield.call(this, node, value)
    const stop = (value: JSValue): never => {
        // As if `return value` was written here: the finally blocks around it still run.
        this.pushMemval(value)
        this.addEvaluatedStep(node, BUBBLE_UP_TYPE.RETURN)
        throw BUBBLE_UP_TYPE.RETURN
    }
    let sent: Resume = { kind: 'value', value: JS_VALUE_UNDEFINED }
    while (true) {
        let asked: JSValue | undefined
        if (sent.kind === 'value') {
            asked = inner.next(sent.value)
        } else if (sent.kind === 'throw') {
            asked = inner.throw(sent.value)
            if (asked === undefined) {
                const closed = inner.return(JS_VALUE_UNDEFINED)
                if (closed !== undefined) yield* wait(closed)
                return this.throwError(node, 'TypeError', "The iterator does not provide a 'throw' method.")
            }
        } else {
            asked = inner.return(sent.value)
            if (asked === undefined) return stop(yield* wait(sent.value))
        }
        const result = yield* wait(asked)
        if (result.type !== 'reference') return this.throwError(node, 'TypeError', `Iterator result ${this.toString(result)} is not an object`)
        const value = this.readProperty(result, 'value', node)
        if (this.toBoolean(this.readProperty(result, 'done', node))) {
            if (sent.kind === 'return') return stop(value)
            this.pushMemval(value)
            return
        }
        sent = yield { kind: 'yield', value, node, isReady: true }
    }
}
