import type Simulator from '@/core/simulator'
import { primitive } from '@/core/simulator'
import { HeapRef, JSValue, JSValueReference, PrimitiveValue } from '@/core/types'
import { Native, NativeCall, arg, runOwn, toRaw } from '@/core/nativeCall'

// Dates: new Date(…), Date.now() and the methods that read, change and write a date.
//
// A date is an object in the heap that holds one number: its moment, in milliseconds since the
// start of 1970. Everything else is worked out from that number by JavaScript's own Date, so the
// days, months and time zones here are the ones of real JavaScript on this computer.

// The moment a value holds when it is a date, or undefined when it is something else.
export function dateOf(this: Simulator, value: JSValue): number | undefined {
    return value.type === 'reference' ? this.getHeapObject(value.ref).date : undefined
}

function createDate(this: Simulator, time: number): JSValueReference {
    const prototype = this.readProperty(this.getGlobal('Date') as JSValue, 'prototype') as JSValueReference
    const value = this.createObject({}, prototype.ref)
    this.getHeapObject(value.ref).date = time
    return value
}

// The date a method like getFullYear() is called on, with its ref.
function thisDate(this: Simulator, call: NativeCall): { time: number, ref: HeapRef } {
    const time = dateOf.call(this, call.thisValue)
    if (time === undefined) return this.throwError(call.node, 'TypeError', 'this is not a Date object.')
    return { time, ref: (call.thisValue as JSValueReference).ref }
}

type OwnMethods = Record<string, (...args: unknown[]) => unknown>

// Runs a method of JavaScript's own Date on the date. A method that changes the date (set…)
// leaves the new moment in the object.
const dateMethod = (method: string): Native => function (call) {
    const { time, ref } = thisDate.call(this, call)
    const own = new Date(time)
    // An object among the arguments is the options of toLocaleString and the like.
    const args = call.args.map(item => this.toRaw(item))
    const result = runOwn(this, call.node, () => (own as unknown as OwnMethods)[method](...args))
    if (method.startsWith('set') && !Object.is(own.getTime(), time)) {
        this.getHeapObject(ref).date = own.getTime()
        this.touchObject(ref)
    }
    return primitive(result as PrimitiveValue)
}

const PARTS = ['FullYear', 'Month', 'Date', 'Hours', 'Minutes', 'Seconds', 'Milliseconds']

const DATE_METHODS = [
    'getTime', 'valueOf', 'getDay', 'getUTCDay', 'getTimezoneOffset', 'setTime',
    ...PARTS.flatMap(part => [`get${part}`, `getUTC${part}`, `set${part}`, `setUTC${part}`]),
    'toISOString', 'toJSON', 'toString', 'toDateString', 'toTimeString', 'toUTCString',
    'toLocaleString', 'toLocaleDateString', 'toLocaleTimeString',
]

const numbers = function (this: Simulator, call: NativeCall) {
    return call.args.map(item => this.toNumber(item))
}

export const DATE_NATIVES: Record<string, Native> = {
    // new Date(): now. new Date("2024-03-10") or new Date(milliseconds): that moment.
    // new Date(2024, 2, 10): that day, where months count from 0. Date() without new: now, as text.
    'Date': function (call) {
        this.unseen++
        if (!call.isNew) return primitive(new Date().toString())
        const first = arg(call, 0)
        const copied = dateOf.call(this, first)
        let time: number
        if (call.args.length === 0) time = Date.now()
        else if (call.args.length > 1) time = new Date(...numbers.call(this, call) as [number, number]).getTime()
        else if (copied !== undefined) time = copied
        else time = new Date(toRaw.call(this, first) as string | number).getTime()
        return createDate.call(this, time)
    },
    'Date.now': function () {
        this.unseen++
        return primitive(Date.now())
    },
    'Date.parse': function (call) { return primitive(Date.parse(this.toString(arg(call, 0)))) },
    'Date.UTC': function (call) { return primitive(Date.UTC(...numbers.call(this, call) as [number])) },
    ...Object.fromEntries(DATE_METHODS.map(method => [`Date.prototype.${method}`, dateMethod(method)])),
}

export const DATE_PROTOTYPE = { name: 'Date.prototype', methods: DATE_METHODS }
