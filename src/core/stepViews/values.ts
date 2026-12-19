import { ExecStep, Heap, HeapObject, JSValue, Scope } from '@/core/types'
import type { Shown, ValueType } from '@/core/stepViews/types'
import { keyLabel } from '@/core/keys'

// Values, as text and by type.

export const isTdz = (value: JSValue) => value.type === 'primitive' && value.value === 'not_initialized'

const pad = (value: number) => String(value).padStart(2, '0')

// A date the way a person writes it: 2024-03-10, with the time when it is not midnight.
const formatDate = (time: number) => {
    if (Number.isNaN(time)) return 'Invalid Date'
    const date = new Date(time)
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    const seconds = date.getSeconds() || date.getMilliseconds() ? `:${pad(date.getSeconds())}` : ''
    const clock = date.getHours() || date.getMinutes() || seconds ? ` ${pad(date.getHours())}:${pad(date.getMinutes())}${seconds}` : ''
    return `Date ${day}${clock}`
}

// An object that is one value to the reader, like a regular expression or a date: it is shown
// by its text, where it is used, and not as an object with properties.
export const writtenObject = (object: HeapObject | undefined): string | undefined => {
    if (object?.regex) return `/${object.regex.source}/${object.regex.flags}`
    if (object?.date !== undefined) return formatDate(object.date)
    return undefined
}

export const formatValue = (value: JSValue | undefined, heap: Heap, depth = 0): string => {
    if (!value) return 'undefined'
    if (value.type === 'primitive') {
        const raw = value.value
        if (typeof raw === 'string') return JSON.stringify(raw)
        if (raw === null) return 'null'
        if (raw === undefined) return 'undefined'
        if (typeof raw === 'bigint') return `${raw}n`
        return String(raw)
    }
    const object = heap[value.ref]
    if (!object) return '…'
    if (object.type === 'function') return object.classNode ? 'class' : 'function'
    if (object.builtin) return object.builtin
    const written = writtenObject(object)
    if (written) return written
    if (object.made) return object.made === 'iterator' ? 'an iterator' : 'a generator'
    if (depth > 0) return object.type === 'array' ? '[…]' : '{…}'
    if (object.type === 'array') {
        return `[${object.elements.map(element => formatValue(element, heap, depth + 1)).join(', ')}]`
    }
    const entries = Object.entries(object.properties)
    if (entries.length === 0) return '{}'
    return `{ ${entries.map(([key, item]) => `${keyLabel(key)}: ${formatValue(item, heap, depth + 1)}`).join(', ')} }`
}

// A printed line: texts as they are, other values as they look in code.
export const formatPrint = (values: JSValue[], heap: Heap) => values
    .map(item => item.type === 'primitive' && typeof item.value === 'string' ? item.value : formatValue(item, heap))
    .join(' ')

// Short form for code and titles: objects and arrays are named, not spelled out
export const formatShort = (value: JSValue | undefined, heap: Heap) => {
    if (value?.type === 'reference') {
        const object = heap[value.ref]
        if (object?.builtin && object.type !== 'function') return object.builtin
        if (writtenObject(object)) return formatValue(value, heap)
        if (object?.made) return object.made
        if (object?.type === 'array') return 'array'
        if (object?.type === 'object') return 'object'
    }
    return formatValue(value, heap)
}

export const isFunctionValue = (value: JSValue | undefined, heap: Heap) =>
    value?.type === 'reference' && heap[value.ref]?.type === 'function'

export const isClassValue = (value: JSValue | undefined, heap: Heap) => {
    const object = value?.type === 'reference' ? heap[value.ref] : undefined
    return object?.type === 'function' && Boolean(object.classNode)
}

// Part of JavaScript itself, like console, Math or a class's prototype: not drawn as the program's own.
export const isBuiltin = (value: JSValue | undefined, heap: Heap) =>
    value?.type === 'reference' && Boolean(heap[value.ref]?.builtin)

// A regular expression or a date: see writtenObject.
export const isWritten = (value: JSValue | undefined, heap: Heap) =>
    value?.type === 'reference' && writtenObject(heap[value.ref]) !== undefined

export const getValueType = (value: JSValue | undefined, heap: Heap): ValueType => {
    if (!value) return 'undefined'
    if (value.type === 'reference') {
        const object = heap[value.ref]
        if (object?.type === 'function') return 'function'
        return object?.type === 'array' ? 'array' : 'object'
    }
    const raw = value.value
    if (raw === null) return 'null'
    if (typeof raw === 'string') return 'string'
    if (typeof raw === 'boolean') return 'boolean'
    if (typeof raw === 'number' || typeof raw === 'bigint') return 'number'
    return 'undefined'
}

export type Memory = ExecStep['memorySnapshot']

export const isEmptyScope = (scope: Scope) => Object.keys(scope.variables).length === 0

// The numbers of the kept scopes that hold a variable, by scope id, in the order they ended.
export type KeptNumbers = { get: (id: number) => number | undefined }

// The value as the stage shows it. Only objects and arrays keep their `ref`: it says which one it is.
// A function written in a scope that has ended carries the number of that kept memory.
export const showValue = (value: JSValue | undefined, { heap, ended }: Memory, numbers: KeptNumbers): Shown => {
    const type = getValueType(value, heap)
    const shown: Shown = { text: formatShort(value, heap), type }
    if (value?.type !== 'reference') return shown
    const object = heap[value.ref]
    // An iterator or a generator is shown by its word alone: it has no keys to look at.
    if (type !== 'function' && !isBuiltin(value, heap) && !isWritten(value, heap) && !object?.made) shown.ref = value.ref
    if (object?.type === 'function') {
        // The nearest scope around the function's code that has ended and holds a variable.
        let scope: Scope | undefined = ended[object.scopeId]
        while (scope && isEmptyScope(scope)) scope = scope.parentId === null ? undefined : ended[scope.parentId]
        if (scope) shown.keeps = numbers.get(scope.id)
    }
    return shown
}
