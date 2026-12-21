import * as ESTree from 'estree'
import Simulator from '@/core/simulator'
import { BUBBLE_UP_TYPE, BubbleUp, JS_VALUE_UNDEFINED, JSValue, JSValueReference, Resume, Run, WaitPause } from '@/core/types'
import { IteratorStep, openIterator } from '@/core/iteration'

// Generator functions: function*, yield and yield*.
// Calling one runs none of its code. It sets up the call (a scope with the parameters), pauses
// it before its first line and gives back a generator object. Each next() on that object wakes
// the call up until its next yield, where it pauses again and hands a value over. A paused call
// is off the stacks and stays in memory (Simulator.addPauseStep).

// What a body that was woken up does first, where it paused: go on with the value it was sent,
// throw the error it was sent, or return the answer it was sent.
export function receive(this: Simulator, node: ESTree.BaseNode, sent: Resume): JSValue {
    if (sent.kind === 'throw') {
        this.pushMemval(sent.value)
        return this.addThrownStep(node)
    }
    if (sent.kind === 'return') {
        // As if `return value` was written here: the finally blocks around it still run.
        this.pushMemval(sent.value)
        this.addEvaluatedStep(node, BUBBLE_UP_TYPE.RETURN)
        throw BUBBLE_UP_TYPE.RETURN
    }
    return sent.value
}

// Makes the generator of a call to a generator function, and leaves it on memval as the call's
// answer. The arguments are on memval, as for any call (Simulator.callFunction).
export function startGenerator(this: Simulator, node: ESTree.Function, fnRef: JSValueReference, thisValue: JSValue, argCount: number): undefined {
    // where the call sits on the stacks while it runs: it can be another place each time it wakes up
    let place = { scopeIndex: this.getScopeCount(), memvalHeight: this.getMemvalHeight() - argCount - 1 }
    const body = this.runBody(node, fnRef, thisValue, function* (): Run {
        // The parameters are set. The code itself waits for the first next().
        receive.call(this, node.body, yield { kind: 'yield', value: JS_VALUE_UNDEFINED, node: node.body })
    })
    let state: 'paused' | 'running' | 'done' = 'paused'
    let hasStarted = false

    const resume = (at: ESTree.Node, sent: Resume, calledBy?: string): IteratorStep => {
        if (state === 'running') return this.throwError(at, 'TypeError', 'Generator is already running')
        if (state === 'done') {
            if (sent.kind === 'throw') {
                this.pushMemval(sent.value)
                return this.addThrownStep(at)
            }
            return { done: true, value: sent.kind === 'return' ? sent.value : JS_VALUE_UNDEFINED }
        }
        place = this.addResumeStep(at, generator.ref, sent.kind, !hasStarted, calledBy)
        hasStarted = true
        state = 'running'
        let result: IteratorResult<WaitPause, BubbleUp | undefined>
        try {
            result = this.runAtBase(place.memvalHeight, () => this.drive(body, sent))
        } catch (error) {
            // An error that nothing inside caught ends the generator, and goes on to whoever woke it.
            state = 'done'
            throw error
        }
        if (result.done) {
            // The code reached its end or a return: its answer is on top of memval.
            state = 'done'
            return { done: true, value: this.popMemval() }
        }
        const pause = result.value
        if (pause.kind !== 'yield') {
            throw new Error(`This code uses ${pause.kind} in a generator, which the simulator can't run yet.`)
        }
        state = 'paused'
        this.addPauseStep(pause.node ?? node.body, generator.ref, 'generator', 'yield', place.scopeIndex, place.memvalHeight, pause.value)
        this.popMemval()
        return { done: false, value: pause.value }
    }

    // Runs the call up to its first line: the scope opens and the parameters get their values.
    this.runAtBase(place.memvalHeight, () => this.drive(body))
    const generator = this.createNativeIterator('Generator.prototype', 'generator', {
        next: (at, value, calledBy) => resume(at, { kind: 'value', value }, calledBy),
        return: (at, value, calledBy) => resume(at, { kind: 'return', value }, calledBy),
        throw: (at, value, calledBy) => resume(at, { kind: 'throw', value }, calledBy),
    })
    this.addPauseStep(node.body, generator.ref, 'generator', 'start', place.scopeIndex, place.memvalHeight, generator)
    return undefined
}

// yield value: the generator pauses and hands the value to the code that woke it. What that
// code sends when it wakes the generator again becomes the value of the yield. The value to
// hand over is on top of memval. Leaves the value of the yield there.
export function* pauseAtYield(this: Simulator, node: ESTree.YieldExpression): Run {
    const sent = yield { kind: 'yield', value: this.popMemval(), node }
    this.pushMemval(receive.call(this, node, sent))
}

// yield* items: hands out every item of another generator, array or other iterable, one per
// pause, as if each was yielded here. What the code outside sends goes on to that iterator.
// The iterable is on top of memval. Leaves the value of the yield* there: what the inner
// generator returned.
export function* delegateYield(this: Simulator, node: ESTree.YieldExpression): Run {
    const argument = node.argument ?? node
    const inner = openIterator.call(this, argument, this.popMemval(), 'yield*')
    let sent: Resume = { kind: 'value', value: JS_VALUE_UNDEFINED }
    while (true) {
        let step: IteratorStep
        if (sent.kind === 'value') {
            step = inner.next(argument, sent.value, 'yield*')
        } else if (sent.kind === 'throw') {
            if (!inner.throw) {
                inner.return?.(argument, JS_VALUE_UNDEFINED, 'yield*')
                return this.throwError(node, 'TypeError', "The iterator does not provide a 'throw' method")
            }
            step = inner.throw(argument, sent.value, 'yield*')
        } else {
            // return(value) goes to the inner iterator first: when it is done too, this generator returns.
            step = inner.return ? inner.return(argument, sent.value, 'yield*') : { done: true, value: sent.value }
            if (step.done) {
                receive.call(this, node, { kind: 'return', value: step.value })
            }
        }
        if (step.done) {
            this.pushMemval(step.value)
            return
        }
        sent = yield { kind: 'yield', value: step.value, node }
    }
}
