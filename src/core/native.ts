import * as ESTree from 'estree'
import Simulator from '@/core/simulator'
import { JS_VALUE_UNDEFINED, JSValue, PrimitiveValue } from '@/core/types'

// What every built-in function gets when it is called, and the small helpers they share.
// The built-ins themselves are in builtins.ts and the files beside it.

export type NativeCall = {
    args: JSValue[]
    thisValue: JSValue
    // the call in the code, for the steps of functions it calls and for errors
    node: ESTree.Node
    // called with `new`
    isNew: boolean
}

export type Native = (this: Simulator, call: NativeCall) => JSValue

export const UNDEFINED = JS_VALUE_UNDEFINED

export const arg = (call: NativeCall, position: number): JSValue => call.args[position] ?? UNDEFINED

export const isUndefined = (value: JSValue) => value.type === 'primitive' && value.value === undefined

export const isNullish = (value: JSValue) => value.type === 'primitive' && (value.value === undefined || value.value === null)

// What a file of built-ins adds to the lists in builtins.ts.
export type BuiltinObject = {
    name: string
    methods: string[]
    values?: Record<string, PrimitiveValue>
    // properties that run a built-in function when they are read, like the size of a Map: `get <name>.<key>` in NATIVES
    getters?: string[]
}

export type BuiltinFunction = {
    name: string
    methods?: string[]
    values?: Record<string, PrimitiveValue>
    prototype?: string
}
