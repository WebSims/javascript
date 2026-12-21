import * as ESTree from 'estree'
import type Simulator from '@/core/simulator'
import { JS_VALUE_UNDEFINED, JSValue, JSValueReference, PrimitiveValue } from '@/core/types'

// What every built-in function is given when it is called, and the small helpers they share.

export type NativeCall = {
    args: JSValue[]
    thisValue: JSValue
    // the call in the code, for the steps of functions it calls and for errors
    node: ESTree.Node
    // called with `new`
    isNew: boolean
    // the built-in function that is called
    callee?: JSValueReference
}

export type Native = (this: Simulator, call: NativeCall) => JSValue

export const UNDEFINED = JS_VALUE_UNDEFINED

export const arg = (call: NativeCall, position: number): JSValue => call.args[position] ?? UNDEFINED

export const isUndefined = (value: JSValue) => value.type === 'primitive' && value.value === undefined

// JavaScript's own value for a primitive, so its own methods can run on it.
export function toRaw(this: Simulator, value: JSValue): PrimitiveValue {
    // An object is asked for its plain value: its own valueOf() or toString(), or its text.
    return value.type === 'primitive' ? value.value : this.toPrimitive(value)
}

// Whether `error` is the host's own "the stack is full", in the simulator's code and not in
// the program's. After it, memory may be half changed, so the run cannot go on.
export const isHostOverflow = (error: unknown) => error instanceof Error
    && (error.name === 'InternalError' || (error.name === 'RangeError' && error.message.includes('call stack')))

// The errors JavaScript's own code throws, by name. An error of the simulator itself has
// another name and is never taken for one of the program's.
const OWN_ERRORS = ['TypeError', 'RangeError', 'SyntaxError', 'URIError']

// Runs a piece of JavaScript's own code for a built-in. When that throws, the program gets the
// same error, where it can catch it. Functions of the program must not run in here.
export const runOwn = <T>(simulator: Simulator, node: ESTree.Node, run: () => T): T => {
    try {
        return run()
    } catch (error) {
        if (error instanceof Error && OWN_ERRORS.includes(error.name) && !isHostOverflow(error)) {
            return simulator.throwError(node, error.name, error.message)
        }
        throw error
    }
}
