import Simulator, { primitive } from '@/core/simulator'
import { CollectionKind, HEAP_OBJECT_TYPE, JSValue, JSValueReference } from '@/core/types'
import { BuiltinFunction, BuiltinObject, Native, NativeCall, UNDEFINED, arg, isNullish } from '@/core/native'

// Map, Set, WeakMap and WeakSet. A Map keeps a value under a key of any type, where an object
// only takes texts. A Set keeps each value once. Their entries live in the object's `properties`
// under entry keys (see keys.ts), in the order they were added.

export const COLLECTION_NAMES: Record<CollectionKind, string> = { map: 'Map', set: 'Set', weakmap: 'WeakMap', weakset: 'WeakSet' }

const isKeyed = (kind: CollectionKind) => kind === 'map' || kind === 'weakmap'
const isWeak = (kind: CollectionKind) => kind === 'weakmap' || kind === 'weakset'

// The Map or Set a method like get() is called on.
function thisCollection(this: Simulator, call: NativeCall, kind: CollectionKind, method: string): JSValueReference {
    const value = call.thisValue
    const object = value.type === 'reference' ? this.getHeapObject(value.ref) : null
    if (value.type !== 'reference' || object?.type !== HEAP_OBJECT_TYPE.OBJECT || object.kind !== kind) {
        return this.throwError(call.node, 'TypeError', `Method ${COLLECTION_NAMES[kind]}.prototype.${method} called on incompatible receiver ${this.describeObject(value)}`)
    }
    return value
}

// A WeakMap and a WeakSet only take objects: they let go of an entry when its object is gone.
function checkWeakKey(this: Simulator, call: NativeCall, kind: CollectionKind, key: JSValue) {
    if (!isWeak(kind) || key.type === 'reference') return
    this.throwError(call.node, 'TypeError', kind === 'weakmap' ? `Invalid value used as weak map key` : `Invalid value used in weak set`)
}

// new Map([["a", 1]]) and new Set([1, 2]): a new one, filled from a list when one is given.
const construct = (kind: CollectionKind): Native => function (call) {
    const name = COLLECTION_NAMES[kind]
    if (!call.isNew) return this.throwError(call.node, 'TypeError', `Constructor ${name} requires 'new'`)
    // class Stack extends Map: the object made by the class becomes the Map.
    const target = this.createCollection(kind, call.thisValue.type === 'reference' ? call.thisValue : undefined)
    const source = arg(call, 0)
    if (isNullish(source)) return target
    const from = source.type === 'reference' ? this.getHeapObject(source.ref) : null
    // Another Map or Set is read entry by entry, without making a pair for each one.
    const entries: [JSValue, JSValue][] = from?.type === HEAP_OBJECT_TYPE.OBJECT && from.kind && isKeyed(from.kind) === isKeyed(kind)
        ? this.getEntries((source as JSValueReference).ref)
        : this.iterate(call.node, source).map(item => {
            if (!isKeyed(kind)) return [item, item]
            if (item.type !== 'reference') return this.throwError(call.node, 'TypeError', `Iterator value ${this.toString(item)} is not an entry object`)
            return [this.readProperty(item, '0'), this.readProperty(item, '1')]
        })
    for (const [key, value] of entries) {
        checkWeakKey.call(this, call, kind, key)
        this.setEntry(target.ref, key, isKeyed(kind) ? value : undefined)
    }
    return target
}

const methods = (kind: CollectionKind): Record<string, Native> => {
    const name = `${COLLECTION_NAMES[kind]}.prototype`
    const self = (simulator: Simulator, call: NativeCall, method: string) => thisCollection.call(simulator, call, kind, method)
    const natives: Record<string, Native> = {
        [`${name}.has`]: function (call) { return primitive(this.hasEntry(self(this, call, 'has').ref, arg(call, 0))) },
        [`${name}.delete`]: function (call) { return primitive(this.deleteEntry(self(this, call, 'delete').ref, arg(call, 0))) },
    }
    if (isKeyed(kind)) {
        natives[`${name}.get`] = function (call) { return this.getEntry(self(this, call, 'get').ref, arg(call, 0)) ?? UNDEFINED }
        natives[`${name}.set`] = function (call) {
            const target = self(this, call, 'set')
            checkWeakKey.call(this, call, kind, arg(call, 0))
            this.setEntry(target.ref, arg(call, 0), arg(call, 1))
            return target
        }
    } else {
        natives[`${name}.add`] = function (call) {
            const target = self(this, call, 'add')
            checkWeakKey.call(this, call, kind, arg(call, 0))
            this.setEntry(target.ref, arg(call, 0))
            return target
        }
    }
    if (isWeak(kind)) return natives

    natives[`get ${name}.size`] = function (call) { return primitive(this.getEntries(self(this, call, 'size').ref).length) }
    natives[`${name}.clear`] = function (call) {
        const target = self(this, call, 'clear')
        for (const [key] of this.getEntries(target.ref)) this.deleteEntry(target.ref, key)
        return UNDEFINED
    }
    // forEach gives the function the value first, then the key, as an array's forEach gives the item first.
    natives[`${name}.forEach`] = function (call) {
        const target = self(this, call, 'forEach')
        const fn = arg(call, 0)
        if (!this.isCallable(fn)) return this.throwError(call.node, 'TypeError', `${this.describeValue(fn)} is not a function`)
        for (const [key, value] of this.getEntries(target.ref)) {
            // An entry that was removed while the loop runs is skipped.
            if (this.hasEntry(target.ref, key)) this.callValue(call.node, fn, [value, key, target], arg(call, 1), 'forEach')
        }
        return UNDEFINED
    }
    // keys(), values() and entries() give a list here. In JavaScript they give an iterator,
    // which for...of, [...spread] and Array.from read the same way.
    natives[`${name}.keys`] = function (call) { return this.createArray(this.getEntries(self(this, call, 'keys').ref).map(([key]) => key)) }
    natives[`${name}.values`] = function (call) { return this.createArray(this.getEntries(self(this, call, 'values').ref).map(([, value]) => value)) }
    natives[`${name}.entries`] = function (call) {
        const pairs = this.getEntries(self(this, call, 'entries').ref).map(pair => this.createArray(pair))
        return this.createArray(pairs)
    }
    return natives
}

const KINDS: CollectionKind[] = ['map', 'set', 'weakmap', 'weakset']

export const COLLECTION_NATIVES: Record<string, Native> = Object.assign(
    {},
    ...KINDS.map(kind => ({ [COLLECTION_NAMES[kind]]: construct(kind), ...methods(kind) })),
)

const methodNames = (kind: CollectionKind) => Object.keys(COLLECTION_NATIVES)
    .filter(key => key.startsWith(`${COLLECTION_NAMES[kind]}.prototype.`))
    .map(key => key.slice(key.lastIndexOf('.') + 1))

export const COLLECTION_BUILTINS: { objects: BuiltinObject[], functions: BuiltinFunction[], constructors: string[] } = {
    objects: KINDS.map(kind => ({ name: `${COLLECTION_NAMES[kind]}.prototype`, methods: methodNames(kind), getters: isWeak(kind) ? [] : ['size'] })),
    functions: KINDS.map(kind => ({ name: COLLECTION_NAMES[kind], prototype: `${COLLECTION_NAMES[kind]}.prototype` })),
    constructors: KINDS.map(kind => COLLECTION_NAMES[kind]),
}
