import Simulator, { primitive } from '@/core/simulator'
import { FunctionObject, HEAP_OBJECT_TYPE, HeapRef, JSValue, JSValueReference } from '@/core/types'
import { Native, NativeCall, UNDEFINED, arg, isNullish, isUndefined } from '@/core/native'
import { runOwn, toRaw } from '@/core/nativeCall'

// JSON.stringify and JSON.parse. The text itself is written and read by JavaScript's own JSON.
// What the program can take part in is done here, with steps: an object's toJSON(), the
// function given to stringify to change values (replacer), the one given to parse (reviver).

// What stringify was told: a function that changes each value, or the only keys to write.
type Rules = { replacer: JSValueReference | null, only: string[] | null }

const SKIP = Symbol('not written')

// Calls a function of the program for JSON. toJSON shows on its card under that name.
function callFor(this: Simulator, call: NativeCall, name: string, fn: JSValueReference, target: JSValue, args: JSValue[], calledAs?: string): JSValue {
    const code = this.getHeapObject(fn.ref) as FunctionObject
    if (calledAs && code.node && !code.classNode) this.noteCalledAs(calledAs)
    return this.callValue(call.node, fn, args, target, name)
}

// `value`, which is `holder[key]`, as JavaScript's own data, ready to be written as text: the
// way JSON.stringify asks each value. SKIP for a value JSON leaves out (undefined, a function).
function prepare(this: Simulator, call: NativeCall, rules: Rules, holder: JSValue, key: string, value: JSValue, seen: HeapRef[]): unknown {
    if (value.type === 'reference' || typeof value.value === 'bigint') {
        const toJSON = this.readProperty(value, 'toJSON')
        if (this.isCallable(toJSON)) value = callFor.call(this, call, 'JSON.stringify', toJSON, value, [primitive(key)], 'toJSON')
    }
    if (rules.replacer) value = callFor.call(this, call, 'JSON.stringify', rules.replacer, holder, [primitive(key), value])
    if (value.type === 'primitive') {
        if (typeof value.value === 'bigint') return this.throwError(call.node, 'TypeError', 'Do not know how to serialize a BigInt')
        return value.value === undefined || typeof value.value === 'symbol' ? SKIP : value.value
    }
    const object = this.getHeapObject(value.ref)
    if (object.type === HEAP_OBJECT_TYPE.FUNCTION) return SKIP
    // A wrapper object is written as the plain value inside it.
    if (object.wraps !== undefined) return prepare.call(this, call, { replacer: null, only: null }, holder, key, primitive(object.wraps), seen)
    if (seen.includes(value.ref)) return this.throwError(call.node, 'TypeError', 'Converting circular structure to JSON')
    const inner = [...seen, value.ref]
    if (object.type === HEAP_OBJECT_TYPE.ARRAY) {
        const items: unknown[] = []
        // The length is read each round: toJSON or the replacer may change the array.
        for (let index = 0; index < object.elements.length; index++) {
            const item = prepare.call(this, call, rules, value, String(index), this.readProperty(value, String(index)), inner)
            items.push(item === SKIP ? null : item)
        }
        return items
    }
    const entries: [string, unknown][] = []
    for (const name of rules.only ?? this.getKeys(value)) {
        const item = prepare.call(this, call, rules, value, name, this.readProperty(value, name), inner)
        if (item !== SKIP) entries.push([name, item])
    }
    return Object.fromEntries(entries)
}

// The value of `holder[key]` after the reviver has seen it: first what is inside it, then itself.
function revive(this: Simulator, call: NativeCall, reviver: JSValueReference, holder: JSValueReference, key: string): JSValue {
    const value = this.readProperty(holder, key)
    if (value.type === 'reference') {
        const object = this.getHeapObject(value.ref)
        const keys = object.type === HEAP_OBJECT_TYPE.ARRAY ? object.elements.map((_, index) => String(index)) : this.getKeys(value)
        for (const name of keys) {
            const item = revive.call(this, call, reviver, value, name)
            // undefined from the reviver takes the property out.
            if (isUndefined(item)) this.removeProperty(value, name, call.node, false)
            else this.writeProperty(value.ref, name, item)
        }
    }
    return callFor.call(this, call, 'JSON.parse', reviver, holder, [primitive(key), value])
}

export const JSON_NATIVES: Record<string, Native> = {
    'JSON.stringify': function (call) {
        const second = arg(call, 1)
        const rules: Rules = { replacer: null, only: null }
        if (second.type === 'reference' && this.getHeapObject(second.ref).type === HEAP_OBJECT_TYPE.ARRAY) {
            // JSON.stringify(user, ["name", "age"]): only these properties are written.
            rules.only = [...new Set((this.toRaw(second) as unknown[]).filter(item => typeof item === 'string' || typeof item === 'number').map(String))]
        } else if (this.isCallable(second)) {
            rules.replacer = second
        }
        // The replacer gets each value as a property of something (its `this`): the first one
        // as the property '' of an object made for it.
        const holder = rules.replacer ? this.createObject({ '': arg(call, 0) }) : UNDEFINED
        const raw = prepare.call(this, call, rules, holder, '', arg(call, 0), [])
        if (raw === SKIP) return UNDEFINED
        const indent = arg(call, 2)
        const space = isNullish(indent) ? undefined : toRaw.call(this, indent) as number | string
        return primitive(runOwn(this, call.node, () => JSON.stringify(raw, null, space)))
    },
    'JSON.parse': function (call) {
        let parsed: JSValue
        try {
            parsed = this.fromRaw(JSON.parse(this.toString(arg(call, 0))))
        } catch (error) {
            if (!(error instanceof Error)) throw error
            return this.throwError(call.node, 'SyntaxError', error.message)
        }
        const reviver = arg(call, 1)
        if (!this.isCallable(reviver)) return parsed
        return revive.call(this, call, reviver, this.createObject({ '': parsed }), '')
    },
}
