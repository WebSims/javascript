import * as ESTree from 'estree'
import Simulator, { describeNode, primitive } from '@/core/simulator'
import { FunctionObject, HEAP_OBJECT_TYPE, JS_VALUE_UNDEFINED, JSValue, JSValueReference, isHole } from '@/core/types'
import { ITERATOR_KEY, ITERATOR_METHOD } from '@/core/keys'

// How JavaScript goes through the items of something, one at a time (the iterator protocol).
// A for...of loop, `...spread` and a `[a, b]` pattern all ask the value for an iterator, by
// calling its method [Symbol.iterator], and then call next() on that iterator until it says
// `done`. Arrays and texts have such a method built in, a generator is its own iterator, and
// the program can write its own.

// The built-in method that goes through an array's items. A loop over an array that still has
// it needs no iterator object: it reads the items by their position.
const ARRAY_ITEMS = `Array.prototype.${ITERATOR_METHOD}`

// What an iterator answers when it is asked for the next item.
export type IteratorStep = { done: boolean, value: JSValue }

// An iterator JavaScript itself provides: of an array, of a text, a generator. Its state is kept
// here and not in the heap, so going through it makes no `{ value, done }` object per item.
// `node` is the code that asks, `calledBy` who asks when no code writes the call (see openIterator).
export type NativeIterator = {
    // `sent` is what next(value) was called with: only a generator uses it
    next: (node: ESTree.Node, sent: JSValue, calledBy?: string) => IteratorStep
    // stops it early, as a `break` in a for...of loop does. Only a generator has something to do then.
    return?: (node: ESTree.Node, value: JSValue, calledBy?: string) => IteratorStep
    throw?: (node: ESTree.Node, error: JSValue, calledBy?: string) => IteratorStep
}

// Going through the items of one value.
export type Iteration = {
    // the next item, or null when there are no more
    next: () => JSValue | null
    // says that no more items will be asked for, before the end was reached
    close: () => void
}

const DONE: IteratorStep = { done: true, value: JS_VALUE_UNDEFINED }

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
export function callMethod(this: Simulator, node: ESTree.Node, method: JSValueReference, name: string, target: JSValue, calledBy: string, args: JSValue[] = []): JSValue {
    const fn = this.getHeapObject(method.ref) as FunctionObject
    if (!fn.native && !fn.classNode) this.noteCalledAs(name)
    return this.callValue(node, method, args, target, calledBy)
}

// The iterator of `value`, with one way to ask it whoever made it: JavaScript itself (the
// letters of a text, the items of an array, a generator) or the program (an object with a
// next() method). `node` is the code that asks, for errors and for the steps of the methods it
// calls. `calledBy` says who asks, like 'the loop', for the views.
export function openIterator(this: Simulator, node: ESTree.Node, value: JSValue, calledBy: string): NativeIterator {
    if (value.type === 'primitive' && typeof value.value === 'string') {
        const letters = [...value.value]
        let index = 0
        return { next: () => index < letters.length ? { done: false, value: primitive(letters[index++]) } : DONE }
    }

    const method = isNullish(value) ? JS_VALUE_UNDEFINED : this.readProperty(value, ITERATOR_KEY)
    if (!this.isCallable(method)) {
        // JavaScript words this error by who asks.
        // A built-in that asks, like new Set(5), words it as yield* does.
        const byName = !calledBy.startsWith('the ')
        const what = byName ? this.describeValue(value)
            : node.type === 'ArrayPattern' ? this.toString(value) : describeNode(node)
        const kind = calledBy === 'the for await loop' ? 'async iterable' : 'iterable'
        return this.throwError(node, 'TypeError', `${what} is not ${kind}${byName ? ' (cannot read property Symbol(Symbol.iterator))' : ''}`)
    }
    if (value.type === 'reference' && (this.getHeapObject(method.ref) as FunctionObject).native === ARRAY_ITEMS) {
        const array = this.getHeapObject(value.ref)
        if (array.type === HEAP_OBJECT_TYPE.ARRAY) {
            // The array is read again for each item, so items added on the way are visited too.
            let index = 0
            // An empty position is handed over as undefined.
            const itemAt = (position: number) => isHole(array.elements[position]) ? JS_VALUE_UNDEFINED : array.elements[position]
            return { next: () => index < array.elements.length ? { done: false, value: itemAt(index++) } : DONE }
        }
    }

    const iterator = callMethod.call(this, node, method, ITERATOR_METHOD, value, calledBy)
    if (iterator.type !== 'reference') {
        return this.throwError(node, 'TypeError', 'Result of the Symbol.iterator method is not an object')
    }
    const native = this.getNativeIterator(iterator.ref)
    if (native) return native

    // An iterator the program wrote: its methods are called like any function, and each answer
    // is an object with `done` and `value`.
    const toStep = (at: ESTree.Node, answer: JSValue): IteratorStep => {
        if (answer.type !== 'reference') {
            return this.throwError(at, 'TypeError', `Iterator result ${this.toString(answer)} is not an object`)
        }
        return { done: this.toBoolean(this.readProperty(answer, 'done')), value: this.readProperty(answer, 'value') }
    }
    // Only yield* passes a value on: a loop calls next() with nothing.
    const argsOf = (value: JSValue, by?: string) => by === 'yield*' ? [value] : []
    const nextMethod = this.readProperty(iterator, 'next')
    const optional = (name: 'return' | 'throw'): NativeIterator['return'] => {
        const found = this.readProperty(iterator, name)
        if (!this.isCallable(found)) return undefined
        return (at, value, by = calledBy) => toStep(at, callMethod.call(this, at, found, name, iterator, by, argsOf(value, by)))
    }
    return {
        next: (at, sent, by = calledBy) => {
            if (!this.isCallable(nextMethod)) {
                return this.throwError(at, 'TypeError', `${this.describeValue(nextMethod)} is not a function`)
            }
            return toStep(at, callMethod.call(this, at, nextMethod, 'next', iterator, by, argsOf(sent, by)))
        },
        // looked up when it is needed, as JavaScript does
        get return() { return optional('return') },
        get throw() { return optional('throw') },
    }
}

// Starts going through `value`, for code that only wants the items: a loop, a spread, a pattern.
export function openIteration(this: Simulator, node: ESTree.Node, value: JSValue, calledBy: string): Iteration {
    const iterator = openIterator.call(this, node, value, calledBy)
    return {
        next: () => {
            const step = iterator.next(node, JS_VALUE_UNDEFINED, calledBy)
            return step.done ? null : step.value
        },
        close: () => { iterator.return?.(node, JS_VALUE_UNDEFINED, calledBy) },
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
