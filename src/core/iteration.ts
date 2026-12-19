import * as ESTree from 'estree'
import Simulator, { describeNode, primitive } from '@/core/simulator'
import { FunctionObject, HEAP_OBJECT_TYPE, JS_VALUE_UNDEFINED, JSValue, JSValueReference } from '@/core/types'

// How JavaScript goes through the items of something, one at a time (the iterator protocol).
// A for...of loop, `...spread` and a `[a, b]` pattern all ask the value for an iterator, by
// calling its method [Symbol.iterator], and then call next() on that iterator until it says
// `done`. Arrays and texts have such a method built in, a generator is its own iterator, and
// the program can write its own.

// The method that makes an iterator, as code writes its name, and as the key it is kept under
// in an object's properties. A key that starts with '\u0000' is not a text key: for...in and
// Object.keys skip it.
export const ITERATOR_METHOD = '[Symbol.iterator]'
export const ITERATOR_KEY = '\u0000@w:Symbol.iterator'

export const isSymbolKey = (key: string) => key.charCodeAt(0) === 0

// A key as the cards and sentences show it.
export const keyLabel = (key: string) => key === ITERATOR_KEY ? ITERATOR_METHOD : key

// The built-in method that goes through an array's items. A loop over an array that still has
// it needs no iterator object: it reads the items by their position.
const ARRAY_ITEMS = `Array.prototype.${ITERATOR_METHOD}`

// What an iterator answers when it is asked for the next item.
export type IteratorStep = { done: boolean, value: JSValue }

// An iterator JavaScript itself provides: of an array, of a text, a generator. Its state is kept
// here and not in the heap, so going through it makes no `{ value, done }` object per item.
export type NativeIterator = {
    // `sent` is what next(value) was called with: only a generator uses it
    next: (node: ESTree.Node, sent: JSValue) => IteratorStep
    // stops it early, as a `break` in a for...of loop does. Only a generator has something to do then.
    return?: (node: ESTree.Node, value: JSValue) => IteratorStep
    throw?: (node: ESTree.Node, error: JSValue) => IteratorStep
}

// Going through the items of one value.
export type Iteration = {
    // the next item, or null when there are no more
    next: () => JSValue | null
    // says that no more items will be asked for, before the end was reached
    close: () => void
}

const NOTHING_TO_CLOSE = () => { }

const isNullish = (value: JSValue) => value.type === 'primitive' && (value.value === undefined || value.value === null)

// An iterator object of JavaScript's own, like the one `list.entries()` gives. `next` gives the
// next item, or null when there are no more.
export function createIterator(this: Simulator, next: () => JSValue | null): JSValueReference {
    let done = false
    return this.createNativeIterator('Iterator.prototype', 'iterator', {
        next: () => {
            const value = done ? null : next()
            done = value === null
            return { done, value: value ?? JS_VALUE_UNDEFINED }
        },
    })
}

// Calls a method of an iterator the program wrote, like next(). The views show the call under that name.
function callMethod(this: Simulator, node: ESTree.Node, method: JSValueReference, name: string, target: JSValue, calledBy: string): JSValue {
    const fn = this.getHeapObject(method.ref) as FunctionObject
    if (!fn.native && !fn.classNode) this.noteCalledAs(name)
    return this.callValue(node, method, [], target, calledBy)
}

// Starts going through `value`: the letters of a text, the items of an array, or whatever the
// iterator of the value hands out. `node` is the code that asks, for errors and for the steps
// of the methods it calls. `calledBy` says who asks, like 'the loop', for the views.
export function openIteration(this: Simulator, node: ESTree.Node, value: JSValue, calledBy: string): Iteration {
    if (value.type === 'primitive' && typeof value.value === 'string') {
        const letters = [...value.value]
        let index = 0
        return { next: () => index < letters.length ? primitive(letters[index++]) : null, close: NOTHING_TO_CLOSE }
    }

    const method = isNullish(value) ? JS_VALUE_UNDEFINED : this.readProperty(value, ITERATOR_KEY)
    if (!this.isCallable(method)) {
        return this.throwError(node, 'TypeError', `${node.type === 'ArrayPattern' ? this.toString(value) : describeNode(node)} is not iterable`)
    }
    if (value.type === 'reference' && (this.getHeapObject(method.ref) as FunctionObject).native === ARRAY_ITEMS) {
        const array = this.getHeapObject(value.ref)
        if (array.type === HEAP_OBJECT_TYPE.ARRAY) {
            // The array is read again for each item, so items added on the way are visited too.
            let index = 0
            return { next: () => index < array.elements.length ? array.elements[index++] : null, close: NOTHING_TO_CLOSE }
        }
    }

    const iterator = callMethod.call(this, node, method, ITERATOR_METHOD, value, calledBy)
    if (iterator.type !== 'reference') {
        return this.throwError(node, 'TypeError', 'Result of the Symbol.iterator method is not an object')
    }
    const native = this.getNativeIterator(iterator.ref)
    if (native) {
        return {
            next: () => {
                const step = native.next(node, JS_VALUE_UNDEFINED)
                return step.done ? null : step.value
            },
            close: () => { native.return?.(node, JS_VALUE_UNDEFINED) },
        }
    }

    const nextMethod = this.readProperty(iterator, 'next')
    return {
        next: () => {
            if (!this.isCallable(nextMethod)) {
                return this.throwError(node, 'TypeError', `${this.describeValue(nextMethod)} is not a function`)
            }
            const step = callMethod.call(this, node, nextMethod, 'next', iterator, calledBy)
            if (step.type !== 'reference') {
                return this.throwError(node, 'TypeError', `Iterator result ${this.toString(step)} is not an object`)
            }
            return this.toBoolean(this.readProperty(step, 'done')) ? null : this.readProperty(step, 'value')
        },
        close: () => {
            const stop = this.readProperty(iterator, 'return')
            if (this.isCallable(stop)) callMethod.call(this, node, stop, 'return', iterator, calledBy)
        },
    }
}

// The items of `value` as a list: all of them, or the first `limit`.
export function collectItems(this: Simulator, node: ESTree.Node, value: JSValue, calledBy: string, limit = Infinity): JSValue[] {
    const iteration = openIteration.call(this, node, value, calledBy)
    const items: JSValue[] = []
    while (items.length < limit) {
        const item = iteration.next()
        if (!item) return items
        items.push(item)
    }
    iteration.close()
    return items
}
