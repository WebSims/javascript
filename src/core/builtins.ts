import Simulator, { primitive } from '@/core/simulator'
import { ArrayObject, HEAP_OBJECT_TYPE, HeapRef, JSValue, JSValueReference, PrimitiveValue } from '@/core/types'
import { BuiltinFunction, BuiltinObject, Native, NativeCall, UNDEFINED, arg, isUndefined } from '@/core/native'
import { OBJECT_NATIVES, OBJECT_METHODS, OBJECT_PROTOTYPE_METHODS } from '@/core/objectNatives'
import { SYMBOL_NATIVES, SYMBOL_BUILTINS } from '@/core/symbolNatives'
import { COLLECTION_NATIVES, COLLECTION_BUILTINS, COLLECTION_NAMES } from '@/core/collectionNatives'
import { createIterator } from '@/core/iteration'
import { ITERATOR_KEY, ITERATOR_METHOD } from '@/core/keys'

export { COLLECTION_NAMES }

// What JavaScript provides before any code runs: console, Math, the methods of arrays and texts,
// and a few global functions. Each built-in function is a function object in the heap whose
// `native` names an entry of NATIVES below, the code that runs when it is called.

// JavaScript's own value for a primitive, so its own methods can run on it.
function toRaw(this: Simulator, value: JSValue): PrimitiveValue {
    return value.type === 'primitive' ? value.value : this.toString(value)
}

// The array a method like push() is called on, with its ref. It reads the array as it is at
// that moment, and leaves the array itself alone: memory holds only what the program put there.
function thisArray(this: Simulator, call: NativeCall, method: string): ArrayObject & { ref: HeapRef } {
    const object = call.thisValue.type === 'reference' ? this.getHeapObject(call.thisValue.ref) : null
    if (!object || object.type !== HEAP_OBJECT_TYPE.ARRAY) {
        return this.throwError(call.node, 'TypeError', `${method} can only be used on an array`)
    }
    return {
        ref: (call.thisValue as JSValueReference).ref,
        type: object.type,
        get properties() { return object.properties },
        get elements() { return object.elements },
    }
}

// The array a method like push() is about to change. A frozen array cannot change at all, and
// a sealed or closed one cannot grow or shrink: that is an error, as in JavaScript.
function changingArray(this: Simulator, call: NativeCall, method: string, change: 'add' | 'remove' | 'write'): ArrayObject & { ref: HeapRef } {
    const array = thisArray.call(this, call, method)
    const locked = this.getHeapObject(array.ref).locked
    if (!locked) return array
    const length = array.elements.length
    if (change === 'add') this.throwError(call.node, 'TypeError', `Cannot add property ${length}, object is not extensible`)
    if (change === 'remove' && length > 0 && (locked === 'frozen' || locked === 'sealed')) {
        this.throwError(call.node, 'TypeError', `Cannot delete property '${length - 1}' of [object Array]`)
    }
    if (change === 'write' && length > 0 && locked === 'frozen') {
        this.throwError(call.node, 'TypeError', `Cannot assign to read only property '0' of object '[object Array]'`)
    }
    return array
}

// The function given to a method like map(): it must be a function.
function callbackOf(this: Simulator, call: NativeCall): JSValueReference {
    const fn = arg(call, 0)
    if (!this.isCallable(fn)) {
        return this.throwError(call.node, 'TypeError', `${this.describeValue(fn)} is not a function`)
    }
    return fn
}

// Calls the function given to an array method once for an item: fn(item, index, array).
function callForItem(this: Simulator, call: NativeCall, method: string, fn: JSValueReference, item: JSValue, index: number, extra: JSValue[] = []) {
    return this.callValue(call.node, fn, [...extra, item, primitive(index), call.thisValue], arg(call, 1), method)
}

const sameValueZero = (a: JSValue, b: JSValue) => {
    if (a.type === 'reference' || b.type === 'reference') return a.type === b.type && (a as JSValueReference).ref === (b as JSValueReference).ref
    return a.value === b.value || (Number.isNaN(a.value) && Number.isNaN(b.value))
}

const strictEqual = (a: JSValue, b: JSValue) =>
    a.type === 'reference' || b.type === 'reference'
        ? a.type === b.type && (a as JSValueReference).ref === (b as JSValueReference).ref
        : a.value === b.value

// A position argument like the 1 in slice(1): negative counts from the end.
const toPosition = (value: number, length: number) => {
    if (Number.isNaN(value)) return 0
    const whole = Math.trunc(value)
    return whole < 0 ? Math.max(length + whole, 0) : Math.min(whole, length)
}

function positionArg(this: Simulator, call: NativeCall, position: number, length: number, fallback: number) {
    const value = arg(call, position)
    return isUndefined(value) ? fallback : toPosition(this.toNumber(value), length)
}

// Runs a method of JavaScript's own String.prototype or Number.prototype on a primitive.
const primitiveMethod = (method: string): Native => function (call) {
    const target = toRaw.call(this, call.thisValue) as unknown as Record<string, (...args: unknown[]) => unknown>
    if (call.thisValue.type === 'primitive' && (call.thisValue.value === null || call.thisValue.value === undefined)) {
        this.throwError(call.node, 'TypeError', `Cannot read properties of ${String(call.thisValue.value)}`)
    }
    const args = call.args.map(item => toRaw.call(this, item))
    let result: unknown
    try {
        result = target[method](...args)
    } catch (error) {
        return this.throwError(call.node, error instanceof RangeError ? 'RangeError' : 'TypeError', error instanceof Error ? error.message : String(error))
    }
    return this.fromRaw(result)
}

// Runs one of JavaScript's own math functions on numbers.
const mathFunction = (name: keyof Math): Native => function (call) {
    const fn = Math[name] as unknown as (...args: number[]) => number
    return primitive(fn(...call.args.map(item => this.toNumber(item))))
}

function sortItems(this: Simulator, call: NativeCall, items: JSValue[], method: string): JSValue[] {
    const compare = arg(call, 0)
    const hasCompare = !isUndefined(compare)
    if (hasCompare && !this.isCallable(compare)) {
        this.throwError(call.node, 'TypeError', 'The comparison function must be either a function or undefined')
    }
    // undefined always goes last, as in JavaScript.
    const defined = items.filter(item => !isUndefined(item))
    const undefinedCount = items.length - defined.length
    // A stable merge sort, so the steps of the comparing function are the same every run.
    const merge = (list: JSValue[]): JSValue[] => {
        if (list.length < 2) return list
        const middle = Math.floor(list.length / 2)
        const left = merge(list.slice(0, middle))
        const right = merge(list.slice(middle))
        const result: JSValue[] = []
        while (left.length && right.length) {
            let order: number
            if (hasCompare) {
                const answer = this.callValue(call.node, compare as JSValueReference, [left[0], right[0]], UNDEFINED, method)
                order = this.toNumber(answer)
            } else {
                const a = this.toString(left[0])
                const b = this.toString(right[0])
                order = a < b ? -1 : a > b ? 1 : 0
            }
            result.push(order > 0 ? right.shift() as JSValue : left.shift() as JSValue)
        }
        return [...result, ...left, ...right]
    }
    return [...merge(defined), ...Array(undefinedCount).fill(UNDEFINED)]
}

function flatten(this: Simulator, items: JSValue[], depth: number): JSValue[] {
    return items.flatMap(item => {
        if (depth > 0 && item.type === 'reference') {
            const object = this.getHeapObject(item.ref)
            if (object.type === HEAP_OBJECT_TYPE.ARRAY) return flatten.call(this, object.elements, depth - 1)
        }
        return [item]
    })
}

// list.values(), list.keys() and list.entries(): an iterator over the array as it is when each
// item is asked for.
const arrayIterator = (kind: 'values' | 'keys' | 'entries'): Native => function (call) {
    const array = thisArray.call(this, call, kind)
    let index = 0
    return createIterator.call(this, () => {
        if (index >= array.elements.length) return null
        const position = index++
        if (kind === 'keys') return primitive(position)
        const item = array.elements[position] ?? UNDEFINED
        return kind === 'values' ? item : this.createArray([primitive(position), item])
    })
}

// next(), return() and throw() of an iterator or generator of JavaScript's own: each asks it
// for a step and gives the answer back as an object, { value, done }.
const iteratorMethod = (name: 'next' | 'return' | 'throw'): Native => function (call) {
    const ask = call.thisValue.type === 'reference' ? this.getNativeIterator(call.thisValue.ref)?.[name] : undefined
    if (!ask) return this.throwError(call.node, 'TypeError', `${name} can only be used on ${name === 'next' ? 'an iterator' : 'a generator'}`)
    const step = ask(call.node, arg(call, 0))
    return this.createObject({ value: step.value, done: primitive(step.done) })
}

function makeError(this: Simulator, call: NativeCall, name: string): JSValue {
    const message = arg(call, 0)
    return this.createError(name, isUndefined(message) ? '' : this.toString(message))
}

// Shows the values in the console. It gives back nothing.
const print = (type: 'log' | 'info' | 'warn' | 'error' | 'debug'): Native => function (call) {
    this.addConsoleOutput(type, call.args)
    return UNDEFINED
}

export const NATIVES: Record<string, Native> = {
    /* console */
    'console.log': print('log'),
    'console.info': print('info'),
    'console.warn': print('warn'),
    'console.error': print('error'),
    'console.debug': print('debug'),

    /* Math */
    ...Object.fromEntries((['abs', 'ceil', 'floor', 'round', 'trunc', 'sign', 'sqrt', 'cbrt', 'pow', 'max', 'min', 'hypot', 'log', 'log2', 'log10', 'exp', 'sin', 'cos', 'tan', 'atan', 'atan2'] as (keyof Math)[])
        .map(name => [`Math.${String(name)}`, mathFunction(name)])),
    'Math.random': function () { return primitive(Math.random()) },

    /* functions any code can call by name */
    'parseInt': function (call) { return primitive(parseInt(this.toString(arg(call, 0)), isUndefined(arg(call, 1)) ? undefined : this.toNumber(arg(call, 1)))) },
    'parseFloat': function (call) { return primitive(parseFloat(this.toString(arg(call, 0)))) },
    'isNaN': function (call) { return primitive(Number.isNaN(this.toNumber(arg(call, 0)))) },
    'isFinite': function (call) { return primitive(Number.isFinite(this.toNumber(arg(call, 0)))) },
    'Number': function (call) { return primitive(call.args.length ? this.toNumber(arg(call, 0)) : 0) },
    'String': function (call) { return primitive(call.args.length ? this.toString(arg(call, 0)) : '') },
    'Boolean': function (call) { return primitive(this.toBoolean(arg(call, 0))) },
    'Array': function (call) {
        const length = arg(call, 0)
        if (call.args.length === 1 && length.type === 'primitive' && typeof length.value === 'number') {
            if (!Number.isInteger(length.value) || length.value < 0) return this.throwError(call.node, 'RangeError', 'Invalid array length')
            return this.createArray(Array(length.value).fill(UNDEFINED))
        }
        return this.createArray([...call.args])
    },
    'Object': function (call) {
        const value = arg(call, 0)
        return value.type === 'reference' ? value : this.createObject({})
    },
    'Number.isInteger': function (call) { return primitive(Number.isInteger(toRaw.call(this, arg(call, 0)))) },
    'Number.isNaN': function (call) { return primitive(Number.isNaN(toRaw.call(this, arg(call, 0)))) },
    'Number.isFinite': function (call) { return primitive(Number.isFinite(toRaw.call(this, arg(call, 0)))) },
    'Number.isSafeInteger': function (call) { return primitive(Number.isSafeInteger(toRaw.call(this, arg(call, 0)))) },
    'Number.parseInt': function (call) { return NATIVES.parseInt.call(this, call) },
    'Number.parseFloat': function (call) { return NATIVES.parseFloat.call(this, call) },

    /* numbers, texts and booleans */
    ...Object.fromEntries(['toFixed', 'toPrecision', 'toString'].map(name => [`Number.prototype.${name}`, primitiveMethod(name)])),
    ...Object.fromEntries([
        'at', 'charAt', 'charCodeAt', 'codePointAt', 'concat', 'endsWith', 'includes', 'indexOf', 'lastIndexOf', 'padEnd', 'padStart',
        'repeat', 'replace', 'replaceAll', 'slice', 'split', 'startsWith', 'substring', 'toLowerCase', 'toUpperCase', 'trim', 'trimEnd',
        'trimStart', 'toString',
    ].map(name => [`String.prototype.${name}`, primitiveMethod(name)])),
    'Boolean.prototype.toString': primitiveMethod('toString'),

    /* arrays */
    'Array.isArray': function (call) {
        const value = arg(call, 0)
        return primitive(value.type === 'reference' && this.getHeapObject(value.ref).type === HEAP_OBJECT_TYPE.ARRAY)
    },
    'Array.of': function (call) { return this.createArray([...call.args]) },
    'Array.from': function (call) {
        const source = arg(call, 0)
        // Something with a length and numbered items, but no iterator, is read by position.
        const isArrayLike = source.type === 'reference' && !this.isCallable(this.readProperty(source, ITERATOR_KEY))
        const items = isArrayLike
            ? Array.from({ length: this.toNumber(this.readProperty(source, 'length')) || 0 }, (_, index) => this.readProperty(source, String(index)))
            : this.iterate(call.node, source, 'Array.from')
        const fn = arg(call, 1)
        if (this.isCallable(fn)) {
            return this.createArray(items.map((item, index) => this.callValue(call.node, fn, [item, primitive(index)], UNDEFINED, 'Array.from')))
        }
        return this.createArray(items)
    },
    'Array.prototype.push': function (call) {
        const array = changingArray.call(this, call, 'push', 'add')
        call.args.forEach(item => this.writeProperty(array.ref, String(array.elements.length), item))
        return primitive(array.elements.length)
    },
    'Array.prototype.pop': function (call) {
        const array = changingArray.call(this, call, 'pop', 'remove')
        if (!array.elements.length) return UNDEFINED
        const last = array.elements[array.elements.length - 1]
        this.writeProperty(array.ref, 'length', primitive(array.elements.length - 1))
        return last
    },
    'Array.prototype.shift': function (call) {
        const array = changingArray.call(this, call, 'shift', 'write')
        if (!array.elements.length) return UNDEFINED
        const [first, ...rest] = array.elements
        this.replaceElements(array.ref, rest)
        return first
    },
    'Array.prototype.unshift': function (call) {
        const array = changingArray.call(this, call, 'unshift', 'add')
        this.replaceElements(array.ref, [...call.args, ...array.elements])
        return primitive(array.elements.length)
    },
    'Array.prototype.splice': function (call) {
        const array = changingArray.call(this, call, 'splice', 'write')
        const length = array.elements.length
        const start = positionArg.call(this, call, 0, length, 0)
        const count = call.args.length < 2 ? length - start : Math.min(Math.max(Math.trunc(this.toNumber(arg(call, 1))) || 0, 0), length - start)
        const elements = [...array.elements]
        const removed = elements.splice(start, call.args.length === 0 ? 0 : count, ...call.args.slice(2))
        this.replaceElements(array.ref, elements)
        return this.createArray(removed)
    },
    'Array.prototype.slice': function (call) {
        const array = thisArray.call(this, call, 'slice')
        const length = array.elements.length
        return this.createArray(array.elements.slice(positionArg.call(this, call, 0, length, 0), positionArg.call(this, call, 1, length, length)))
    },
    'Array.prototype.concat': function (call) {
        const array = thisArray.call(this, call, 'concat')
        const items = [...array.elements]
        for (const value of call.args) {
            const object = value.type === 'reference' ? this.getHeapObject(value.ref) : null
            if (object?.type === HEAP_OBJECT_TYPE.ARRAY) items.push(...object.elements)
            else items.push(value)
        }
        return this.createArray(items)
    },
    'Array.prototype.join': function (call) {
        const array = thisArray.call(this, call, 'join')
        const separator = isUndefined(arg(call, 0)) ? ',' : this.toString(arg(call, 0))
        return primitive(array.elements.map(item => item.type === 'primitive' && (item.value === null || item.value === undefined) ? '' : this.toString(item)).join(separator))
    },
    'Array.prototype.toString': function (call) {
        const array = thisArray.call(this, call, 'toString')
        return primitive(this.toString({ type: 'reference', ref: array.ref }))
    },
    'Array.prototype.reverse': function (call) {
        const array = changingArray.call(this, call, 'reverse', 'write')
        this.replaceElements(array.ref, [...array.elements].reverse())
        return call.thisValue
    },
    'Array.prototype.indexOf': function (call) {
        const array = thisArray.call(this, call, 'indexOf')
        const from = positionArg.call(this, call, 1, array.elements.length, 0)
        return primitive(array.elements.findIndex((item, index) => index >= from && strictEqual(item, arg(call, 0))))
    },
    'Array.prototype.lastIndexOf': function (call) {
        const array = thisArray.call(this, call, 'lastIndexOf')
        return primitive(array.elements.map((item, index) => strictEqual(item, arg(call, 0)) ? index : -1).reduce((a, b) => Math.max(a, b), -1))
    },
    'Array.prototype.includes': function (call) {
        const array = thisArray.call(this, call, 'includes')
        return primitive(array.elements.some(item => sameValueZero(item, arg(call, 0))))
    },
    'Array.prototype.at': function (call) {
        const array = thisArray.call(this, call, 'at')
        const index = Math.trunc(this.toNumber(arg(call, 0))) || 0
        return array.elements[index < 0 ? array.elements.length + index : index] ?? UNDEFINED
    },
    'Array.prototype.fill': function (call) {
        const array = changingArray.call(this, call, 'fill', 'write')
        const length = array.elements.length
        const start = positionArg.call(this, call, 1, length, 0)
        const end = positionArg.call(this, call, 2, length, length)
        this.replaceElements(array.ref, array.elements.map((item, index) => index >= start && index < end ? arg(call, 0) : item))
        return call.thisValue
    },
    'Array.prototype.flat': function (call) {
        const array = thisArray.call(this, call, 'flat')
        const depth = isUndefined(arg(call, 0)) ? 1 : this.toNumber(arg(call, 0))
        return this.createArray(flatten.call(this, array.elements, depth))
    },
    'Array.prototype.sort': function (call) {
        const array = changingArray.call(this, call, 'sort', 'write')
        this.replaceElements(array.ref, sortItems.call(this, call, [...array.elements], 'sort'))
        return call.thisValue
    },
    'Array.prototype.forEach': function (call) {
        const array = thisArray.call(this, call, 'forEach')
        const fn = callbackOf.call(this, call)
        for (let index = 0; index < array.elements.length; index++) callForItem.call(this, call, 'forEach', fn, array.elements[index], index)
        return UNDEFINED
    },
    'Array.prototype.map': function (call) {
        const array = thisArray.call(this, call, 'map')
        const fn = callbackOf.call(this, call)
        const length = array.elements.length
        const results: JSValue[] = []
        for (let index = 0; index < length; index++) results.push(callForItem.call(this, call, 'map', fn, array.elements[index] ?? UNDEFINED, index))
        return this.createArray(results)
    },
    'Array.prototype.filter': function (call) {
        const array = thisArray.call(this, call, 'filter')
        const fn = callbackOf.call(this, call)
        const length = array.elements.length
        const kept: JSValue[] = []
        for (let index = 0; index < length; index++) {
            const item = array.elements[index] ?? UNDEFINED
            if (this.toBoolean(callForItem.call(this, call, 'filter', fn, item, index))) kept.push(item)
        }
        return this.createArray(kept)
    },
    'Array.prototype.flatMap': function (call) {
        const array = thisArray.call(this, call, 'flatMap')
        const fn = callbackOf.call(this, call)
        const length = array.elements.length
        const results: JSValue[] = []
        for (let index = 0; index < length; index++) results.push(callForItem.call(this, call, 'flatMap', fn, array.elements[index] ?? UNDEFINED, index))
        return this.createArray(flatten.call(this, results, 1))
    },
    'Array.prototype.find': function (call) {
        const array = thisArray.call(this, call, 'find')
        const fn = callbackOf.call(this, call)
        for (let index = 0; index < array.elements.length; index++) {
            const item = array.elements[index] ?? UNDEFINED
            if (this.toBoolean(callForItem.call(this, call, 'find', fn, item, index))) return item
        }
        return UNDEFINED
    },
    'Array.prototype.findIndex': function (call) {
        const array = thisArray.call(this, call, 'findIndex')
        const fn = callbackOf.call(this, call)
        for (let index = 0; index < array.elements.length; index++) {
            if (this.toBoolean(callForItem.call(this, call, 'findIndex', fn, array.elements[index] ?? UNDEFINED, index))) return primitive(index)
        }
        return primitive(-1)
    },
    'Array.prototype.findLast': function (call) {
        const array = thisArray.call(this, call, 'findLast')
        const fn = callbackOf.call(this, call)
        for (let index = array.elements.length - 1; index >= 0; index--) {
            const item = array.elements[index] ?? UNDEFINED
            if (this.toBoolean(callForItem.call(this, call, 'findLast', fn, item, index))) return item
        }
        return UNDEFINED
    },
    'Array.prototype.some': function (call) {
        const array = thisArray.call(this, call, 'some')
        const fn = callbackOf.call(this, call)
        for (let index = 0; index < array.elements.length; index++) {
            if (this.toBoolean(callForItem.call(this, call, 'some', fn, array.elements[index] ?? UNDEFINED, index))) return primitive(true)
        }
        return primitive(false)
    },
    'Array.prototype.every': function (call) {
        const array = thisArray.call(this, call, 'every')
        const fn = callbackOf.call(this, call)
        for (let index = 0; index < array.elements.length; index++) {
            if (!this.toBoolean(callForItem.call(this, call, 'every', fn, array.elements[index] ?? UNDEFINED, index))) return primitive(false)
        }
        return primitive(true)
    },
    'Array.prototype.reduce': function (call) {
        const array = thisArray.call(this, call, 'reduce')
        const fn = callbackOf.call(this, call)
        let index = 0
        let total: JSValue
        if (call.args.length > 1) {
            total = arg(call, 1)
        } else {
            if (!array.elements.length) this.throwError(call.node, 'TypeError', 'Reduce of empty array with no initial value')
            total = array.elements[0]
            index = 1
        }
        for (; index < array.elements.length; index++) {
            total = this.callValue(call.node, fn, [total, array.elements[index] ?? UNDEFINED, primitive(index), call.thisValue], UNDEFINED, 'reduce')
        }
        return total
    },

    'Array.prototype.values': arrayIterator('values'),
    'Array.prototype.keys': arrayIterator('keys'),
    'Array.prototype.entries': arrayIterator('entries'),
    [`Array.prototype.${ITERATOR_METHOD}`]: arrayIterator('values'),

    /* iterators */
    [`String.prototype.${ITERATOR_METHOD}`]: function (call) {
        const letters = [...this.toString(call.thisValue)]
        let index = 0
        return createIterator.call(this, () => index < letters.length ? primitive(letters[index++]) : null)
    },
    'Iterator.prototype.next': iteratorMethod('next'),
    'Generator.prototype.next': iteratorMethod('next'),
    'Generator.prototype.return': iteratorMethod('return'),
    'Generator.prototype.throw': iteratorMethod('throw'),
    [`Generator.prototype.${ITERATOR_METHOD}`]: function (call) { return call.thisValue },
    // An iterator is its own iterator, so a for...of loop can go through it.
    [`Iterator.prototype.${ITERATOR_METHOD}`]: function (call) { return call.thisValue },

    /* objects */
    'Object.keys': function (call) { return this.createArray(this.getKeys(arg(call, 0)).map(key => primitive(key))) },
    'Object.values': function (call) {
        const value = arg(call, 0)
        return this.createArray(this.getKeys(value).map(key => this.readProperty(value, key)))
    },
    'Object.entries': function (call) {
        const value = arg(call, 0)
        // Each pair is made first, then the list that holds them.
        const pairs = this.getKeys(value).map(key => this.createArray([primitive(key), this.readProperty(value, key)]))
        return this.createArray(pairs)
    },
    'Object.assign': function (call) {
        const target = arg(call, 0)
        if (target.type !== 'reference') return this.throwError(call.node, 'TypeError', 'Cannot convert undefined or null to object')
        for (const source of call.args.slice(1)) {
            if (source.type !== 'reference') continue
            // Like `=` for each property: a setter of the target runs, a frozen target is an error.
            for (const key of this.getCopiedKeys(source)) this.setProperty(target, key, this.readProperty(source, key), call.node, true)
        }
        return target
    },
    'Object.fromEntries': function (call) {
        const properties: Record<string, JSValue> = {}
        for (const pair of this.iterate(call.node, arg(call, 0), 'Object.fromEntries')) {
            properties[this.toPropertyKey(this.readProperty(pair, '0'))] = this.readProperty(pair, '1')
        }
        return this.createObject(properties)
    },
    'Object.prototype.hasOwnProperty': function (call) {
        return primitive(this.hasOwnKey(call.thisValue, this.toPropertyKey(arg(call, 0))))
    },
    'Object.prototype.toString': function (call) { return primitive(this.describeReceiver(call.thisValue)) },
    ...OBJECT_NATIVES,
    ...SYMBOL_NATIVES,
    ...COLLECTION_NATIVES,

    /* functions */
    'Function.prototype.call': function (call) {
        if (!this.isCallable(call.thisValue)) return this.throwError(call.node, 'TypeError', 'call can only be used on a function')
        return this.callValue(call.node, call.thisValue, call.args.slice(1), arg(call, 0))
    },
    'Function.prototype.apply': function (call) {
        if (!this.isCallable(call.thisValue)) return this.throwError(call.node, 'TypeError', 'apply can only be used on a function')
        const list = arg(call, 1)
        const args = list.type === 'primitive' && (list.value === undefined || list.value === null) ? [] : this.iterate(call.node, list)
        return this.callValue(call.node, call.thisValue, args, arg(call, 0))
    },

    /* JSON */
    'JSON.stringify': function (call) {
        const indent = arg(call, 2)
        let raw: unknown
        try {
            raw = this.toRaw(arg(call, 0))
        } catch (error) {
            return this.throwError(call.node, 'TypeError', error instanceof Error ? error.message : String(error))
        }
        return primitive(JSON.stringify(raw, null, isUndefined(indent) ? undefined : toRaw.call(this, indent) as number | string))
    },
    'JSON.parse': function (call) {
        try {
            return this.fromRaw(JSON.parse(this.toString(arg(call, 0))))
        } catch (error) {
            return this.throwError(call.node, 'SyntaxError', error instanceof Error ? error.message : String(error))
        }
    },

    /* errors */
    'Error': function (call) { return makeError.call(this, call, 'Error') },
    'TypeError': function (call) { return makeError.call(this, call, 'TypeError') },
    'RangeError': function (call) { return makeError.call(this, call, 'RangeError') },
    'ReferenceError': function (call) { return makeError.call(this, call, 'ReferenceError') },
    'SyntaxError': function (call) { return makeError.call(this, call, 'SyntaxError') },
    'Error.prototype.toString': function (call) {
        const name = this.readProperty(call.thisValue, 'name')
        const message = this.readProperty(call.thisValue, 'message')
        const nameText = isUndefined(name) ? 'Error' : this.toString(name)
        const messageText = isUndefined(message) ? '' : this.toString(message)
        return primitive(nameText && messageText ? `${nameText}: ${messageText}` : nameText || messageText)
    },
}

// The built-in objects, by the names code uses for them, and the methods each one has.
// A method listed here must have an entry in NATIVES under `<object>.<method>`.
export const BUILTIN_OBJECTS: BuiltinObject[] = [
    { name: 'Object.prototype', methods: ['hasOwnProperty', 'toString', ...OBJECT_PROTOTYPE_METHODS] },
    { name: 'Function.prototype', methods: ['call', 'apply'] },
    { name: 'Array.prototype', methods: Object.keys(NATIVES).filter(key => key.startsWith('Array.prototype.')).map(key => key.slice(16)) },
    { name: 'String.prototype', methods: Object.keys(NATIVES).filter(key => key.startsWith('String.prototype.')).map(key => key.slice(17)) },
    { name: 'Number.prototype', methods: ['toFixed', 'toPrecision', 'toString'] },
    { name: 'Boolean.prototype', methods: ['toString'] },
    { name: 'Error.prototype', methods: ['toString'], values: { name: 'Error', message: '' } },
    { name: 'Iterator.prototype', methods: ['next', ITERATOR_METHOD] },
    { name: 'Generator.prototype', methods: ['next', 'return', 'throw', ITERATOR_METHOD] },
    { name: 'console', methods: ['log', 'info', 'warn', 'error', 'debug'] },
    {
        name: 'Math',
        methods: Object.keys(NATIVES).filter(key => key.startsWith('Math.')).map(key => key.slice(5)),
        values: { PI: Math.PI, E: Math.E, SQRT2: Math.SQRT2, LN2: Math.LN2, LN10: Math.LN10 },
    },
    { name: 'JSON', methods: ['stringify', 'parse'] },
    ...SYMBOL_BUILTINS.objects,
    ...COLLECTION_BUILTINS.objects,
]

// Built-in functions code can call by name. Some also hold other functions, like Number.isInteger.
export const BUILTIN_FUNCTIONS: BuiltinFunction[] = [
    { name: 'parseInt' },
    { name: 'parseFloat' },
    { name: 'isNaN' },
    { name: 'isFinite' },
    {
        name: 'Number',
        methods: ['isInteger', 'isNaN', 'isFinite', 'isSafeInteger', 'parseInt', 'parseFloat'],
        values: { MAX_SAFE_INTEGER: Number.MAX_SAFE_INTEGER, MIN_SAFE_INTEGER: Number.MIN_SAFE_INTEGER, EPSILON: Number.EPSILON, MAX_VALUE: Number.MAX_VALUE, MIN_VALUE: Number.MIN_VALUE },
        prototype: 'Number.prototype',
    },
    { name: 'String', prototype: 'String.prototype' },
    { name: 'Boolean', prototype: 'Boolean.prototype' },
    { name: 'Array', methods: ['isArray', 'of', 'from'], prototype: 'Array.prototype' },
    { name: 'Object', methods: ['keys', 'values', 'entries', 'assign', 'fromEntries', ...OBJECT_METHODS], prototype: 'Object.prototype' },
    { name: 'Error', prototype: 'Error.prototype' },
    { name: 'TypeError', prototype: 'TypeError.prototype' },
    { name: 'RangeError', prototype: 'RangeError.prototype' },
    { name: 'ReferenceError', prototype: 'ReferenceError.prototype' },
    { name: 'SyntaxError', prototype: 'SyntaxError.prototype' },
    ...SYMBOL_BUILTINS.functions,
    ...COLLECTION_BUILTINS.functions,
]

export const ERROR_TYPES = ['TypeError', 'RangeError', 'ReferenceError', 'SyntaxError']

// Built-in functions that also work with `new`.
export const CONSTRUCTORS = ['Error', ...ERROR_TYPES, 'Array', 'Object', ...COLLECTION_BUILTINS.constructors]
