import * as ESTree from 'estree'
import type Simulator from '@/core/simulator'
import { primitive } from '@/core/simulator'
import { HeapRef, JSValue, JSValueReference, RegExpSlot } from '@/core/types'
import { Native, NativeCall, UNDEFINED, arg, isUndefined, runOwn } from '@/core/nativeCall'
import { createIterator } from '@/core/iteration'

// Regular expressions: /\d+/g, new RegExp(…), their methods test and exec, and the methods of
// texts that take one: match, matchAll, replace, replaceAll, split and search.
//
// A regular expression is an object in the heap that holds its pattern, its flags and where its
// next search starts (lastIndex). The searching itself is done by JavaScript's own RegExp, so
// every pattern means here exactly what it means in real JavaScript.

// The regular expression a value is, or undefined when it is something else.
export function regexOf(this: Simulator, value: JSValue): RegExpSlot | undefined {
    return value.type === 'reference' ? this.getHeapObject(value.ref).regex : undefined
}

// JavaScript's own regular expression for one of ours, about to search from the same place.
export const toOwnRegExp = (slot: RegExpSlot): RegExp => {
    const own = new RegExp(slot.source, slot.flags)
    own.lastIndex = slot.lastIndex
    return own
}

// How a regular expression reads as text: /pattern/flags.
export const formatRegExp = (slot: RegExpSlot) => `/${slot.source}/${slot.flags}`

// A new regular expression object. A pattern that makes no sense is a SyntaxError, as in JavaScript.
export function createRegExp(this: Simulator, node: ESTree.Node, pattern: string | RegExp, flags?: string): JSValueReference {
    const own = runOwn(this, node, () => new RegExp(pattern, flags))
    const prototype = this.readProperty(this.getGlobal('RegExp') as JSValue, 'prototype') as JSValueReference
    const value = this.createObject({}, prototype.ref)
    this.getHeapObject(value.ref).regex = { source: own.source, flags: own.flags, lastIndex: 0 }
    return value
}

// Remembers where the next search of a regular expression starts. Only /g and /y ones move.
export function moveLastIndex(this: Simulator, ref: HeapRef, lastIndex: number) {
    const object = this.getHeapObject(ref)
    if (!object.regex || object.regex.lastIndex === lastIndex) return
    object.regex = { ...object.regex, lastIndex }
    this.touchObject(ref)
}

const FLAG_PROPERTIES: Record<string, string> = {
    global: 'g',
    ignoreCase: 'i',
    multiline: 'm',
    dotAll: 's',
    unicode: 'u',
    unicodeSets: 'v',
    sticky: 'y',
    hasIndices: 'd',
}

// What a regular expression knows about itself: re.source, re.flags, re.global, re.lastIndex…
export const readRegExpProperty = (slot: RegExpSlot, key: string): JSValue | undefined => {
    if (key === 'lastIndex') return primitive(slot.lastIndex)
    if (key === 'source' || key === 'flags') return primitive(slot[key])
    if (Object.prototype.hasOwnProperty.call(FLAG_PROPERTIES, key)) return primitive(slot.flags.includes(FLAG_PROPERTIES[key]))
    return undefined
}

// One match as the program sees it: an array of the whole match and its groups, that also knows
// where it was found (index), in which text (input) and its named groups.
function toMatchValue(this: Simulator, match: RegExpMatchArray): JSValueReference {
    const groups = match.groups ? this.fromRaw({ ...match.groups }) : UNDEFINED
    // with the d flag: where the match and each of its groups start and end
    const places = (match as RegExpMatchArray & { indices?: unknown[] }).indices
    const indices = places ? this.fromRaw([...places]) : undefined
    const array = this.createArray([...match].map(item => primitive(item)))
    const properties = this.getHeapObject(array.ref).properties
    properties.index = primitive(match.index)
    properties.input = primitive(match.input)
    properties.groups = groups
    if (indices) properties.indices = indices
    return array
}

// The text a method like match() is called on.
function thisText(this: Simulator, call: NativeCall, method: string): string {
    const value = call.thisValue
    if (value.type === 'primitive' && (value.value === null || value.value === undefined)) {
        this.throwError(call.node, 'TypeError', `String.prototype.${method} called on null or undefined`)
    }
    return this.toString(value)
}

// The regular expression a method like test() is called on, with its ref.
function thisRegExp(this: Simulator, call: NativeCall, method: string): { slot: RegExpSlot, ref: HeapRef } {
    const slot = regexOf.call(this, call.thisValue)
    if (!slot) return this.throwError(call.node, 'TypeError', `Method RegExp.prototype.${method} called on incompatible receiver ${this.toString(call.thisValue)}`)
    return { slot, ref: (call.thisValue as JSValueReference).ref }
}

// What a text method searches for: the regular expression it was given, or one made from the
// text it was given instead, as match("a") does. `ref` is set for one the program holds.
function searchOf(this: Simulator, call: NativeCall, flags = ''): { own: RegExp, ref?: HeapRef } {
    const pattern = arg(call, 0)
    const slot = regexOf.call(this, pattern)
    if (slot) return { own: toOwnRegExp(slot), ref: (pattern as JSValueReference).ref }
    const source = isUndefined(pattern) ? '' : this.toString(pattern)
    return { own: runOwn(this, call.node, () => new RegExp(source, flags)) }
}

// replace() and replaceAll(): the search is a text or a regular expression, and what comes in
// its place is a text or a function that is asked for it, once for each match.
const replaceMethod = (all: boolean): Native => function (call) {
    const method = all ? 'replaceAll' : 'replace'
    const text = thisText.call(this, call, method)
    const pattern = arg(call, 0)
    const replacement = arg(call, 1)
    const slot = regexOf.call(this, pattern)
    const searchText = slot ? '' : this.toString(pattern)
    const search = () => slot ? toOwnRegExp(slot) : searchText
    type Replacer = string | ((...parts: unknown[]) => string)
    const run = (own: string | RegExp, replacer: Replacer) => runOwn(this, call.node, () => all
        ? (text as unknown as { replaceAll: typeof text.replace }).replaceAll(own, replacer as string)
        : text.replace(own, replacer as string))

    let replacer: Replacer
    if (this.isCallable(replacement)) {
        // The matches are found first. Then the function says what comes in place of each one, in order.
        const found: unknown[][] = []
        run(search(), (...parts) => {
            found.push(parts)
            return ''
        })
        const texts = found.map(parts => {
            const args = parts.map(part => typeof part === 'object' && part !== null ? this.fromRaw({ ...part }) : primitive(part as string | number | undefined))
            return this.toString(this.callValue(call.node, replacement, args, UNDEFINED, method))
        })
        let position = 0
        replacer = () => texts[position++]
    } else {
        replacer = this.toString(replacement)
    }
    const own = search()
    const result = run(own, replacer)
    if (slot && typeof own !== 'string') moveLastIndex.call(this, (pattern as JSValueReference).ref, own.lastIndex)
    return primitive(result)
}

export const REGEXP_NATIVES: Record<string, Native> = {
    // RegExp("a+", "g") and new RegExp("a+", "g"). Given a regular expression, it makes a copy.
    'RegExp': function (call) {
        const pattern = arg(call, 0)
        const flags = arg(call, 1)
        const slot = regexOf.call(this, pattern)
        if (slot && isUndefined(flags) && !call.isNew) return pattern
        const source = slot ? toOwnRegExp(slot) : isUndefined(pattern) ? '' : this.toString(pattern)
        return createRegExp.call(this, call.node, source, isUndefined(flags) ? undefined : this.toString(flags))
    },
    'RegExp.prototype.test': function (call) {
        const { slot, ref } = thisRegExp.call(this, call, 'test')
        const own = toOwnRegExp(slot)
        const found = own.test(this.toString(arg(call, 0)))
        moveLastIndex.call(this, ref, own.lastIndex)
        return primitive(found)
    },
    'RegExp.prototype.exec': function (call) {
        const { slot, ref } = thisRegExp.call(this, call, 'exec')
        const own = toOwnRegExp(slot)
        const match = own.exec(this.toString(arg(call, 0)))
        moveLastIndex.call(this, ref, own.lastIndex)
        return match ? toMatchValue.call(this, match) : primitive(null)
    },
    'RegExp.prototype.toString': function (call) {
        return primitive(formatRegExp(thisRegExp.call(this, call, 'toString').slot))
    },

    // "a1b2".match(/\d/g): every match with /g, else the first one with its groups, or null.
    'String.prototype.match': function (call) {
        const text = thisText.call(this, call, 'match')
        const { own, ref } = searchOf.call(this, call)
        const match = text.match(own)
        if (ref !== undefined) moveLastIndex.call(this, ref, own.lastIndex)
        if (!match) return primitive(null)
        return own.global ? this.createArray(match.map(item => primitive(item))) : toMatchValue.call(this, match)
    },
    // Every match with its groups, handed out one at a time (an iterator): a for...of loop
    // or [...spread] goes through them. The matches are found first, each becomes a list
    // when it is asked for.
    'String.prototype.matchAll': function (call) {
        const text = thisText.call(this, call, 'matchAll')
        const { own } = searchOf.call(this, call, 'g')
        const matches = runOwn(this, call.node, () => [...text.matchAll(own)])
        let index = 0
        return createIterator.call(this, () => index < matches.length ? toMatchValue.call(this, matches[index++]) : null)
    },
    'String.prototype.search': function (call) {
        const text = thisText.call(this, call, 'search')
        return primitive(text.search(searchOf.call(this, call).own))
    },
    'String.prototype.replace': replaceMethod(false),
    'String.prototype.replaceAll': replaceMethod(true),
    'String.prototype.split': function (call) {
        const text = thisText.call(this, call, 'split')
        const separator = arg(call, 0)
        const slot = regexOf.call(this, separator)
        const limit = isUndefined(arg(call, 1)) ? undefined : this.toNumber(arg(call, 1))
        const by = slot ? toOwnRegExp(slot) : isUndefined(separator) ? undefined : this.toString(separator)
        return this.createArray(text.split(by as string, limit).map(part => primitive(part)))
    },
}
