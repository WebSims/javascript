import Simulator, { primitive } from '@/core/simulator'
import { HEAP_OBJECT_TYPE, JSValue, JSValueReference, PropertyFlags } from '@/core/types'
import { Native, NativeCall, UNDEFINED, arg, isNullish, isUndefined } from '@/core/native'
import { keyLabel } from '@/core/keys'

// The built-ins that look at an object itself and not at what it holds: how a property
// behaves (Object.defineProperty), whether the object can still change (Object.freeze), and
// which object it takes its missing properties from (Object.create, Object.getPrototypeOf).

const toReference = (ref: number | null): JSValue => ref === null ? primitive(null) : { type: 'reference', ref }

// The object a built-in like Object.freeze is given. Anything else is left as it is.
const isObject = (value: JSValue): value is JSValueReference => value.type === 'reference'

function needObject(this: Simulator, call: NativeCall, value: JSValue, method: string): JSValueReference {
    if (!isObject(value)) return this.throwError(call.node, 'TypeError', `${method} called on non-object`)
    return value
}

// Whether a value has the property, as `key in value` asks.
function hasProperty(this: Simulator, value: JSValue, key: string): boolean {
    let current: JSValue | null = value
    while (current) {
        if (this.hasOwnKey(current, key)) return true
        const proto = this.getPrototypeRef(current)
        current = proto === null ? null : { type: 'reference', ref: proto }
    }
    return false
}

const sameValue = (a: JSValue, b: JSValue) => a.type === 'reference' || b.type === 'reference'
    ? a.type === b.type && (a as JSValueReference).ref === (b as JSValueReference).ref
    : Object.is(a.value, b.value)

// Sets up one property from a description like { value: 1, writable: false } or { get() { … } }.
// What the description leaves out stays as it is on a property that exists, and is off on a new one.
function defineFromDescription(this: Simulator, call: NativeCall, target: JSValueReference, key: string, description: JSValue) {
    if (!isObject(description)) {
        return this.throwError(call.node, 'TypeError', `Property description must be an object: ${this.toString(description)}`)
    }
    const read = (name: string) => hasProperty.call(this, description, name) ? this.readProperty(description, name) : undefined
    const value = read('value')
    const writable = read('writable')
    const enumerable = read('enumerable')
    const configurable = read('configurable')
    const getter = read('get')
    const setter = read('set')
    const isAccessor = getter !== undefined || setter !== undefined
    if (isAccessor && (value !== undefined || writable !== undefined)) {
        this.throwError(call.node, 'TypeError', `Invalid property descriptor. Cannot both specify accessors and a value or writable attribute, ${this.describeObject(description)}`)
    }
    for (const [fn, word] of [[getter, 'Getter'], [setter, 'Setter']] as const) {
        if (fn && !isUndefined(fn) && !this.isCallable(fn)) this.throwError(call.node, 'TypeError', `${word} must be a function: ${this.toString(fn)}`)
    }

    const object = this.getHeapObject(target.ref)
    const label = keyLabel(key)
    const exists = this.hasOwnKey(target, key)
    const old = this.getFlags(target.ref, key)
    if (!exists && object.locked) this.throwError(call.node, 'TypeError', `Cannot define property ${label}, object is not extensible`)
    const isFixed = exists && (old?.fixed || object.locked === 'sealed' || object.locked === 'frozen')
    if (isFixed) {
        const isReadonly = old?.readonly || object.locked === 'frozen'
        const current = object.properties[key]
        const keepsShape = isAccessor === Boolean(old?.accessor) || (!isAccessor && value === undefined && writable === undefined)
        const allowed = keepsShape
            && !(configurable && this.toBoolean(configurable))
            && (enumerable === undefined || this.toBoolean(enumerable) === !old?.hidden)
            && (getter === undefined || (isUndefined(getter) ? old?.get === undefined : (getter as JSValueReference).ref === old?.get))
            && (setter === undefined || (isUndefined(setter) ? old?.set === undefined : (setter as JSValueReference).ref === old?.set))
            && (!isReadonly || ((writable === undefined || !this.toBoolean(writable)) && (value === undefined || (current !== undefined && sameValue(value, current)))))
        if (!allowed) this.throwError(call.node, 'TypeError', `Cannot redefine property: ${label}`)
    }

    // A new property is hidden, read-only and fixed unless the description says otherwise.
    const flags: PropertyFlags = exists ? { ...old } : { hidden: true, readonly: true, fixed: true }
    if (enumerable !== undefined) flags.hidden = !this.toBoolean(enumerable)
    if (configurable !== undefined) flags.fixed = !this.toBoolean(configurable)
    if (isAccessor) {
        if (!flags.accessor) {
            delete flags.get
            delete flags.set
        }
        flags.accessor = true
        delete flags.readonly
        if (getter !== undefined) flags.get = isUndefined(getter) ? undefined : (getter as JSValueReference).ref
        if (setter !== undefined) flags.set = isUndefined(setter) ? undefined : (setter as JSValueReference).ref
        this.writeProperty(target.ref, key, UNDEFINED)
    } else {
        if (flags.accessor && (value !== undefined || writable !== undefined)) {
            delete flags.accessor
            delete flags.get
            delete flags.set
            flags.readonly = true
        }
        if (writable !== undefined) flags.readonly = !this.toBoolean(writable)
        if (value !== undefined || !exists) this.writeProperty(target.ref, key, value ?? UNDEFINED)
    }
    for (const name of Object.keys(flags) as (keyof PropertyFlags)[]) {
        if (flags[name] === false || flags[name] === undefined) delete flags[name]
    }
    this.setFlags(target.ref, key, flags)
}

// A property as a description: what Object.getOwnPropertyDescriptor gives back.
function describeProperty(this: Simulator, target: JSValue, key: string): JSValue {
    if (!this.hasOwnKey(target, key)) return UNDEFINED
    if (!isObject(target)) {
        return this.createObject({ value: this.readProperty(target, key), writable: primitive(false), enumerable: primitive(key !== 'length'), configurable: primitive(false) })
    }
    const object = this.getHeapObject(target.ref)
    const isLength = object.type === HEAP_OBJECT_TYPE.ARRAY && key === 'length'
    const flags = this.getFlags(target.ref, key)
    const enumerable = primitive(!flags?.hidden && !isLength)
    const configurable = primitive(!flags?.fixed && !isLength && object.locked !== 'sealed' && object.locked !== 'frozen')
    if (flags?.accessor) {
        const get: JSValue = flags.get === undefined ? UNDEFINED : { type: 'reference', ref: flags.get }
        const set: JSValue = flags.set === undefined ? UNDEFINED : { type: 'reference', ref: flags.set }
        return this.createObject({ get, set, enumerable, configurable })
    }
    const writable = primitive(!flags?.readonly && object.locked !== 'frozen')
    // Read as kept: a plain property has no getter to run.
    const value = object.type === HEAP_OBJECT_TYPE.ARRAY && (isLength || this.isArrayIndex(key)) ? this.readProperty(target, key) : object.properties[key]
    return this.createObject({ value, writable, enumerable, configurable })
}

// Whether an object is closed at least as far as `level`: see Locked in types.ts.
function isLocked(this: Simulator, value: JSValue, level: 'closed' | 'sealed' | 'frozen'): boolean {
    if (!isObject(value)) return true
    const object = this.getHeapObject(value.ref)
    if (!object.locked) return false
    const order = ['closed', 'sealed', 'frozen']
    if (order.indexOf(object.locked) >= order.indexOf(level)) return true
    // Closed by hand, one property at a time: it counts when every property is fixed, and for
    // frozen also read-only.
    if (object.type === HEAP_OBJECT_TYPE.ARRAY && object.elements.length > 0) return false
    return [...this.getOwnKeys(value, true), ...this.getSymbolKeys(value, true)].every(key => {
        if (key === 'length') return level !== 'frozen'
        const flags = this.getFlags(value.ref, key)
        const isFixed = flags?.fixed || object.locked === 'sealed'
        return Boolean(isFixed && (level !== 'frozen' || flags?.readonly || flags?.accessor))
    })
}

const lock = (level: 'closed' | 'sealed' | 'frozen'): Native => function (call) {
    const value = arg(call, 0)
    if (isObject(value)) this.lockObject(value.ref, level)
    return value
}

function setPrototype(this: Simulator, call: NativeCall, target: JSValue, proto: JSValue): void {
    if (!isObject(proto) && !(proto.type === 'primitive' && proto.value === null)) {
        this.throwError(call.node, 'TypeError', `Object prototype may only be an Object or null: ${this.toString(proto)}`)
    }
    if (!isObject(target)) return
    const next = isObject(proto) ? proto.ref : null
    if (this.getPrototypeRef(target) === next) return
    if (this.getHeapObject(target.ref).locked) this.throwError(call.node, 'TypeError', `${this.describeObject(target)} is not extensible`)
    // An object cannot take its missing properties from itself, directly or through others.
    for (let ref = next; ref !== null; ref = this.getPrototypeRef({ type: 'reference', ref })) {
        if (ref === target.ref) this.throwError(call.node, 'TypeError', 'Cyclic __proto__ value')
    }
    this.setPrototype(target.ref, next)
}

export const OBJECT_NATIVES: Record<string, Native> = {
    /* how a property behaves */
    'Object.defineProperty': function (call) {
        const target = needObject.call(this, call, arg(call, 0), 'Object.defineProperty')
        defineFromDescription.call(this, call, target, this.toPropertyKey(arg(call, 1)), arg(call, 2))
        return target
    },
    'Object.defineProperties': function (call) {
        const target = needObject.call(this, call, arg(call, 0), 'Object.defineProperties')
        const descriptions = arg(call, 1)
        for (const key of this.getCopiedKeys(descriptions)) defineFromDescription.call(this, call, target, key, this.readProperty(descriptions, key))
        return target
    },
    'Object.getOwnPropertyDescriptor': function (call) {
        if (isNullish(arg(call, 0))) return this.throwError(call.node, 'TypeError', 'Cannot convert undefined or null to object')
        return describeProperty.call(this, arg(call, 0), this.toPropertyKey(arg(call, 1)))
    },
    'Object.getOwnPropertyDescriptors': function (call) {
        const target = arg(call, 0)
        if (isNullish(target)) return this.throwError(call.node, 'TypeError', 'Cannot convert undefined or null to object')
        const descriptions: Record<string, JSValue> = {}
        for (const key of [...this.getOwnKeys(target, true), ...this.getSymbolKeys(target, true)]) descriptions[key] = describeProperty.call(this, target, key)
        return this.createObject(descriptions)
    },
    'Object.getOwnPropertyNames': function (call) {
        if (isNullish(arg(call, 0))) return this.throwError(call.node, 'TypeError', 'Cannot convert undefined or null to object')
        return this.createArray(this.getOwnKeys(arg(call, 0), true).map(key => primitive(key)))
    },
    'Object.getOwnPropertySymbols': function (call) {
        return this.createArray(this.getSymbolKeys(arg(call, 0), true).map(key => primitive(this.getSymbolOfKey(key))))
    },
    'Object.hasOwn': function (call) {
        if (isNullish(arg(call, 0))) return this.throwError(call.node, 'TypeError', 'Cannot convert undefined or null to object')
        return primitive(this.hasOwnKey(arg(call, 0), this.toPropertyKey(arg(call, 1))))
    },
    'Object.is': function (call) { return primitive(sameValue(arg(call, 0), arg(call, 1))) },

    /* whether an object can still change */
    'Object.freeze': lock('frozen'),
    'Object.seal': lock('sealed'),
    'Object.preventExtensions': lock('closed'),
    'Object.isFrozen': function (call) { return primitive(isLocked.call(this, arg(call, 0), 'frozen')) },
    'Object.isSealed': function (call) { return primitive(isLocked.call(this, arg(call, 0), 'sealed')) },
    'Object.isExtensible': function (call) { return primitive(!isLocked.call(this, arg(call, 0), 'closed')) },

    /* the object it takes missing properties from */
    'Object.create': function (call) {
        const proto = arg(call, 0)
        if (!isObject(proto) && !(proto.type === 'primitive' && proto.value === null)) {
            return this.throwError(call.node, 'TypeError', `Object prototype may only be an Object or null: ${this.toString(proto)}`)
        }
        const object = this.createObject({}, isObject(proto) ? proto.ref : null)
        const descriptions = arg(call, 1)
        if (!isUndefined(descriptions)) {
            for (const key of this.getCopiedKeys(descriptions)) defineFromDescription.call(this, call, object, key, this.readProperty(descriptions, key))
        }
        return object
    },
    'Object.getPrototypeOf': function (call) {
        if (isNullish(arg(call, 0))) return this.throwError(call.node, 'TypeError', 'Cannot convert undefined or null to object')
        return toReference(this.getPrototypeRef(arg(call, 0)))
    },
    'Object.setPrototypeOf': function (call) {
        if (isNullish(arg(call, 0))) return this.throwError(call.node, 'TypeError', 'Object.setPrototypeOf called on null or undefined')
        setPrototype.call(this, call, arg(call, 0), arg(call, 1))
        return arg(call, 0)
    },
    'Object.prototype.isPrototypeOf': function (call) {
        return primitive(isObject(call.thisValue) && this.isInstanceOf(arg(call, 0), call.thisValue.ref))
    },
    'Object.prototype.propertyIsEnumerable': function (call) {
        const key = this.toPropertyKey(arg(call, 0))
        if (!this.hasOwnKey(call.thisValue, key)) return primitive(false)
        if (!isObject(call.thisValue)) return primitive(key !== 'length')
        const isLength = this.getHeapObject(call.thisValue.ref).type === HEAP_OBJECT_TYPE.ARRAY && key === 'length'
        return primitive(!isLength && !this.getFlags(call.thisValue.ref, key)?.hidden)
    },
    'Object.prototype.valueOf': function (call) { return call.thisValue },
    // object.__proto__: an old way to read and change the same thing
    'get Object.prototype.__proto__': function (call) {
        return isNullish(call.thisValue) ? UNDEFINED : toReference(this.getPrototypeRef(call.thisValue))
    },
    'set Object.prototype.__proto__': function (call) {
        const proto = arg(call, 0)
        if (isObject(proto) || (proto.type === 'primitive' && proto.value === null)) setPrototype.call(this, call, call.thisValue, proto)
        return UNDEFINED
    },
}

// The names Object and Object.prototype get, beside the ones in builtins.ts.
export const OBJECT_METHODS = Object.keys(OBJECT_NATIVES).filter(key => /^Object\.[a-zA-Z]+$/.test(key)).map(key => key.slice(7))
export const OBJECT_PROTOTYPE_METHODS = ['isPrototypeOf', 'propertyIsEnumerable', 'valueOf']
