import Simulator, { primitive } from '@/core/simulator'
import { PROMISE_NATIVES } from '@/core/promises'
import { ArrayObject, HEAP_OBJECT_TYPE, HeapRef, JSValue, JSValueReference, JS_VALUE_HOLE, JS_VALUE_UNDEFINED, Wrapped, isHole } from '@/core/types'
import { Native, NativeCall, UNDEFINED, arg, isUndefined, runOwn, toRaw } from '@/core/nativeCall'
import { REGEXP_NATIVES } from '@/core/regexp'
import { DATE_NATIVES, DATE_PROTOTYPE } from '@/core/date'
import { INTL_CONSTRUCTORS, INTL_NATIVES, INTL_OBJECTS } from '@/core/intl'
import { BuiltinFunction, BuiltinObject } from '@/core/native'
import { OBJECT_NATIVES } from '@/core/objectNatives'
import { JSON_NATIVES } from '@/core/jsonNatives'
import { SYMBOL_NATIVES, SYMBOL_BUILTINS } from '@/core/symbolNatives'
import { COLLECTION_NATIVES, COLLECTION_BUILTINS, COLLECTION_NAMES } from '@/core/collectionNatives'
import { createIterator } from '@/core/iteration'
import { ASYNC_ITERATOR_METHOD, ITERATOR_KEY, ITERATOR_METHOD } from '@/core/keys'

export { COLLECTION_NAMES }

// What JavaScript provides before any code runs: console, Math, the methods of arrays and texts,
// and a few global functions. Each built-in function is a function object in the heap whose
// `native` names an entry of NATIVES below, the code that runs when it is called.

// The array methods that change the array they are called on.
const CHANGING_METHODS = ['push', 'pop', 'shift', 'unshift', 'splice', 'reverse', 'fill', 'sort', 'copyWithin']

// The array a method like push() is called on, with its ref. It reads the array as it is at
// that moment, and leaves the array itself alone: memory holds only what the program put there.
function thisArray(this: Simulator, call: NativeCall, method: string): ArrayObject & { ref: HeapRef } {
    const object = call.thisValue.type === 'reference' ? this.getHeapObject(call.thisValue.ref) : null
    if (!object || object.type !== HEAP_OBJECT_TYPE.ARRAY) {
        return this.throwError(call.node, 'TypeError', `${method} can only be used on an array`)
    }
    if (object.locked === 'frozen' && CHANGING_METHODS.includes(method)) {
        // A frozen array can no longer be changed. The words are the ones JavaScript uses.
        const length = object.elements.length
        return this.throwError(call.node, 'TypeError', method === 'push' || method === 'unshift'
            ? `Cannot add property ${length}, object is not extensible`
            : method === 'pop' || method === 'shift'
                ? `Cannot delete property '${Math.max(length - 1, 0)}' of [object Array]`
                : "Cannot assign to read only property '0' of object '[object Array]'")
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

// The item at a position of an array, as code gets it: an empty position gives undefined.
const itemAt = (array: ArrayObject, index: number): JSValue => filled(array.elements[index] ?? UNDEFINED)

const filled = (item: JSValue): JSValue => isHole(item) ? UNDEFINED : item

// The item a method like forEach calls its function for, or null when the position is empty or
// no longer there: the function itself may have made the array shorter.
const heldAt = (array: ArrayObject, index: number): JSValue | null => {
    const item = array.elements[index] as JSValue | undefined
    return item === undefined || isHole(item) ? null : item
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
// `withObjects` hands an object among the arguments over as data, like the options of toLocaleString.
const primitiveMethod = (method: string, withObjects = false): Native => function (call) {
    const target = toRaw.call(this, call.thisValue) as unknown as Record<string, (...args: unknown[]) => unknown>
    if (call.thisValue.type === 'primitive' && (call.thisValue.value === null || call.thisValue.value === undefined)) {
        this.throwError(call.node, 'TypeError', `Cannot read properties of ${String(call.thisValue.value)}`)
    }
    const args = call.args.map(item => withObjects ? this.toRaw(item) : toRaw.call(this, item))
    return this.fromRaw(runOwn(this, call.node, () => target[method](...args)))
}

// Runs one of JavaScript's own functions that take a text and give a text, like encodeURIComponent.
const textFunction = (fn: (text: string) => string): Native => function (call) {
    const text = this.toString(arg(call, 0))
    return primitive(runOwn(this, call.node, () => fn(text)))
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
        // An empty position is left out.
        if (isHole(item)) return []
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
        const item = itemAt(array, position)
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

// next(), return() and throw() of an async generator: each gives a promise for the answer.
const asyncIteratorMethod = (name: 'next' | 'return' | 'throw'): Native => function (call) {
    const ask = call.thisValue.type === 'reference' ? this.getNativeAsyncIterator(call.thisValue.ref)?.[name] : undefined
    if (!ask) return this.throwError(call.node, 'TypeError', `${name} method called on incompatible receiver ${this.describeValue(call.thisValue)}`)
    return ask(call.node, arg(call, 0))
}

// An error as text, like `TypeError: x is not a function`.
function errorText(this: Simulator, error: JSValue): string {
    const name = this.readProperty(error, 'name')
    const message = this.readProperty(error, 'message')
    const nameText = isUndefined(name) ? 'Error' : this.toString(name)
    const messageText = isUndefined(message) ? '' : this.toString(message)
    return nameText && messageText ? `${nameText}: ${messageText}` : nameText || messageText
}

function makeError(this: Simulator, call: NativeCall, name: string): JSValue {
    const message = arg(call, 0)
    const options = arg(call, 1)
    const error = this.createError(name, isUndefined(message) ? undefined : this.toString(message))
    // new Error("…", { cause: earlier }) remembers the error that led to this one.
    if (options.type === 'reference' && this.hasOwnKey(options, 'cause')) {
        this.writeProperty(error.ref, 'cause', this.readProperty(options, 'cause'))
        this.setFlags(error.ref, 'cause', { hidden: true })
    }
    return error
}

// The value whose properties Object.keys and the like list. null and undefined have none to list.
function listable(this: Simulator, call: NativeCall): JSValue {
    const value = arg(call, 0)
    if (value.type === 'primitive' && (value.value === undefined || value.value === null)) {
        return this.throwError(call.node, 'TypeError', 'Cannot convert undefined or null to object')
    }
    return value
}

// A value as toLocaleString() writes it: a number the way the reader's language writes numbers.
function toLocaleText(this: Simulator, value: JSValue): string {
    if (value.type === 'primitive') {
        if (value.value === null || value.value === undefined) return ''
        return typeof value.value === 'number' || typeof value.value === 'bigint' ? value.value.toLocaleString() : String(value.value)
    }
    const object = this.getHeapObject(value.ref)
    if (object.type === HEAP_OBJECT_TYPE.ARRAY) return object.elements.map(item => toLocaleText.call(this, item)).join(',')
    if (object.date !== undefined) return new Date(object.date).toLocaleString()
    return this.toString(value)
}

// The function a method like bind() is called on.
function thisFunction(this: Simulator, call: NativeCall, method: string): JSValueReference {
    if (!this.isCallable(call.thisValue)) return this.throwError(call.node, 'TypeError', `${method} must be called on a function`)
    return call.thisValue
}

// Shows the values in the console. It gives back nothing.
const print = (type: 'log' | 'info' | 'warn' | 'error' | 'debug'): Native => function (call) {
    this.addConsoleOutput(type, call.args)
    return UNDEFINED
}

// The label of a counter or a stopwatch of the console: 'default' when none is given.
function consoleLabel(this: Simulator, call: NativeCall): string {
    const label = arg(call, 0)
    return isUndefined(label) ? 'default' : this.toString(label)
}

// console.timeEnd and console.timeLog: how long the stopwatch has run, on the simulator's own
// clock. Code takes no time there: only waiting for a timer does.
const printTime = (stops: boolean): Native => function (call) {
    const label = consoleLabel.call(this, call)
    const start = this.consoleState.timers.get(label)
    if (start === undefined) return UNDEFINED
    if (stops) this.consoleState.timers.delete(label)
    this.addConsoleOutput('log', [primitive(`${label}: ${this.getClock() - start}ms`), ...(stops ? [] : call.args.slice(1))])
    return UNDEFINED
}

const openGroup: Native = function (call) {
    if (call.args.length > 0) this.addConsoleOutput('log', call.args)
    this.consoleState.groups++
    return UNDEFINED
}

export const NATIVES: Record<string, Native> = {
    /* console */
    'console.log': print('log'),
    'console.info': print('info'),
    'console.warn': print('warn'),
    'console.error': print('error'),
    'console.debug': print('debug'),
    'console.dir': function (call) {
        this.addConsoleOutput('log', call.args.slice(0, 1))
        return UNDEFINED
    },
    // A list of objects as a table: a row per item, a column per property.
    'console.table': function (call) {
        const isData = arg(call, 0).type === 'reference' && !this.isCallable(arg(call, 0))
        this.addConsoleOutput(isData ? 'table' : 'log', isData ? call.args.slice(0, 2) : call.args)
        return UNDEFINED
    },
    'console.group': openGroup,
    'console.groupCollapsed': openGroup,
    'console.groupEnd': function () {
        this.consoleState.groups = Math.max(0, this.consoleState.groups - 1)
        return UNDEFINED
    },
    'console.count': function (call) {
        const label = consoleLabel.call(this, call)
        const count = (this.consoleState.counts.get(label) ?? 0) + 1
        this.consoleState.counts.set(label, count)
        this.addConsoleOutput('log', [primitive(`${label}: ${count}`)])
        return UNDEFINED
    },
    'console.countReset': function (call) {
        this.consoleState.counts.delete(consoleLabel.call(this, call))
        return UNDEFINED
    },
    // Prints only when the check fails.
    'console.assert': function (call) {
        if (this.toBoolean(arg(call, 0))) return UNDEFINED
        const [first, ...rest] = call.args.slice(1)
        const said = first?.type === 'primitive' && typeof first.value === 'string'
        this.addConsoleOutput('warn', said ? [primitive(`Assertion failed: ${String(first.value)}`), ...rest] : [primitive('Assertion failed'), ...call.args.slice(1)])
        return UNDEFINED
    },
    'console.time': function (call) {
        const label = consoleLabel.call(this, call)
        if (!this.consoleState.timers.has(label)) this.consoleState.timers.set(label, this.getClock())
        return UNDEFINED
    },
    'console.timeEnd': printTime(true),
    'console.timeLog': printTime(false),
    // The printed lines stay: every step can still be stepped back to.
    'console.clear': function () { return UNDEFINED },

    /* Math */
    ...Object.fromEntries(([
        'abs', 'ceil', 'floor', 'round', 'trunc', 'sign', 'sqrt', 'cbrt', 'pow', 'max', 'min', 'hypot', 'log', 'log2', 'log10', 'log1p', 'exp', 'expm1',
        'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh', 'fround', 'clz32', 'imul',
    ] as (keyof Math)[])
        .map(name => [`Math.${String(name)}`, mathFunction(name)])),
    'Math.random': function () {
        this.unseen++
        return primitive(Math.random())
    },

    /* functions any code can call by name */
    'parseInt': function (call) { return primitive(parseInt(this.toString(arg(call, 0)), isUndefined(arg(call, 1)) ? undefined : this.toNumber(arg(call, 1)))) },
    'parseFloat': function (call) { return primitive(parseFloat(this.toString(arg(call, 0)))) },
    'isNaN': function (call) { return primitive(Number.isNaN(this.toNumber(arg(call, 0)))) },
    'isFinite': function (call) { return primitive(Number.isFinite(this.toNumber(arg(call, 0)))) },
    // With `new` each of these three gives an object that wraps the plain value.
    'Number': function (call) {
        const value = call.args.length ? this.toNumber(arg(call, 0)) : 0
        return call.isNew ? this.createWrapper(value) : primitive(value)
    },
    'String': function (call) {
        const value = call.args.length ? this.toString(arg(call, 0)) : ''
        return call.isNew ? this.createWrapper(value) : primitive(value)
    },
    'Boolean': function (call) {
        const value = this.toBoolean(arg(call, 0))
        return call.isNew ? this.createWrapper(value) : primitive(value)
    },
    'Array': function (call) {
        const length = arg(call, 0)
        if (call.args.length === 1 && length.type === 'primitive' && typeof length.value === 'number') {
            if (!Number.isInteger(length.value) || length.value < 0 || length.value > 2 ** 32 - 1) return this.throwError(call.node, 'RangeError', 'Invalid array length')
            this.checkArrayLength(length.value)
            // Array(3): three positions, all empty.
            return this.createArray(Array(length.value).fill(JS_VALUE_HOLE), true)
        }
        return this.createArray([...call.args])
    },
    'Object': function (call) {
        const value = arg(call, 0)
        if (value.type === 'reference') return value
        // Object(5): the object around a plain value. Nothing to wrap gives an empty object.
        return value.value === undefined || value.value === null ? this.createObject({}) : this.createWrapper(value.value as Wrapped)
    },
    'Number.isInteger': function (call) { return primitive(Number.isInteger(toRaw.call(this, arg(call, 0)))) },
    'Number.isNaN': function (call) { return primitive(Number.isNaN(toRaw.call(this, arg(call, 0)))) },
    'Number.isFinite': function (call) { return primitive(Number.isFinite(toRaw.call(this, arg(call, 0)))) },
    'Number.isSafeInteger': function (call) { return primitive(Number.isSafeInteger(toRaw.call(this, arg(call, 0)))) },
    'Number.parseInt': function (call) { return NATIVES.parseInt.call(this, call) },
    'Number.parseFloat': function (call) { return NATIVES.parseFloat.call(this, call) },
    'BigInt': function (call) {
        const value = toRaw.call(this, arg(call, 0))
        return primitive(runOwn(this, call.node, () => BigInt(value as string | number | bigint | boolean)))
    },
    // alert, prompt, confirm: the boxes a browser shows on top of the page.
    'alert': function (call) {
        return this.showDialog('alert', call.args.length ? this.toString(arg(call, 0)) : '')
    },
    'prompt': function (call) {
        return this.showDialog('prompt', call.args.length ? this.toString(arg(call, 0)) : '', call.args.length > 1 ? this.toString(arg(call, 1)) : '')
    },
    'confirm': function (call) {
        return this.showDialog('confirm', call.args.length ? this.toString(arg(call, 0)) : '')
    },
    // structuredClone(user): a copy all the way down. Changing the copy never changes the original.
    'structuredClone': function (call) {
        if (!call.args.length) return this.throwError(call.node, 'TypeError', "Failed to execute 'structuredClone': 1 argument required, but only 0 present.")
        return this.cloneDeep(call.node, arg(call, 0))
    },
    'encodeURIComponent': textFunction(encodeURIComponent),
    'decodeURIComponent': textFunction(decodeURIComponent),
    'encodeURI': textFunction(encodeURI),
    'decodeURI': textFunction(decodeURI),
    'String.fromCharCode': function (call) { return primitive(String.fromCharCode(...call.args.map(item => this.toNumber(item)))) },
    'String.fromCodePoint': function (call) {
        const codes = call.args.map(item => this.toNumber(item))
        return primitive(runOwn(this, call.node, () => String.fromCodePoint(...codes)))
    },
    // String.raw`C:\new`: the text as it is written, where \n stays a backslash and an n.
    'String.raw': function (call) {
        const raw = this.readProperty(arg(call, 0), 'raw')
        const parts = isUndefined(raw) ? [] : this.iterate(call.node, raw).map(item => this.toString(item))
        return primitive(String.raw({ raw: parts }, ...call.args.slice(1).map(item => this.toString(item))))
    },

    /* numbers, texts and booleans */
    ...Object.fromEntries(['toFixed', 'toPrecision', 'toExponential', 'toString', 'valueOf'].map(name => [`Number.prototype.${name}`, primitiveMethod(name)])),
    'Number.prototype.toLocaleString': primitiveMethod('toLocaleString', true),
    ...Object.fromEntries([
        'at', 'charAt', 'charCodeAt', 'codePointAt', 'concat', 'endsWith', 'includes', 'indexOf', 'isWellFormed', 'lastIndexOf', 'normalize',
        'padEnd', 'padStart', 'repeat', 'slice', 'startsWith', 'substr', 'substring', 'toLocaleLowerCase', 'toLocaleUpperCase', 'toLowerCase',
        'toUpperCase', 'trim', 'trimEnd', 'trimLeft', 'trimRight', 'trimStart', 'toString', 'valueOf',
    ].map(name => [`String.prototype.${name}`, primitiveMethod(name)])),
    'String.prototype.localeCompare': primitiveMethod('localeCompare', true),
    'Boolean.prototype.toString': primitiveMethod('toString'),
    'Boolean.prototype.valueOf': primitiveMethod('valueOf'),
    'BigInt.prototype.toString': primitiveMethod('toString'),
    'BigInt.prototype.valueOf': primitiveMethod('valueOf'),
    'BigInt.prototype.toLocaleString': primitiveMethod('toLocaleString', true),
    // match, matchAll, replace, replaceAll, split and search of a text, and regular expressions
    ...REGEXP_NATIVES,
    ...DATE_NATIVES,
    ...INTL_NATIVES,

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
        return this.createArray(removed, true)
    },
    'Array.prototype.slice': function (call) {
        const array = thisArray.call(this, call, 'slice')
        const length = array.elements.length
        return this.createArray(array.elements.slice(positionArg.call(this, call, 0, length, 0), positionArg.call(this, call, 1, length, length)), true)
    },
    'Array.prototype.concat': function (call) {
        const array = thisArray.call(this, call, 'concat')
        const items = [...array.elements]
        for (const value of call.args) {
            const object = value.type === 'reference' ? this.getHeapObject(value.ref) : null
            if (object?.type === HEAP_OBJECT_TYPE.ARRAY) items.push(...object.elements)
            else items.push(value)
        }
        return this.createArray(items, true)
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
        return primitive(array.elements.findIndex((item, index) => index >= from && !isHole(item) && strictEqual(item, arg(call, 0))))
    },
    'Array.prototype.lastIndexOf': function (call) {
        const array = thisArray.call(this, call, 'lastIndexOf')
        const length = array.elements.length
        // The search goes backwards from `from`: a negative one counts from the end.
        let from = length - 1
        if (call.args.length > 1) {
            const given = Math.trunc(this.toNumber(arg(call, 1))) || 0
            from = given < 0 ? length + given : Math.min(given, length - 1)
        }
        for (let index = from; index >= 0; index--) {
            if (!isHole(array.elements[index]) && strictEqual(array.elements[index], arg(call, 0))) return primitive(index)
        }
        return primitive(-1)
    },
    'Array.prototype.includes': function (call) {
        const array = thisArray.call(this, call, 'includes')
        const from = positionArg.call(this, call, 1, array.elements.length, 0)
        return primitive(array.elements.some((item, index) => index >= from && sameValueZero(item, arg(call, 0))))
    },
    'Array.prototype.at': function (call) {
        const array = thisArray.call(this, call, 'at')
        const index = Math.trunc(this.toNumber(arg(call, 0))) || 0
        return itemAt(array, index < 0 ? array.elements.length + index : index)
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
        // The empty positions go to the end, and stay empty.
        const items = array.elements.filter(item => !isHole(item))
        const holes: JSValue[] = Array(array.elements.length - items.length).fill(JS_VALUE_HOLE)
        this.replaceElements(array.ref, [...sortItems.call(this, call, items, 'sort'), ...holes])
        return call.thisValue
    },
    'Array.prototype.forEach': function (call) {
        const array = thisArray.call(this, call, 'forEach')
        const fn = callbackOf.call(this, call)
        // The items the function adds while forEach runs are not visited: the length is read once.
        const length = array.elements.length
        for (let index = 0; index < length; index++) {
            const item = heldAt(array, index)
            if (item) callForItem.call(this, call, 'forEach', fn, item, index)
        }
        return UNDEFINED
    },
    'Array.prototype.map': function (call) {
        const array = thisArray.call(this, call, 'map')
        const fn = callbackOf.call(this, call)
        const length = array.elements.length
        const results: JSValue[] = []
        // An empty position is skipped, and stays empty in the new array.
        for (let index = 0; index < length; index++) {
            const item = heldAt(array, index)
            results.push(item ? filled(callForItem.call(this, call, 'map', fn, item, index)) : JS_VALUE_HOLE)
        }
        return this.createArray(results, true)
    },
    'Array.prototype.filter': function (call) {
        const array = thisArray.call(this, call, 'filter')
        const fn = callbackOf.call(this, call)
        const length = array.elements.length
        const kept: JSValue[] = []
        for (let index = 0; index < length; index++) {
            const item = heldAt(array, index)
            if (item && this.toBoolean(callForItem.call(this, call, 'filter', fn, item, index))) kept.push(item)
        }
        return this.createArray(kept)
    },
    'Array.prototype.flatMap': function (call) {
        const array = thisArray.call(this, call, 'flatMap')
        const fn = callbackOf.call(this, call)
        const length = array.elements.length
        const results: JSValue[] = []
        for (let index = 0; index < length; index++) {
            const item = heldAt(array, index)
            if (item) results.push(callForItem.call(this, call, 'flatMap', fn, item, index))
        }
        return this.createArray(flatten.call(this, results, 1))
    },
    'Array.prototype.find': function (call) {
        const array = thisArray.call(this, call, 'find')
        const fn = callbackOf.call(this, call)
        const length = array.elements.length
        for (let index = 0; index < length; index++) {
            const item = itemAt(array, index)
            if (this.toBoolean(callForItem.call(this, call, 'find', fn, item, index))) return item
        }
        return UNDEFINED
    },
    'Array.prototype.findIndex': function (call) {
        const array = thisArray.call(this, call, 'findIndex')
        const fn = callbackOf.call(this, call)
        const length = array.elements.length
        for (let index = 0; index < length; index++) {
            if (this.toBoolean(callForItem.call(this, call, 'findIndex', fn, itemAt(array, index), index))) return primitive(index)
        }
        return primitive(-1)
    },
    'Array.prototype.findLast': function (call) {
        const array = thisArray.call(this, call, 'findLast')
        const fn = callbackOf.call(this, call)
        for (let index = array.elements.length - 1; index >= 0; index--) {
            const item = itemAt(array, index)
            if (this.toBoolean(callForItem.call(this, call, 'findLast', fn, item, index))) return item
        }
        return UNDEFINED
    },
    'Array.prototype.some': function (call) {
        const array = thisArray.call(this, call, 'some')
        const fn = callbackOf.call(this, call)
        const length = array.elements.length
        for (let index = 0; index < length; index++) {
            const item = heldAt(array, index)
            if (item && this.toBoolean(callForItem.call(this, call, 'some', fn, item, index))) return primitive(true)
        }
        return primitive(false)
    },
    'Array.prototype.every': function (call) {
        const array = thisArray.call(this, call, 'every')
        const fn = callbackOf.call(this, call)
        const length = array.elements.length
        for (let index = 0; index < length; index++) {
            const item = heldAt(array, index)
            if (item && !this.toBoolean(callForItem.call(this, call, 'every', fn, item, index))) return primitive(false)
        }
        return primitive(true)
    },
    'Array.prototype.reduce': function (call) {
        const array = thisArray.call(this, call, 'reduce')
        const fn = callbackOf.call(this, call)
        const length = array.elements.length
        let index = 0
        let total: JSValue
        if (call.args.length > 1) {
            total = arg(call, 1)
        } else {
            // It starts from the first item: an empty position is none.
            index = array.elements.findIndex(item => !isHole(item))
            if (index < 0) this.throwError(call.node, 'TypeError', 'Reduce of empty array with no initial value')
            total = array.elements[index]
            index++
        }
        for (; index < length; index++) {
            const item = heldAt(array, index)
            if (item) total = this.callValue(call.node, fn, [total, item, primitive(index), call.thisValue], UNDEFINED, 'reduce')
        }
        return total
    },
    'Array.prototype.reduceRight': function (call) {
        const array = thisArray.call(this, call, 'reduceRight')
        const fn = callbackOf.call(this, call)
        let index = array.elements.length - 1
        let total: JSValue
        if (call.args.length > 1) {
            total = arg(call, 1)
        } else {
            while (index >= 0 && isHole(array.elements[index])) index--
            if (index < 0) this.throwError(call.node, 'TypeError', 'Reduce of empty array with no initial value')
            total = array.elements[index]
            index--
        }
        for (; index >= 0; index--) {
            const item = heldAt(array, index)
            if (item) total = this.callValue(call.node, fn, [total, item, primitive(index), call.thisValue], UNDEFINED, 'reduceRight')
        }
        return total
    },
    'Array.prototype.findLastIndex': function (call) {
        const array = thisArray.call(this, call, 'findLastIndex')
        const fn = callbackOf.call(this, call)
        for (let index = array.elements.length - 1; index >= 0; index--) {
            if (this.toBoolean(callForItem.call(this, call, 'findLastIndex', fn, itemAt(array, index), index))) return primitive(index)
        }
        return primitive(-1)
    },
    'Array.prototype.copyWithin': function (call) {
        const array = thisArray.call(this, call, 'copyWithin')
        const length = array.elements.length
        const elements = [...array.elements].copyWithin(
            positionArg.call(this, call, 0, length, 0),
            positionArg.call(this, call, 1, length, 0),
            positionArg.call(this, call, 2, length, length),
        )
        this.replaceElements(array.ref, elements)
        return call.thisValue
    },
    // The four below give back a changed copy and leave the array itself as it is.
    'Array.prototype.toSorted': function (call) {
        const array = thisArray.call(this, call, 'toSorted')
        return this.createArray(sortItems.call(this, call, [...array.elements], 'toSorted'))
    },
    'Array.prototype.toReversed': function (call) {
        const array = thisArray.call(this, call, 'toReversed')
        return this.createArray([...array.elements].reverse())
    },
    'Array.prototype.toSpliced': function (call) {
        const array = thisArray.call(this, call, 'toSpliced')
        const length = array.elements.length
        const start = positionArg.call(this, call, 0, length, 0)
        const count = call.args.length < 2 ? length - start : Math.min(Math.max(Math.trunc(this.toNumber(arg(call, 1))) || 0, 0), length - start)
        const elements = [...array.elements]
        elements.splice(start, call.args.length === 0 ? 0 : count, ...call.args.slice(2))
        return this.createArray(elements)
    },
    'Array.prototype.with': function (call) {
        const array = thisArray.call(this, call, 'with')
        const length = array.elements.length
        const given = Math.trunc(this.toNumber(arg(call, 0))) || 0
        const index = given < 0 ? length + given : given
        if (index < 0 || index >= length) return this.throwError(call.node, 'RangeError', 'Invalid index : ' + given)
        return this.createArray(array.elements.map((item, position) => position === index ? arg(call, 1) : item))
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
    'AsyncGenerator.prototype.next': asyncIteratorMethod('next'),
    'AsyncGenerator.prototype.return': asyncIteratorMethod('return'),
    'AsyncGenerator.prototype.throw': asyncIteratorMethod('throw'),
    [`AsyncGenerator.prototype.${ASYNC_ITERATOR_METHOD}`]: function (call) { return call.thisValue },
    // An iterator is its own iterator, so a for...of loop can go through it.
    [`Iterator.prototype.${ITERATOR_METHOD}`]: function (call) { return call.thisValue },

    /* objects */
    'Object.keys': function (call) { return this.createArray(this.getKeys(listable.call(this, call)).map(key => primitive(key))) },
    'Object.values': function (call) {
        const value = listable.call(this, call)
        return this.createArray(this.getKeys(value).map(key => this.readProperty(value, key)))
    },
    'Object.entries': function (call) {
        const value = listable.call(this, call)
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
    // Object.groupBy(items, fn): the items sorted into lists, by the name fn gives each one.
    'Object.groupBy': function (call) {
        const fn = arg(call, 1)
        if (!this.isCallable(fn)) return this.throwError(call.node, 'TypeError', `${this.describeValue(fn)} is not a function`)
        const groups: Record<string, JSValue[]> = {}
        this.iterate(call.node, arg(call, 0)).forEach((item, index) => {
            const key = this.toPropertyKey(this.callValue(call.node, fn, [item, primitive(index)], UNDEFINED, 'Object.groupBy'))
            if (!Object.prototype.hasOwnProperty.call(groups, key)) groups[key] = []
            groups[key].push(item)
        })
        const lists = Object.entries(groups).map(([key, items]) => [key, this.createArray(items)] as const)
        return this.createObject(Object.fromEntries(lists))
    },
    'Object.prototype.hasOwnProperty': function (call) {
        return primitive(this.hasOwnKey(call.thisValue, this.toPropertyKey(arg(call, 0))))
    },
    'Object.prototype.toString': function (call) { return primitive(this.describeReceiver(call.thisValue)) },
    'Object.prototype.toLocaleString': function (call) { return primitive(toLocaleText.call(this, call.thisValue)) },
    'Array.prototype.toLocaleString': function (call) { return primitive(toLocaleText.call(this, call.thisValue)) },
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
    // greet.bind(user): a new function that calls greet with `this` set to user, every time.
    // More values after the first are given to greet as its first arguments.
    'Function.prototype.bind': function (call) {
        return this.createBoundFunction(thisFunction.call(this, call, 'Bind'), arg(call, 0), call.args.slice(1))
    },
    'Function.prototype.toString': function (call) {
        return primitive(this.toString(thisFunction.call(this, call, 'Function.prototype.toString')))
    },
    'Function': function (call) {
        return this.throwError(call.node, 'EvalError', 'The simulator does not make functions from text. Write the function in the code.')
    },

    /* JSON */
    ...JSON_NATIVES,

    /* errors */
    'Error': function (call) { return makeError.call(this, call, 'Error') },
    'TypeError': function (call) { return makeError.call(this, call, 'TypeError') },
    'RangeError': function (call) { return makeError.call(this, call, 'RangeError') },
    'ReferenceError': function (call) { return makeError.call(this, call, 'ReferenceError') },
    'SyntaxError': function (call) { return makeError.call(this, call, 'SyntaxError') },
    'EvalError': function (call) { return makeError.call(this, call, 'EvalError') },
    'URIError': function (call) { return makeError.call(this, call, 'URIError') },
    // new AggregateError([errorA, errorB], "…"): one error that stands for several.
    'AggregateError': function (call) {
        const errors = this.iterate(call.node, arg(call, 0), 'AggregateError')
        const error = makeError.call(this, { ...call, args: call.args.slice(1) }, 'AggregateError') as JSValueReference
        this.writeProperty(error.ref, 'errors', this.createArray(errors))
        this.setFlags(error.ref, 'errors', { hidden: true })
        return error
    },
    'Error.prototype.toString': function (call) { return primitive(errorText.call(this, call.thisValue)) },
    // error.stack: the error as text, then the functions that ran when it was made. JavaScript
    // adds the place in the file to each; the simulator has one file.
    'get Error.prototype.stack': function (call) {
        const object = call.thisValue.type === 'reference' ? this.getHeapObject(call.thisValue.ref) : undefined
        if (!object?.trace) return JS_VALUE_UNDEFINED
        return primitive([errorText.call(this, call.thisValue), ...object.trace.map(name => `    at ${name}`), '    at main.js'].join('\n'))
    },

    /* promises and timers */
    ...PROMISE_NATIVES,
}

// The methods NATIVES has for an object: methodsOf('Math') finds 'Math.max' and gives 'max'.
const methodsOf = (owner: string) => Object.keys(NATIVES)
    .filter(key => key.startsWith(`${owner}.`))
    .map(key => key.slice(owner.length + 1))
    .filter(method => method === ITERATOR_METHOD || !method.includes('.'))

// The built-in objects, by the names code uses for them, and the methods each one has.
// A method listed here must have an entry in NATIVES under `<object>.<method>`.
export const BUILTIN_OBJECTS: BuiltinObject[] = [
    { name: 'Object.prototype', methods: methodsOf('Object.prototype') },
    { name: 'Function.prototype', methods: methodsOf('Function.prototype') },
    { name: 'Array.prototype', methods: methodsOf('Array.prototype') },
    { name: 'String.prototype', methods: methodsOf('String.prototype') },
    { name: 'Number.prototype', methods: methodsOf('Number.prototype') },
    { name: 'Boolean.prototype', methods: methodsOf('Boolean.prototype') },
    { name: 'BigInt.prototype', methods: methodsOf('BigInt.prototype') },
    { name: 'RegExp.prototype', methods: methodsOf('RegExp.prototype') },
    DATE_PROTOTYPE,
    ...INTL_OBJECTS,
    { name: 'Error.prototype', methods: ['toString'], values: { name: 'Error', message: '' }, getters: ['stack'] },
    { name: 'Iterator.prototype', methods: ['next', ITERATOR_METHOD] },
    { name: 'Generator.prototype', methods: ['next', 'return', 'throw', ITERATOR_METHOD] },
    { name: 'AsyncGenerator.prototype', methods: ['next', 'return', 'throw', ASYNC_ITERATOR_METHOD] },
    { name: 'console', methods: methodsOf('console') },
    {
        name: 'Math',
        methods: methodsOf('Math'),
        values: { PI: Math.PI, E: Math.E, SQRT2: Math.SQRT2, SQRT1_2: Math.SQRT1_2, LN2: Math.LN2, LN10: Math.LN10, LOG2E: Math.LOG2E, LOG10E: Math.LOG10E },
    },
    { name: 'JSON', methods: ['stringify', 'parse'] },
    { name: 'globalThis', methods: [] },
    ...SYMBOL_BUILTINS.objects,
    ...COLLECTION_BUILTINS.objects,
    { name: 'Promise.prototype', methods: ['then', 'catch', 'finally'] },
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
        values: {
            MAX_SAFE_INTEGER: Number.MAX_SAFE_INTEGER, MIN_SAFE_INTEGER: Number.MIN_SAFE_INTEGER, EPSILON: Number.EPSILON, MAX_VALUE: Number.MAX_VALUE,
            MIN_VALUE: Number.MIN_VALUE, POSITIVE_INFINITY: Infinity, NEGATIVE_INFINITY: -Infinity, NaN: NaN,
        },
        prototype: 'Number.prototype',
    },
    { name: 'String', methods: ['fromCharCode', 'fromCodePoint', 'raw'], prototype: 'String.prototype' },
    { name: 'Boolean', prototype: 'Boolean.prototype' },
    { name: 'BigInt', prototype: 'BigInt.prototype' },
    { name: 'structuredClone' },
    { name: 'alert' },
    { name: 'prompt' },
    { name: 'confirm' },
    { name: 'encodeURIComponent' },
    { name: 'decodeURIComponent' },
    { name: 'encodeURI' },
    { name: 'decodeURI' },
    { name: 'RegExp', prototype: 'RegExp.prototype' },
    { name: 'Date', methods: ['now', 'parse', 'UTC'], prototype: 'Date.prototype' },
    { name: 'Function', prototype: 'Function.prototype' },
    { name: 'Array', methods: ['isArray', 'of', 'from'], prototype: 'Array.prototype' },
    { name: 'Object', methods: methodsOf('Object'), prototype: 'Object.prototype' },
    { name: 'Error', prototype: 'Error.prototype' },
    { name: 'TypeError', prototype: 'TypeError.prototype' },
    { name: 'RangeError', prototype: 'RangeError.prototype' },
    { name: 'ReferenceError', prototype: 'ReferenceError.prototype' },
    { name: 'SyntaxError', prototype: 'SyntaxError.prototype' },
    { name: 'EvalError', prototype: 'EvalError.prototype' },
    { name: 'URIError', prototype: 'URIError.prototype' },
    { name: 'AggregateError', prototype: 'AggregateError.prototype' },
    ...SYMBOL_BUILTINS.functions,
    ...COLLECTION_BUILTINS.functions,
    { name: 'Promise', methods: ['resolve', 'reject', 'all', 'allSettled', 'race', 'any', 'withResolvers'], prototype: 'Promise.prototype' },
    { name: 'setTimeout' },
    { name: 'setInterval' },
    { name: 'clearTimeout' },
    { name: 'clearInterval' },
    { name: 'queueMicrotask' },
]

export const ERROR_TYPES = ['TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'EvalError', 'URIError', 'AggregateError']

// Built-in functions that also work with `new`.
export const CONSTRUCTORS = ['Error', ...ERROR_TYPES, 'Array', 'Object', 'Number', 'String', 'Boolean', 'RegExp', 'Date', 'Promise', ...COLLECTION_BUILTINS.constructors, ...INTL_CONSTRUCTORS]
