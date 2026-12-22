import type Simulator from '@/core/simulator'
import { HeapRef, IntlKind, IntlSlot, JSValue } from '@/core/types'
import { BuiltinObject } from '@/core/native'
import { Native, NativeCall, arg, runOwn } from '@/core/nativeCall'

// Intl: the formatters that write numbers, dates and lists the way a language writes them.
//
// A formatter is an object in the heap that keeps what it was made with: its kind, its locales
// and its options. Each call makes JavaScript's own formatter from those and lets it do the
// work, so the texts here are the ones of real JavaScript on this computer.

// What each kind of formatter can do. A `bound` method is a function that still works when it
// is taken off its formatter, as in prices.map(money.format): JavaScript gives it by a getter.
const KINDS: Record<IntlKind, { methods: string[], bound?: string }> = {
    NumberFormat: { methods: ['formatToParts', 'formatRange', 'resolvedOptions'], bound: 'format' },
    DateTimeFormat: { methods: ['formatToParts', 'formatRange', 'resolvedOptions'], bound: 'format' },
    Collator: { methods: ['resolvedOptions'], bound: 'compare' },
    PluralRules: { methods: ['select', 'resolvedOptions'] },
    ListFormat: { methods: ['format', 'formatToParts', 'resolvedOptions'] },
    RelativeTimeFormat: { methods: ['format', 'formatToParts', 'resolvedOptions'] },
}

const KIND_NAMES = Object.keys(KINDS) as IntlKind[]

type Own = Record<string, (...args: unknown[]) => unknown>
type OwnMaker = new (locales?: unknown, options?: unknown) => Own

type Given = Pick<IntlSlot, 'kind' | 'locales' | 'options'>

const makeOwn = ({ kind, locales, options }: Given): Own => new (Intl as unknown as Record<IntlKind, OwnMaker>)[kind](locales, options)

// JavaScript's own formatter for what a formatter of the program keeps. It is made once:
// a loop that formats a thousand prices asks for the same one each time.
const owns = new WeakMap<IntlSlot, Own>()
const ownOf = (slot: IntlSlot): Own => {
    let own = owns.get(slot)
    if (!own) owns.set(slot, own = makeOwn(slot))
    return own
}

// The formatter a method is called on.
function thisFormatter(this: Simulator, call: NativeCall, kind: IntlKind, value: JSValue = call.thisValue): IntlSlot {
    const slot = value.type === 'reference' ? this.getHeapObject(value.ref).intl : undefined
    if (slot?.kind !== kind) return this.throwError(call.node, 'TypeError', `this is not an Intl.${kind} object.`)
    return slot
}

// Runs a method of JavaScript's own formatter. An array or a date among the arguments is
// handed over as data, and an array or an object in the answer is made in the heap.
function runMethod(this: Simulator, call: NativeCall, slot: IntlSlot, method: string): JSValue {
    const args = call.args.map(item => this.toRaw(item))
    return this.fromRaw(runOwn(this, call.node, () => ownOf(slot)[method](...args)))
}

// new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
const construct = (kind: IntlKind): Native => function (call) {
    if (!call.isNew && !KINDS[kind].bound) return this.throwError(call.node, 'TypeError', `Constructor Intl.${kind} requires 'new'`)
    const given: Given = { kind, locales: this.toRaw(arg(call, 0)), options: this.toRaw(arg(call, 1)) }
    // A language or an option JavaScript does not know throws here, as it does in JavaScript.
    const settings = runOwn(this, call.node, () => makeOwn(given).resolvedOptions()) as { locale: string }
    const slot: IntlSlot = { ...given, locale: settings.locale }
    const made = this.createObject({}, this.getPrototype(`Intl.${kind}.prototype`))
    const object = this.getHeapObject(made.ref)
    object.intl = slot
    const { bound } = KINDS[kind]
    if (bound) {
        // The function its getter gives: it knows its formatter, whoever calls it.
        const fn = this.createNativeFunction(`Intl.${kind}.${bound}`)
        this.getHeapObject(fn.ref).holds = [made]
        object.holds = [fn]
        slot.bound = fn.ref
    }
    return made
}

// The formatter a bound function belongs to.
function ownerOf(this: Simulator, call: NativeCall): JSValue | undefined {
    return call.callee ? this.getHeapObject(call.callee.ref).holds?.[0] : undefined
}

export const INTL_NATIVES: Record<string, Native> = Object.fromEntries(KIND_NAMES.flatMap(kind => {
    const { methods, bound } = KINDS[kind]
    const natives: [string, Native][] = [
        [`Intl.${kind}`, construct(kind)],
        ...methods.map((method): [string, Native] => [`Intl.${kind}.prototype.${method}`, function (call) {
            return runMethod.call(this, call, thisFormatter.call(this, call, kind), method)
        }]),
    ]
    if (bound) {
        natives.push([`get Intl.${kind}.prototype.${bound}`, function (call) {
            return { type: 'reference', ref: thisFormatter.call(this, call, kind).bound as HeapRef }
        }])
        natives.push([`Intl.${kind}.${bound}`, function (call) {
            return runMethod.call(this, call, thisFormatter.call(this, call, kind, ownerOf.call(this, call)), bound)
        }])
    }
    return natives
}))

export const INTL_OBJECTS: BuiltinObject[] = [
    { name: 'Intl', methods: KIND_NAMES },
    ...KIND_NAMES.map(kind => ({ name: `Intl.${kind}.prototype`, methods: KINDS[kind].methods, ...(KINDS[kind].bound ? { getters: [KINDS[kind].bound as string] } : null) })),
]

// The built-in functions that make a formatter: they work with `new`.
export const INTL_CONSTRUCTORS = KIND_NAMES.map(kind => `Intl.${kind}`)
