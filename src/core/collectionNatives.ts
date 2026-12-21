import Simulator, { primitive } from '@/core/simulator'
import { CollectionKind, HEAP_OBJECT_TYPE, JSValue, JSValueReference } from '@/core/types'
import { BuiltinFunction, BuiltinObject, Native, NativeCall, UNDEFINED, arg, isNullish } from '@/core/native'
import { createIterator } from '@/core/iteration'
import { ITERATOR_METHOD } from '@/core/keys'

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
        : this.iterate(call.node, source, name).map(item => {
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
    // keys(), values() and entries() give an iterator. It reads the Map or Set again for each
    // item, so an entry added on the way is visited too.
    const iterator = (method: string, pick: (simulator: Simulator, entry: [JSValue, JSValue]) => JSValue): Native => function (call) {
        const target = self(this, call, method)
        let index = 0
        return createIterator.call(this, () => {
            const entries = this.getEntries(target.ref)
            return index < entries.length ? pick(this, entries[index++]) : null
        })
    }
    natives[`${name}.keys`] = iterator('keys', (_, [key]) => key)
    natives[`${name}.values`] = iterator('values', (_, [, value]) => value)
    natives[`${name}.entries`] = iterator('entries', (simulator, pair) => simulator.createArray(pair))
    // What a for...of loop and [...spread] ask for: a Map gives [key, value] pairs, a Set its values.
    natives[`${name}.${ITERATOR_METHOD}`] = kind === 'map' ? natives[`${name}.entries`] : natives[`${name}.values`]
    if (kind === 'set') Object.assign(natives, SET_MATH)
    return natives
}

// The other Set (or Map: its keys count) a method like union() is given.
function otherSet(this: Simulator, call: NativeCall): JSValueReference {
    const value = arg(call, 0)
    const object = value.type === 'reference' ? this.getHeapObject(value.ref) : null
    if (value.type !== 'reference' || object?.type !== HEAP_OBJECT_TYPE.OBJECT || (object.kind !== 'set' && object.kind !== 'map')) {
        return this.throwError(call.node, 'TypeError', `The "other" argument must be a Set or a Map`)
    }
    return value
}

// Two sets worked together. `pick` gets the values of both, in the order they were added, and
// whether each one is in the other set too.
const setMath = (method: string, pick: (mine: JSValue[], theirs: JSValue[], inMine: (value: JSValue) => boolean, inTheirs: (value: JSValue) => boolean) => JSValue[] | boolean): Native => function (call) {
    const target = thisCollection.call(this, call, 'set', method)
    const other = otherSet.call(this, call)
    const mine = this.getEntries(target.ref).map(([key]) => key)
    const theirs = this.getEntries(other.ref).map(([key]) => key)
    const answer = pick(mine, theirs, value => this.hasEntry(target.ref, value), value => this.hasEntry(other.ref, value))
    if (typeof answer === 'boolean') return primitive(answer)
    const made = this.createCollection('set')
    for (const value of answer) this.setEntry(made.ref, value)
    return made
}

// What two sets have together, and how they compare. Each gives a new Set or true/false, and
// leaves both sets as they are.
const SET_MATH: Record<string, Native> = {
    // every value that is in one of the two
    'Set.prototype.union': setMath('union', (mine, theirs) => [...mine, ...theirs]),
    // the values that are in both. JavaScript goes through the smaller set, which sets the order.
    'Set.prototype.intersection': setMath('intersection', (mine, theirs, inMine, inTheirs) =>
        mine.length <= theirs.length ? mine.filter(inTheirs) : theirs.filter(inMine)),
    // the values of this set that the other one lacks
    'Set.prototype.difference': setMath('difference', (mine, _, __, inTheirs) => mine.filter(value => !inTheirs(value))),
    // the values that are in one of the two, but not in both
    'Set.prototype.symmetricDifference': setMath('symmetricDifference', (mine, theirs, inMine, inTheirs) =>
        [...mine.filter(value => !inTheirs(value)), ...theirs.filter(value => !inMine(value))]),
    'Set.prototype.isSubsetOf': setMath('isSubsetOf', (mine, _, __, inTheirs) => mine.every(inTheirs)),
    'Set.prototype.isSupersetOf': setMath('isSupersetOf', (_, theirs, inMine) => theirs.every(inMine)),
    'Set.prototype.isDisjointFrom': setMath('isDisjointFrom', (mine, _, __, inTheirs) => !mine.some(inTheirs)),
}

// Map.groupBy(items, fn): the items sorted into lists, under the key fn gives each one. Unlike
// Object.groupBy the key can be any value, not only a text.
const groupBy: Native = function (call) {
    const fn = arg(call, 1)
    if (!this.isCallable(fn)) return this.throwError(call.node, 'TypeError', `${this.describeValue(fn)} is not a function`)
    const groups = new Map<string, { key: JSValue, items: JSValue[] }>()
    this.iterate(call.node, arg(call, 0), 'Map.groupBy').forEach((item, index) => {
        const key = this.callValue(call.node, fn, [item, primitive(index)], UNDEFINED, 'Map.groupBy')
        const id = this.getEntryId(key)
        if (!groups.has(id)) groups.set(id, { key, items: [] })
        groups.get(id)?.items.push(item)
    })
    const made = this.createCollection('map')
    for (const { key, items } of groups.values()) this.setEntry(made.ref, key, this.createArray(items))
    return made
}

const KINDS: CollectionKind[] = ['map', 'set', 'weakmap', 'weakset']

export const COLLECTION_NATIVES: Record<string, Native> = Object.assign(
    {},
    ...KINDS.map(kind => ({ [COLLECTION_NAMES[kind]]: construct(kind), ...methods(kind) })),
    { 'Map.groupBy': groupBy },
)

const methodNames = (kind: CollectionKind) => Object.keys(COLLECTION_NATIVES)
    .filter(key => key.startsWith(`${COLLECTION_NAMES[kind]}.prototype.`))
    .map(key => key.slice(`${COLLECTION_NAMES[kind]}.prototype.`.length))

export const COLLECTION_BUILTINS: { objects: BuiltinObject[], functions: BuiltinFunction[], constructors: string[] } = {
    objects: KINDS.map(kind => ({ name: `${COLLECTION_NAMES[kind]}.prototype`, methods: methodNames(kind), getters: isWeak(kind) ? [] : ['size'] })),
    functions: KINDS.map(kind => ({ name: COLLECTION_NAMES[kind], methods: kind === 'map' ? ['groupBy'] : [], prototype: `${COLLECTION_NAMES[kind]}.prototype` })),
    constructors: KINDS.map(kind => COLLECTION_NAMES[kind]),
}
