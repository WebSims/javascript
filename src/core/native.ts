import { JSValue, PrimitiveValue } from '@/core/types'

// What the files of built-ins beside builtins.ts share. The call a built-in gets and the small
// helpers are in nativeCall.ts.
export { UNDEFINED, arg, isUndefined } from '@/core/nativeCall'
export type { Native, NativeCall } from '@/core/nativeCall'

export const isNullish = (value: JSValue) => value.type === 'primitive' && (value.value === undefined || value.value === null)

// What a file of built-ins adds to the lists in builtins.ts.
export type BuiltinObject = {
    name: string
    methods: string[]
    values?: Record<string, PrimitiveValue>
    // properties that run a built-in function when they are read, like the size of a Map: `get <name>.<key>` in NATIVES
    getters?: string[]
    // an object that can also be called
    callable?: boolean
}

export type BuiltinFunction = {
    name: string
    methods?: string[]
    values?: Record<string, PrimitiveValue>
    prototype?: string
}
