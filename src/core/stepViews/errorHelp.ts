import * as ESTree from 'estree'
import { sayPromise } from '@/core/stepViews/words'
import { JSValue, Scope, isHole } from '@/core/types'
import { Memory, formatShort, isGlobalObject } from '@/core/stepViews/values'
import type { Shown } from '@/core/stepViews/types'
import { isSpecialKey } from '@/core/keys'

// What an error of JavaScript's own means, in plain words, for the sentence of the step that
// throws it. JavaScript's message names the rule that was broken. The help says what happened
// in this program: which part of the code was undefined, what the value really is, which name
// comes close to a misspelled one. undefined for an error that has no help yet.

export type ErrorSite = {
    name: string
    message: string
    // the code that threw
    node: ESTree.Node
    // memory when the error is thrown
    memory: Memory
    // the code of a node, on one line
    src: (node: ESTree.Node) => string
    // the value each name of the code is made with: null for a name that can hold another
    inits?: Map<string, ESTree.Expression | null>
    // the signs that stand before and after the node in the code: '\n' or '' at the end of a line
    around?: [string, string]
    // the code runs in a function that is not async: await does not work there
    needsAsync?: boolean
    // the value a part of the line has turned into by now, like the answer of a call
    shown?: (node: ESTree.Node) => Shown | undefined
    // the code the call of this card wrote for one of its inputs, by the name of the input
    given?: (name: string) => string | undefined
    // The two newest cards, the one that called and the one on top, and whether the function
    // on top calls itself every time it runs.
    // `isSelf`: both cards run the same function.
    calls?: { titles: (string | undefined)[], isEndless: boolean, isSelf: boolean }
}

// The values the options of a formatter that beginners use most can take.
const OPTION_VALUES: Record<string, string[]> = {
    style: ['decimal', 'currency', 'percent', 'unit'],
    notation: ['standard', 'compact', 'scientific', 'engineering'],
    dateStyle: ['full', 'long', 'medium', 'short'],
    timeStyle: ['full', 'long', 'medium', 'short'],
    weekday: ['long', 'short', 'narrow'],
    month: ['numeric', '2-digit', 'long', 'short', 'narrow'],
    year: ['numeric', '2-digit'],
    day: ['numeric', '2-digit'],
    numeric: ['always', 'auto'],
    type: ['conjunction', 'disjunction', 'unit'],
}

const sayChoices = (items: string[]) => `${items.slice(0, -1).map(item => `"${item}"`).join(', ')} or "${items[items.length - 1]}"`

/* Reading memory */

const NOTHING: JSValue = { type: 'primitive', value: undefined }

const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key)

// The scopes a name is looked up in, from where the code runs now and outwards.
// The longest read a help names as the place a missing value came from.
const MAX_SOURCE = 30

const listScopes = (memory: Memory): Scope[] => {
    const scopes: Scope[] = []
    let scope: Scope | undefined = memory.scopes[memory.scopes.length - 1]
    while (scope) {
        scopes.push(scope)
        const parentId: number | null = scope.parentId
        scope = parentId === null ? undefined : memory.scopes.find(item => item.id === parentId) ?? memory.ended[parentId]
    }
    return scopes
}

// Whether `this` is the global object where the code runs now: no scope around gives it an object.
const isGlobalThis = (memory: Memory): boolean => {
    const given = listScopes(memory).find(scope => scope.thisValue)?.thisValue
    return memory.scopes.length > 1 && (!given || (given.type === 'primitive' && (given.value === undefined || given.value === null)))
}

const readName = (memory: Memory, name: string): JSValue | undefined =>
    listScopes(memory).find(scope => hasOwn(scope.variables, name))?.variables[name].value

// The names of JavaScript's own that beginners use most, for "did you mean".
const KNOWN_GLOBALS = ['console', 'Math', 'JSON', 'Object', 'Array', 'String', 'Number', 'Boolean', 'Date', 'Map', 'Set', 'Promise', 'Symbol', 'Error', 'parseInt', 'parseFloat', 'isNaN', 'setTimeout', 'setInterval', 'alert', 'prompt', 'confirm', 'undefined', 'Infinity', 'NaN']

// Every name the code can use where it runs now: its own variables, then JavaScript's own.
const listNames = (memory: Memory): string[] =>
    [...listScopes(memory).flatMap(scope => Object.keys(scope.variables)), ...KNOWN_GLOBALS]

const PROTOTYPES: Record<string, string> = { string: 'String.prototype', number: 'Number.prototype', boolean: 'Boolean.prototype', bigint: 'BigInt.prototype', symbol: 'Symbol.prototype' }
const COLLECTIONS: Record<string, string> = { map: 'Map.prototype', set: 'Set.prototype', weakmap: 'WeakMap.prototype', weakset: 'WeakSet.prototype' }

// JavaScript's own objects are shared by all snapshots: the heap of a snapshot inherits them,
// so only for...in finds them.
const findBuiltin = (memory: Memory, name: string): number | null => {
    for (const ref in memory.heap) {
        if (memory.heap[ref].builtin === name) return Number(ref)
    }
    return null
}

// JavaScript's own object of that name, like Math or console. undefined when it has none.
const readBuiltin = (memory: Memory, name: string): JSValue | undefined => {
    const ref = findBuiltin(memory, name)
    return ref === null ? undefined : { type: 'reference', ref }
}

// The object a value takes its missing properties from.
const protoOf = (memory: Memory, value: JSValue): number | null => {
    if (value.type === 'primitive') {
        const builtin = PROTOTYPES[typeof value.value]
        return builtin ? findBuiltin(memory, builtin) : null
    }
    const object = memory.heap[value.ref]
    if (!object) return null
    if (object.proto !== undefined) return object.proto
    if (object.type === 'array') return findBuiltin(memory, 'Array.prototype')
    if (object.type === 'function') return findBuiltin(memory, 'Function.prototype')
    return findBuiltin(memory, (object.kind && COLLECTIONS[object.kind]) || 'Object.prototype')
}

// Every property name a value answers to: its own and the ones of its prototypes.
const listKeys = (memory: Memory, value: JSValue): string[] => {
    const keys: string[] = []
    let ref = value.type === 'reference' ? value.ref : protoOf(memory, value)
    for (let hops = 0; ref !== null && hops < 20; hops++) {
        const object = memory.heap[ref]
        if (!object) break
        keys.push(...Object.keys(object.properties).filter(key => !isSpecialKey(key)))
        ref = protoOf(memory, { type: 'reference', ref })
    }
    return keys
}

// The property names of one object of JavaScript's own, without the ones of its prototypes.
const ownKeys = (memory: Memory, value: JSValue): string[] => {
    const object = value.type === 'reference' ? memory.heap[value.ref] : undefined
    return object ? Object.keys(object.properties).filter(key => !isSpecialKey(key)) : []
}

// What reading `value[key]` gives, as far as memory tells without running a getter.
// undefined (not a value) when it cannot be told.
const readKey = (memory: Memory, value: JSValue, key: string): JSValue | undefined => {
    if (value.type === 'primitive' && typeof value.value === 'string') {
        if (key === 'length') return { type: 'primitive', value: value.value.length }
        if (/^\d+$/.test(key)) return { type: 'primitive', value: value.value[Number(key)] }
    }
    let ref = value.type === 'reference' ? value.ref : protoOf(memory, value)
    for (let hops = 0; ref !== null && hops < 20; hops++) {
        const object = memory.heap[ref]
        if (!object) return undefined
        if (object.type === 'array' && ref === (value.type === 'reference' ? value.ref : null)) {
            if (key === 'length') return { type: 'primitive', value: object.elements.length }
            if (/^\d+$/.test(key)) return isHole(object.elements[Number(key)]) ? NOTHING : object.elements[Number(key)] ?? NOTHING
        }
        if (hasOwn(object.properties, key)) return object.flags?.[key]?.accessor ? undefined : object.properties[key]
        ref = protoOf(memory, { type: 'reference', ref })
    }
    return NOTHING
}

// A value as the line shows it, back as a value. A text that the line shows cut stays cut.
const fromShown = (shown: Shown | undefined): JSValue | undefined => {
    if (!shown) return undefined
    if (shown.ref !== undefined) return { type: 'reference', ref: shown.ref }
    if (shown.type === 'number') return { type: 'primitive', value: Number(shown.text) }
    if (shown.type === 'boolean') return { type: 'primitive', value: shown.text === 'true' }
    if (shown.type === 'string') return { type: 'primitive', value: shown.text.slice(1, -1) }
    if (shown.type === 'null') return { type: 'primitive', value: null }
    return shown.type === 'undefined' ? NOTHING : undefined
}

// The object that `this` is where the code runs now: the one a method was called on, or the
// one a constructor makes. undefined in the main program and in a function called on its own.
export const readThis = (memory: Memory): JSValue | undefined => {
    const self = listScopes(memory).find(scope => scope.thisValue)?.thisValue
    const object = self?.type === 'reference' ? memory.heap[self.ref] : undefined
    return self && object?.type === 'object' && !isGlobalObject(self, memory.heap) ? self : undefined
}

// The value of a simple piece of code, read from memory without running anything: a name, a
// literal, a property of those. And the answer of a call that the line has worked out by now.
// undefined when it cannot be told this way.
const resolve = (site: ErrorSite, node: ESTree.Node): JSValue | undefined => {
    if (node.type === 'Identifier') return node.name === 'undefined' ? NOTHING : readName(site.memory, node.name) ?? readBuiltin(site.memory, node.name)
    if (node.type === 'Literal' && !('regex' in node)) return { type: 'primitive', value: node.value as string | number | boolean | null }
    if (node.type === 'MemberExpression' && node.object.type !== 'Super') {
        const object = resolve(site, node.object)
        const key = keyOf(site, node)
        return object && key !== undefined ? readKey(site.memory, object, key) : undefined
    }
    return node.type === 'CallExpression' || node.type === 'NewExpression' ? fromShown(site.shown?.(node)) : undefined
}

const keyOf = (site: ErrorSite, node: ESTree.MemberExpression): string | undefined => {
    if (!node.computed) return node.property.type === 'Identifier' ? node.property.name : undefined
    const key = resolve(site, node.property)
    return key?.type === 'primitive' && (typeof key.value === 'string' || typeof key.value === 'number') ? String(key.value) : undefined
}

/* Words */

const isUndefined = (value: JSValue | undefined) => value?.type === 'primitive' && value.value === undefined

// What kind of value this is, as a sentence names it: "a number", "an array".
const kindOf = (value: JSValue, memory: Memory): string => {
    if (value.type === 'reference') {
        const object = memory.heap[value.ref]
        if (object?.type === 'array') return 'an array'
        if (object?.type === 'function') return object.classNode ? 'a class' : 'a function'
        return 'an object'
    }
    if (value.value === null) return 'null'
    switch (typeof value.value) {
        case 'string': return 'a text'
        case 'number': return 'a number'
        case 'boolean': return 'a boolean'
        case 'bigint': return 'a bigint'
        case 'symbol': return 'a symbol'
        default: return 'undefined'
    }
}

// "total is 5, a number": the code, what it holds and what kind of value that is.
const describe = (site: ErrorSite, node: ESTree.Node, value: JSValue): string => {
    const code = site.src(node)
    if (value.type === 'primitive' && (value.value === undefined || value.value === null)) return `${code} is ${String(value.value)}`
    if (value.type === 'reference') return `${code} is ${kindOf(value, site.memory)}`
    return `${code} is ${formatShort(value, site.memory.heap)}, ${kindOf(value, site.memory)}`
}

// How many single-letter changes (or swaps of two neighbors) turn one word into the other.
const distance = (a: string, b: string): number => {
    const rows = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
    for (let j = 1; j <= b.length; j++) rows[0][j] = j
    for (let i = 1; i <= a.length; i++) {
        for (let j = 1; j <= b.length; j++) {
            const cost = a[i - 1] === b[j - 1] ? 0 : 1
            rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost)
            if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1)
        }
    }
    return rows[a.length][b.length]
}

// The name among `known` that `name` is most likely a misspelling of: the same letters in
// another case, or one or two letters off (one for a short name).
const findClose = (name: string, known: string[]): string | undefined => {
    const others = [...new Set(known)].filter(item => item !== name)
    const sameLetters = others.find(item => item.toLowerCase() === name.toLowerCase())
    if (sameLetters) return sameLetters
    // Every short name is one letter off another: i and j, x and y.
    if (name.length < 3) return undefined
    const allowed = name.length <= 4 ? 1 : 2
    let best: string | undefined
    let bestDistance = allowed + 1
    for (const item of others) {
        const off = distance(name, item)
        if (off < bestDistance) {
            best = item
            bestDistance = off
        }
    }
    return best
}

const CASE_RULE = 'Upper and lower case letters count.'

const didYouMean = (name: string, known: string[]) => {
    const close = findClose(name, known)
    if (!close) return ''
    return ` Did you mean ${close}?${close.toLowerCase() === name.toLowerCase() ? ` ${CASE_RULE}` : ''}`
}

// " Did you mean length?" for a property name the value does not have, when it has a close one.
// '' when it has none. A list and a string have a length that memory does not keep as a property.
export const suggestKey = (memory: Memory, holder: JSValue, key: string): string => {
    const isList = holder.type === 'reference' ? memory.heap[holder.ref]?.type === 'array' : typeof holder.value === 'string'
    return didYouMean(key, [...listKeys(memory, holder), ...(isList ? ['length'] : [])])
}

// " Did you mean PI?" for a name that one of JavaScript's own objects, like Math, does not
// have. undefined when `name` is a variable of the program, or no object of JavaScript's own.
export const suggestBuiltinKey = (memory: Memory, name: string, key: string): string | undefined => {
    const holder = readName(memory, name) ? undefined : readBuiltin(memory, name)
    return holder && !listKeys(memory, holder).includes(key) ? didYouMean(key, listKeys(memory, holder)) : undefined
}

// " Did you mean count?" for a name that comes close to one the code can use here. '' when
// none does.
export const suggestName = (memory: Memory, name: string): string => didYouMean(name, listNames(memory))

// What a method is called in JavaScript, for a name that other languages use, or that
// belongs to another kind of value here. By the kind of value it was called on.
const OTHER_NAMES: Record<string, Record<string, string>> = {
    array: { contains: 'includes', has: 'includes', append: 'push', add: 'push', each: 'forEach', size: 'length', len: 'length', count: 'length' },
    text: { contains: 'includes', has: 'includes', upper: 'toUpperCase', lower: 'toLowerCase', toUpper: 'toUpperCase', toLower: 'toLowerCase', strip: 'trim', size: 'length', len: 'length' },
    map: { put: 'set', add: 'set', push: 'set', remove: 'delete', contains: 'has', containsKey: 'has', includes: 'has', length: 'size' },
    set: { push: 'add', append: 'add', remove: 'delete', contains: 'has', includes: 'has', length: 'size' },
}

// The methods that go through the items of an array, tried on a plain object.
const ITEM_METHODS = ['forEach', 'map', 'filter', 'find', 'reduce', 'some', 'every', 'includes']

// " In JavaScript that is includes." for a method the value does not have under that name.
// '' when the name is not a known one. `code` is how the code writes the value.
const otherName = (memory: Memory, holder: JSValue, key: string, code: string): string => {
    const object = holder.type === 'reference' ? memory.heap[holder.ref] : undefined
    let kind = ''
    if (holder.type === 'primitive') kind = typeof holder.value === 'string' ? 'text' : ''
    else if (object?.type === 'object') kind = object.kind ?? 'object'
    else if (object?.type === 'array') kind = 'array'
    if (kind === 'object' && object?.proto === undefined && ITEM_METHODS.includes(key)) {
        return ` ${key} is a method of arrays, and ${code} is an object. Object.values(${code}) gives its values as an array.`
    }
    const known = hasOwn(OTHER_NAMES, kind) && hasOwn(OTHER_NAMES[kind], key) ? OTHER_NAMES[kind][key] : undefined
    if (!known) return ''
    // length and size are numbers to read, not functions to call.
    return known === 'length' || known === 'size' ? ` The number of items is ${code}.${known}, without ( ).` : ` In JavaScript that is ${known}.`
}

// The property of a class's shared object that leads back to the class.
const MAKER: string = 'constructor'

// A method called on the wrong side of a class: a static one on an object, or a method of the
// objects on the class itself. '' when the name is on neither side.
const otherSide = (memory: Memory, holder: JSValue, key: string, code: string): string => {
    const object = holder.type === 'reference' ? memory.heap[holder.ref] : undefined
    if (!object || holder.type !== 'reference') return ''
    const isFunction = (value: JSValue | undefined) => value?.type === 'reference' && memory.heap[value.ref]?.type === 'function'
    if (object.type === 'function') {
        const plan = object.classNode ? object.properties.prototype : undefined
        const shared = plan?.type === 'reference' ? memory.heap[plan.ref] : undefined
        if (!shared || !hasOwn(shared.properties, key) || !isFunction(shared.properties[key])) return ''
        return ` ${key} is a method of the objects that ${code} makes, not of the class itself. Make an object first: new ${code}(...).${key}().`
    }
    let ref = protoOf(memory, holder)
    for (let hops = 0; ref !== null && hops < 20; hops++) {
        const plan = memory.heap[ref]
        const maker = plan && hasOwn(plan.properties, MAKER) ? plan.properties[MAKER] : undefined
        const made = maker?.type === 'reference' ? memory.heap[maker.ref] : undefined
        if (made?.type === 'function' && made.classNode && hasOwn(made.properties, key) && isFunction(made.properties[key])) {
            const name = made.classNode.id?.name ?? made.name
            return name ? ` ${key} is a static method: it belongs to the class ${name}, not to the objects it makes. Write ${name}.${key}(...).` : ''
        }
        ref = protoOf(memory, { type: 'reference', ref })
    }
    return ''
}

// Whether reading `value[key]` runs a getter.
const isGetter = (memory: Memory, value: JSValue, key: string): boolean => {
    let ref = value.type === 'reference' ? value.ref : protoOf(memory, value)
    for (let hops = 0; ref !== null && hops < 20; hops++) {
        const object = memory.heap[ref]
        if (!object) return false
        if (hasOwn(object.properties, key)) return !!object.flags?.[key]?.accessor
        ref = protoOf(memory, { type: 'reference', ref })
    }
    return false
}

const METHOD_KINDS: [string, string, string][] = [['String.prototype', 'text', 'texts'], ['Array.prototype', 'array', 'arrays'], ['Number.prototype', 'number', 'numbers']]

// " toFixed is a method of numbers. Number(age) gives the number in the text." for a method
// that another kind of value has. '' when no kind has it.
const otherKind = (memory: Memory, holder: JSValue, key: string, code: string): string => {
    const object = holder.type === 'reference' ? memory.heap[holder.ref] : undefined
    const own = holder.type === 'primitive' ? (typeof holder.value === 'string' ? 'text' : typeof holder.value) : object?.type === 'array' ? 'array' : 'object'
    const found = METHOD_KINDS.find(([prototype, kind]) => {
        const proto = readBuiltin(memory, prototype)
        return kind !== own && proto && key !== 'constructor' && ownKeys(memory, proto).includes(key)
    })
    if (!found) return ''
    const [, kind, plural] = found
    const says = ` ${key} is a method of ${plural}.`
    if (own === 'text' && kind === 'number') return `${says} Number(${code}) gives the number in the text.`
    if (own === 'number' && kind === 'text') return `${says} String(${code}) turns the number into a text.`
    return says
}

/* Why a piece of code is undefined or null */

// Why a built-in function gave back undefined or null, by its name.
const EMPTY_ANSWERS: Record<string, string> = {
    'Map.prototype.get': 'the Map has no such key',
    'Array.prototype.find': 'no item passed the test',
    'Array.prototype.findLast': 'no item passed the test',
    'Array.prototype.pop': 'the array was empty',
    'Array.prototype.shift': 'the array was empty',
    'Array.prototype.at': 'the array has no item there',
    'Array.prototype.forEach': 'forEach gives nothing back',
    'String.prototype.match': 'nothing in the text matched',
    'RegExp.prototype.exec': 'nothing in the text matched',
    'console.log': 'console.log prints, and gives nothing back',
}


// The name of the built-in function this code names, like 'Array.prototype.find'.
// undefined for a function of the program, and where memory does not tell.
const builtinOf = (site: ErrorSite, callee: ESTree.Node): string | undefined => {
    let called = resolve(site, callee)
    // `[3, 1].find(...)`: an array written out has the methods of every array.
    if (!called && callee.type === 'MemberExpression' && callee.object.type === 'ArrayExpression') {
        const methods = readBuiltin(site.memory, 'Array.prototype')
        const key = keyOf(site, callee)
        called = methods && key !== undefined ? readKey(site.memory, methods, key) : undefined
    }
    return called?.type === 'reference' ? site.memory.heap[called.ref]?.builtin : undefined
}

// Whether this code names a function the program wrote itself.
const isOwnFunction = (site: ErrorSite, callee: ESTree.Node): boolean => {
    const called = resolve(site, callee)
    const object = called?.type === 'reference' ? site.memory.heap[called.ref] : undefined
    return object?.type === 'function' && !object.builtin
}

const NO_RETURN = 'A function without a return gives back undefined.'

// Says what `node` is and, when memory tells, why: a property the object does not have, an
// item past the end of a list, a call that gave nothing back.
const explainMissing = (site: ErrorSite, node: ESTree.Node, missing: string): string => {
    const code = site.src(node)
    const plain = `${code} is ${missing}`
    if (node.type === 'CallExpression') {
        const builtin = node.callee.type === 'Super' ? undefined : builtinOf(site, node.callee)
        if (builtin) return hasOwn(EMPTY_ANSWERS, builtin) ? `${code} gave back ${missing}: ${EMPTY_ANSWERS[builtin]}.` : `${code} gave back ${missing}.`
        return missing === 'undefined' && node.callee.type !== 'Super' && isOwnFunction(site, node.callee) ? `${code} gave back undefined. ${NO_RETURN}` : `${code} gave back ${missing}.`
    }
    // null or undefined written out in the code needs no "is".
    if (node.type === 'Literal' || (node.type === 'Identifier' && node.name === 'undefined')) return `${missing} has no properties.`
    if (node.type === 'ThisExpression') {
        return missing === 'undefined' ? `${plain} here: the function was called on its own, not as a method of an object.` : `${plain}.`
    }
    if (node.type === 'Identifier') {
        // `const found = list.find(...)`: the call that made the name gave it this.
        const init = site.inits?.get(node.name)
        if (init?.type === 'CallExpression' && (init.callee.type === 'Identifier' || init.callee.type === 'MemberExpression')) {
            const call = `${site.src(init.callee)}(${init.arguments.length ? '...' : ''})`
            const builtin = builtinOf(site, init.callee)
            if (builtin) return `${plain}: ${call} gave that back${hasOwn(EMPTY_ANSWERS, builtin) ? `, because ${EMPTY_ANSWERS[builtin]}` : ''}.`
            if (missing === 'undefined' && isOwnFunction(site, init.callee)) return `${plain}: ${call} gave that back. ${NO_RETURN}`
            return `${plain}: ${call} gave that back.`
        }
        if (missing !== 'undefined') return `${plain}.`
        // `const last = list[3]`: the read that made the name found nothing.
        if (init?.type === 'MemberExpression' && site.src(init).length <= MAX_SOURCE) return `${plain}: it got that from ${site.src(init)}.`
        const scope = listScopes(site.memory).find(item => hasOwn(item.variables, node.name))
        return scope?.variables[node.name].declarationType === 'param'
            ? `${plain}: the call gave no value for ${node.name}.`
            : `${plain}: it has no value yet.`
    }
    if (node.type !== 'MemberExpression' || node.object.type === 'Super' || missing !== 'undefined') return `${plain}.`
    if (node.object.type === 'ThisExpression' && isGlobalThis(site.memory)) {
        return `${plain}: this is the global object here, because the function was called on its own, not as a method of an object.`
    }
    const holder = resolve(site, node.object)
    const key = keyOf(site, node)
    const holderCode = site.src(node.object)
    // `user.address` where user is a promise: the property is on the value in it.
    const promise = warnOfPromise(site, node.object)
    if (promise) return `${plain}: ${promise}`
    // `list[i]` where i is undefined or NaN: the place itself is the mistake.
    const place = node.computed && node.property.type !== 'Literal' ? resolve(site, node.property) : undefined
    if (place?.type === 'primitive' && (place.value === undefined || Number.isNaN(place.value))) {
        return `${plain}: ${site.src(node.property)} is ${String(place.value)}, and nothing in ${holderCode} has that place.`
    }
    if (!holder || key === undefined) return `${plain}.`
    const length = readKey(site.memory, holder, 'length')
    const isList = holder.type === 'reference' ? site.memory.heap[holder.ref]?.type === 'array' : typeof holder.value === 'string'
    if (isList && /^-?\d+$/.test(key) && length?.type === 'primitive' && typeof length.value === 'number') {
        const count = length.value
        if (Number(key) < 0) return `${plain}: the items of ${holderCode} are counted from 0, so nothing is at ${key}.`
        if (Number(key) >= count) {
            const word = holder.type === 'primitive' ? 'letter' : 'item'
            const items = count === 1 ? `1 ${word}` : `${count} ${word}s`
            return count === 0 ? `${plain}: ${holderCode} is empty.` : `${plain}: ${holderCode} has ${items}, so the last one is ${holderCode}[${count - 1}].`
        }
        return `${plain}.`
    }
    const keys = listKeys(site.memory, holder)
    if (keys.includes(key)) return `${plain}.`
    if (holder.type === 'primitive') return `${plain}: ${describe(site, node.object, holder)}, and has no ${key}.`
    const object = site.memory.heap[holder.ref]
    if (key === 'length' && object?.type === 'object' && !object.kind) {
        return `${plain}: an object has no length. Object.keys(${holderCode}).length counts its properties.`
    }
    return `${plain}: ${holderCode} has no property ${key}.${didYouMean(key, keys)}`
}

/* The errors */

// Names that a browser gives a page, and names that Node.js gives a program. JavaScript itself
// does not have them, and neither does the simulator.
const PAGE_NAMES = ['document', 'window', 'navigator', 'location', 'history', 'localStorage', 'sessionStorage', 'fetch', 'XMLHttpRequest', 'requestAnimationFrame', 'addEventListener', 'Image', 'Audio']
const NODE_NAMES = ['require', 'process', 'module', 'exports', '__dirname', '__filename', 'Buffer']

// Words JavaScript writes in small letters only. With a capital letter they are plain names.
const SMALL_WORDS = ['true', 'false', 'null', 'if', 'else', 'for', 'while', 'switch', 'return', 'function', 'new', 'typeof', 'let', 'const', 'var']

const PRINT = 'To print on the screen, write console.log(...).'
const ASK = 'To ask for a text, write prompt(...).'

// What to write in JavaScript for a name that other languages have.
const OTHER_WORDS: Record<string, string> = {
    print: PRINT, println: PRINT, printf: PRINT, puts: PRINT, echo: PRINT, write: PRINT, writeln: PRINT, cout: PRINT,
    input: ASK, raw_input: ASK, gets: ASK, readline: ASK, readLine: ASK, scanf: ASK,
    len: 'The number of items is a property: write list.length.',
    str: 'To make a text, write String(...).',
    int: 'To make a whole number, write parseInt(...).',
    float: 'To make a number, write Number(...).',
    bool: 'To make a boolean, write Boolean(...).',
}

const NO_VALUE = ['None', 'nil', 'Nil', 'NIL', 'none']

// JavaScript's own objects whose properties beginners write without the object: floor(2.5).
const OWNERS = ['console', 'Math', 'JSON', 'Object', 'Array', 'Number', 'Intl']
const KINDS: [string, string][] = [['Array.prototype', 'an array'], ['String.prototype', 'a text']]

// Help for a name that is not a variable but means something: a word of another language,
// a JavaScript word with a capital letter, a property written without its object.
const sayOtherWord = (site: ErrorSite, name: string): string | undefined => {
    if (name === 'System') return 'System.out.println is Java. In JavaScript, write console.log(...).'
    if (name === 'self') return 'self is not a word of JavaScript. Inside a method, the object is called this.'
    if (NO_VALUE.includes(name)) return `${name} is not a word of JavaScript. For "no value", write null.`
    if (hasOwn(OTHER_WORDS, name)) return `JavaScript has no ${name}. ${OTHER_WORDS[name]}`
    const { memory } = site
    for (const owner of OWNERS) {
        const holder = readBuiltin(memory, owner)
        const value = holder && readKey(memory, holder, name)
        if (!holder || !value || isUndefined(value) || !ownKeys(memory, holder).includes(name)) continue
        const isFunction = value.type === 'reference' && memory.heap[value.ref]?.type === 'function'
        return `${name} belongs to ${owner}: write ${owner}.${name}${isFunction ? '(...)' : ''}.`
    }
    if (name === 'length') return 'length is a property of an array or a text. Write it after one and a dot, like list.length.'
    for (const [prototype, kind] of KINDS) {
        const holder = readBuiltin(memory, prototype)
        if (holder && name !== 'constructor' && ownKeys(memory, holder).includes(name)) {
            return `${name} is a method of ${kind}. Write it after ${kind === 'a text' ? 'the text' : 'the array'} and a dot, like ${kind === 'a text' ? 'name' : 'list'}.${name}(...).`
        }
    }
    return undefined
}

type Help = { name: string, message: RegExp, say: (site: ErrorSite, match: RegExpMatchArray) => string | undefined }

// The object of `a.b`, `a.b = 1`, `a.b++` or `a.b()`: the part that has to be an object.
// A promise where the value in it is meant, like `items` in `items.map(...)` after `const items =
// load()`: the words that say so. '' when `node` gives no promise.
const warnOfPromise = (site: ErrorSite, node: ESTree.Node, code = site.src(node)): string => {
    const { needsAsync } = site
    if (node.type === 'CallExpression') {
        // The call is over, so memory has no promise to show: an async function always gives one.
        // So do then, catch and finally, and Promise.all and its kind.
        const called = node.callee.type === 'Super' ? undefined : resolve(site, node.callee)
        const made = called?.type === 'reference' ? site.memory.heap[called.ref] : undefined
        const isAsync = made?.type === 'function' && (made.builtin ? /^Promise\./.test(made.builtin) : !!made.node?.async && !made.node.generator)
        return isAsync ? sayPromise(code, code, { gave: true, needsAsync }) : ''
    }
    const value = resolve(site, node)
    const object = value?.type === 'reference' ? site.memory.heap[value.ref] : undefined
    if (!object?.promise || object.builtin) return ''
    const init = node.type === 'Identifier' ? site.inits?.get(node.name) : undefined
    return sayPromise(code, init?.type === 'CallExpression' ? site.src(init) : code, { needsAsync })
}

// The same for what a message of JavaScript names: `items`, `load(...)` or `[object Promise]`.
const warnOfPromiseNamed = (site: ErrorSite, subject: string): string => {
    if (subject === '[object Promise]') return 'This is a promise, not the value in it. To take the value out, write await in front of it.'
    const [, name, call] = /^([\w$]+)(\(\.\.\.\))?$/.exec(subject) ?? []
    if (!name) return ''
    const named: ESTree.Identifier = { type: 'Identifier', name }
    return call
        ? warnOfPromise(site, { type: 'CallExpression', callee: named, arguments: [], optional: false }, `${name}()`)
        : warnOfPromise(site, named, name)
}

// A built-in was given something that is no function where it needs one. `got` is how
// JavaScript names what it got, like "undefined" or "number 4".
const explainGiven = (site: ErrorSite, call: ESTree.CallExpression | ESTree.NewExpression, got: string): string => {
    const who = call.type === 'NewExpression' ? `new ${site.src(call.callee)}` : site.src(call.callee)
    const value = got.replace(/^(number|string|boolean|bigint) /, '')
    // new Promise(): JavaScript says "Promise resolver undefined".
    if (/^Promise resolver /.test(got)) return 'new Promise needs a function to run: new Promise((resolve, reject) => { ... }).'
    return explainGivenCall(site, call, who, `, ${value}`) ?? `${who} needs a function to call, and got ${value}.`
}

// `setTimeout(greet(), 1000)`: the ( ) run greet now, and its answer is handed over.
// undefined when the first value of the call is no call of a function.
const explainGivenCall = (site: ErrorSite, call: ESTree.CallExpression | ESTree.NewExpression, who: string, answer = ''): string | undefined => {
    const given = call.arguments[0] as ESTree.Node | undefined
    if (given?.type !== 'CallExpression' || given.callee.type === 'Super') return undefined
    if (!isOwnFunction(site, given.callee) && !builtinOf(site, given.callee)) return undefined
    const fix = given.arguments.length ? `() => ${site.src(given)}` : `${site.src(given.callee)} without ( )`
    return `${site.src(given)} was called right here, and ${who} got its answer${answer}. To hand over the function itself, write ${fix}.`
}

const findHolder = (node: ESTree.Node): ESTree.Node | undefined => {
    if (node.type === 'MemberExpression') return node.object.type === 'Super' ? undefined : node.object
    if (node.type === 'AssignmentExpression' && node.left.type === 'MemberExpression') return findHolder(node.left)
    if (node.type === 'UpdateExpression' && node.argument.type === 'MemberExpression') return findHolder(node.argument)
    if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression') return findHolder(node.callee)
    if (node.type === 'UnaryExpression' && node.argument.type === 'MemberExpression') return findHolder(node.argument)
    return undefined
}

const CALL_RULE = 'Only a function can be called with ( ).'

const HELP: Help[] = [
    {
        name: 'RangeError',
        message: /^Maximum call stack size exceeded$/,
        say: site => {
            const full = 'Too many calls wait inside each other, and there is no room for one more.'
            const [caller, top] = site.calls?.titles ?? []
            const name = top?.slice(0, top.indexOf('('))
            // The function calls itself before anything could end it.
            if (site.calls?.isEndless && name) return `${full} ${name} calls itself every time it runs, and nothing stops it. It needs a case that ends without a new call: an if with a return, before the call.`
            // `sum(3)` calls `sum(3)`: the test that should end the calls sees the same value each time.
            if (top && caller === top && !top.endsWith('()')) return `${full} ${caller} calls ${top} again: the input never changes, so the calls never end.`
            // `fact(-1)`: the inputs change, but move away from the case that ends the calls.
            if (top && site.calls?.isSelf && top.length <= MAX_SOURCE) return `${full} The newest call is ${top}. Does its input ever reach the case that ends the calls?`
            return `${full} Does a function here call itself without ever stopping?`
        },
    },
    {
        name: 'TypeError',
        message: /^Cannot read properties of (undefined|null) \(reading '(.*)'\)$/,
        say: (site, [, missing, key]) => {
            const holder = findHolder(site.node)
            if (!holder) return `The code tries to read ${key} from ${missing}. Only an object, an array or a text has properties to read.`
            return `${explainMissing(site, holder, missing)} So there is nothing to read ${key} from.`
        },
    },
    {
        name: 'TypeError',
        message: /^Cannot set properties of (undefined|null) \(setting '(.*)'\)$/,
        say: (site, [, missing, key]) => {
            const holder = findHolder(site.node)
            if (!holder) return `The code tries to put ${key} into ${missing}. Only an object or an array can take it.`
            return `${explainMissing(site, holder, missing)} So there is no object to put ${key} in.`
        },
    },
    {
        name: 'TypeError',
        message: /^(.+) is not a function$/,
        say: (site, [, subject]) => {
            const callee = site.node.type === 'CallExpression' || site.node.type === 'NewExpression' ? site.node.callee : site.node.type === 'TaggedTemplateExpression' ? site.node.tag : undefined
            if (!callee || callee.type === 'Super') return CALL_RULE
            const value = resolve(site, callee)
            // The function that is called is fine: it was given something else where it needs a function.
            if (site.node.type !== 'TaggedTemplateExpression' && ((value?.type === 'reference' && site.memory.heap[value.ref]?.type === 'function') || builtinOf(site, callee))) {
                return explainGiven(site, site.node as ESTree.CallExpression | ESTree.NewExpression, subject)
            }
            // `load().map(...)` where load is async: the array is in the promise it gave.
            const promise = callee.type === 'MemberExpression' && callee.object.type !== 'Super' && !value ? warnOfPromise(site, callee.object) : ''
            if (promise) return `${promise} A promise has no method ${callee.type === 'MemberExpression' ? keyOf(site, callee) ?? 'like that' : ''}.`
            // `temp.f()` where f is a getter: reading it gave the value already.
            if (callee.type === 'MemberExpression' && callee.object.type !== 'Super') {
                const holder = resolve(site, callee.object)
                const key = keyOf(site, callee)
                if (holder && key !== undefined && isGetter(site.memory, holder, key)) {
                    const got = site.shown?.(callee)?.text
                    return `${key} is a getter: reading ${site.src(callee)} gives its value${got ? `, ${got}` : ''}. A getter is read, not called. Write ${site.src(callee)} without ( ).`
                }
            }
            if (callee.type === 'MemberExpression' && callee.object.type !== 'Super' && isUndefined(value)) {
                const holder = resolve(site, callee.object)
                const key = keyOf(site, callee)
                const keys = holder ? listKeys(site.memory, holder) : []
                const waits = warnOfPromise(site, callee.object)
                if (waits && key !== undefined && !keys.includes(key)) return `${waits} A promise has no method ${key}.`
                if (holder && key !== undefined && !keys.includes(key)) {
                    const who = holder.type === 'primitive' ? `${describe(site, callee.object, holder)}, and` : site.src(callee.object)
                    const code = site.src(callee.object)
                    const side = otherSide(site.memory, holder, key, code)
                    if (side) return `${who} has no method ${key}.${side}`
                    return `${who} has no method ${key}.${didYouMean(key, keys) || otherName(site.memory, holder, key, code) || otherKind(site.memory, holder, key, code)} ${CALL_RULE}`
                }
            }
            if (callee.type === 'Literal' || (callee.type === 'Identifier' && callee.name === 'undefined')) return CALL_RULE
            if (isUndefined(value)) return `${explainMissing(site, callee, 'undefined')} ${CALL_RULE}`
            // `name.length()`: a property that is read, not called.
            const isRead = callee.type === 'MemberExpression' && value?.type === 'primitive' && site.node.type === 'CallExpression' && site.node.arguments.length === 0
            // `apply(twice(5), 5)`: the input got the answer of a call, where the function was meant.
            const given = callee.type === 'Identifier' ? site.given?.(callee.name) : undefined
            const called = given ? /^([A-Za-z_$][\w$.]*)\(.*\)$/.exec(given)?.[1] : undefined
            if (value && called && given && given.length <= MAX_SOURCE) return `${describe(site, callee, value)}, not a function. The call gave it ${given}: that is the answer of ${called}, not ${called} itself. To pass the function, write ${called} without ( ).`
            if (value) return `${describe(site, callee, value)}, not a function. ${isRead ? `Write ${site.src(callee)} without ( ).` : CALL_RULE}`
            return CALL_RULE
        },
    },
    {
        name: 'TypeError',
        message: /^(.+) is not a constructor$/,
        say: site => {
            const callee = site.node.type === 'NewExpression' ? site.node.callee : undefined
            const value = callee && callee.type !== 'Super' ? resolve(site, callee) : undefined
            const what = callee && value ? `${describe(site, callee, value)}. ` : ''
            return `${what}new only works on a class, or on a function written with the word function.`
        },
    },
    {
        name: 'ReferenceError',
        message: /^(.+) is not defined$/,
        say: (site, [, name]) => {
            if (PAGE_NAMES.includes(name)) return `${name} belongs to a web page in a browser. This simulator runs JavaScript on its own, with no page around it, so ${name} is not there.`
            if (NODE_NAMES.includes(name)) return `${name} belongs to Node.js, a program that runs JavaScript outside the browser. This simulator does not have it.`
            if (name !== name.toLowerCase() && SMALL_WORDS.includes(name.toLowerCase())) return `JavaScript writes ${name.toLowerCase()} in small letters only.`
            // Inside a method or a constructor: a property of the object, written without `this.`
            const self = readThis(site.memory)
            const own = self && name !== 'constructor' && listKeys(site.memory, self).includes(name) ? readKey(site.memory, self, name) : undefined
            if (own) {
                const isMethod = own.type === 'reference' && site.memory.heap[own.ref]?.type === 'function'
                return isMethod ? `${name} is a method of the object, not a function on its own. Inside a method, write this.${name}(...).`
                    : `${name} is a property of the object, not a variable. Inside a method, write this.${name}.`
            }
            if (self && site.node.type === 'AssignmentExpression' && site.node.left.type === 'Identifier' && site.node.left.name === name) {
                const written = site.src(site.node.right)
                return `No variable is named ${name} here. To give the object a property, write this.${name} = ${written.length <= 24 ? written : '...'}.`
            }
            const close = didYouMean(name, listNames(site.memory))
            if (close) return `No variable is named ${name} here.${close}`
            // The code does make this name, but in a place that has ended or cannot be seen from here.
            if (site.inits?.has(name)) return `${name} is made inside a function or { }, and lives only there. Here, no variable has that name.`
            const other = sayOtherWord(site, name)
            if (other) return other
            // A word that stands alone where a value is expected: most likely a text without quotes.
            const isAlone = site.around && /^[(,=[:]$/.test(site.around[0]) && /^[);,\]}\n]?$/.test(site.around[1])
            if (isAlone) return `No variable is named ${name} here. For a text, write "${name}" in quotes. For a variable, make it first with let or const.`
            if (site.around?.[1] === '(') {
                return /^[A-Z]/.test(name)
                    ? `No class is named ${name} here. Make it first with class ${name} { }, or check the spelling.`
                    : `No function is named ${name} here. Make it first with function ${name}() { }, or check the spelling.`
            }
            return `No variable is named ${name} here. Make it first with let or const, or check the spelling.`
        },
    },
    {
        name: 'ReferenceError',
        message: /^Cannot access '(.+)' before initialization$/,
        say: (_, [, name]) => `${name} is made with let, const or class on a line that has not run yet. Until that line runs, ${name} cannot be used.`,
    },
    {
        name: 'TypeError',
        message: /^Assignment to constant variable\.$/,
        say: site => {
            const { node } = site
            const target = node.type === 'AssignmentExpression' ? node.left : node.type === 'UpdateExpression' ? node.argument : node
            const what = target.type === 'Identifier' ? `${target.name} was made with const, so it` : 'A variable made with const'
            return `${what} keeps its first value for good. Make it with let if it must change.`
        },
    },
    {
        name: 'TypeError',
        message: /^(.+) is not iterable/,
        // JavaScript names what is not a list: a variable can be looked up.
        say: (site, [, subject]) => warnOfPromiseNamed(site, subject) || 'Only a list of items can be gone through one by one: an array, a text, a Map or a Set. For the properties of an object, use Object.keys(object).',
    },
    {
        name: 'TypeError',
        message: /^Class constructor (.*) cannot be invoked without 'new'$/,
        say: (_, [, name]) => `A class makes an object only with new: write new ${name || 'Name'}(...).`,
    },
    {
        name: 'ReferenceError',
        message: /^Must call super constructor in derived class/,
        say: () => 'A class that extends another has no this until its constructor has called super(...). Call super(...) first.',
    },
    {
        name: 'ReferenceError',
        message: /^Super constructor may only be called once$/,
        say: () => 'super(...) sets up the object once. A second call is not allowed.',
    },
    {
        name: 'TypeError',
        message: /^Cannot convert undefined or null to object$/,
        say: () => 'This built-in function needs an object to work on, and got undefined or null.',
    },
    {
        name: 'TypeError',
        message: /^Reduce of empty array with no initial value$/,
        say: () => 'reduce starts from the first item, and this array has none. Give it a value to start from: reduce(fn, 0).',
    },
    {
        name: 'TypeError',
        message: /^Cannot mix BigInt and other types/,
        say: () => 'A bigint (like 10n) and a number cannot be in one calculation. Turn one into the other first, with BigInt(n) or Number(big).',
    },
    {
        name: 'RangeError',
        message: /^Invalid array length$/,
        say: () => 'The length of an array is a whole number from 0 up.',
    },
    {
        name: 'SyntaxError',
        message: /JSON/,
        say: () => 'JSON.parse got a text that is not JSON. In JSON, names and texts are in double quotes, and no comma comes after the last item.',
    },
    {
        name: 'TypeError',
        message: /^Cannot assign to read only property '(.+)' of/,
        say: (_, [, key]) => `${key} is locked: the object is frozen, or the property is read-only. It keeps the value it has.`,
    },
    {
        name: 'TypeError',
        message: /^Cannot add property (.+), object is not extensible$/,
        say: (_, [, key]) => `This object is frozen or sealed, so it takes no new property ${key}.`,
    },
    {
        name: 'TypeError',
        message: /^Cannot delete property '(.+)' of/,
        say: (_, [, key]) => `This object is frozen or sealed, so ${key} cannot be taken out of it.`,
    },
    {
        name: 'TypeError',
        message: /^Cannot use 'in' operator to search for/,
        say: () => 'in looks for a property name in an object. The right side here is not an object.',
    },
    {
        name: 'TypeError',
        message: /^Right-hand side of 'instanceof' is not/,
        say: () => 'instanceof asks whether an object was made by a class, so its right side must be a class or a function.',
    },
    {
        name: 'TypeError',
        message: /^Cannot (read|write) private member (#\S+)/,
        say: (_, [, , key]) => `${key} is private: only objects made by the class that declares ${key} have it.`,
    },
    {
        name: 'TypeError',
        message: /^Cannot convert object to primitive value$/,
        say: () => 'JavaScript needs this object as text or as a number, and the object cannot give one: its toString() and valueOf() give no plain value.',
    },
    {
        name: 'TypeError',
        message: /^Cannot convert a Symbol value to a (string|number)$/,
        say: (_, [, target]) => `A symbol does not turn into ${target === 'string' ? 'text' : 'a number'} by itself. Use String(symbol) or symbol.description for its text.`,
    },
    {
        name: 'TypeError',
        message: /^Cannot destructure /,
        say: site => {
            // `function show({ name })` called as `show()`: the pattern stands between the ( ) of a function.
            const isParameter = site.node.type === 'ObjectPattern' && site.around && /^[(,]$/.test(site.around[0]) && /^[),]$/.test(site.around[1])
            if (!isParameter) return 'Taking values out with { } or [ ] needs an object or an array on the right side. Here it is undefined or null.'
            const names = site.src(site.node)
            const gave = site.message.endsWith('null.') ? 'null' : 'no value'
            return `The call gave ${gave} for the parameter${names.length <= 24 ? ` ${names}` : ''}, so there is no object to take values out of.`
        },
    },
    {
        name: 'TypeError',
        message: /^Generator is already running$/,
        say: () => 'A generator runs one next() at a time. Its own code cannot call next() on it while it runs.',
    },
    {
        name: 'RangeError',
        message: /^Invalid time value/,
        say: () => 'This date is not a real moment: JavaScript could not read what it was made from. A date is made like new Date("2024-03-10").',
    },
    {
        name: 'RangeError',
        message: /^Invalid count value|digits argument must be between|precision .* out of range|radix must be|Invalid string length/,
        say: () => 'The built-in function got a number outside of what it accepts.',
    },
    {
        name: 'TypeError',
        message: /^The "callback" argument must be of type function\. Received (.+)$/,
        say: (site, [, got]) => site.node.type === 'CallExpression' ? explainGiven(site, site.node, got) : 'A timer needs a function to call later.',
    },
    {
        name: 'TypeError',
        message: /^The comparison function must be either a function or undefined/,
        say: site => (site.node.type === 'CallExpression' ? explainGivenCall(site, site.node, site.src(site.node.callee)) : undefined)
            ?? 'sort takes a function that compares two items, like (a, b) => a - b. Without one it sorts as texts.',
    },
    {
        name: 'TypeError',
        message: /^Converting circular structure to JSON/,
        say: () => 'An object in it links back to itself, so writing it all out would never end. JSON holds values inside values, but no link that goes round in a circle.',
    },
    {
        name: 'SyntaxError',
        message: /^Invalid regular expression: /,
        say: () => 'The pattern is not complete, or a sign stands where it has no meaning. Every ( and [ needs its partner, and a sign like ( + * ? that is meant as itself needs a \\ in front.',
    },
    // The formatters of Intl. JavaScript on this computer writes these messages, so some browsers word them another way.
    {
        name: 'TypeError',
        message: /^Constructor (Intl\.\w+) requires 'new'$/,
        say: (_, [, name]) => `A formatter is made with new: write new ${name}(...).`,
    },
    {
        name: 'TypeError',
        message: /currency code is required|undefined currency/i,
        say: () => 'The style "currency" needs to know which money. Add it to the options, like currency: "USD".',
    },
    {
        name: 'RangeError',
        message: /^Value (.+) out of range for Intl\.\w+ options property (\w+)$|^invalid value "?(.+?)"? for option (\w+)$/,
        say: (_, [, value, option, otherValue, otherOption]) => {
            const allowed = OPTION_VALUES[option ?? otherOption]
            return `The option ${option ?? otherOption} does not know "${value ?? otherValue}". ${allowed ? `It can be ${sayChoices(allowed)}.` : 'Check its spelling.'}`
        },
    },
    {
        name: 'RangeError',
        message: /^Incorrect locale information provided$|^invalid language tag/i,
        say: () => 'The first value names a language and a place, like "en-US", "de" or "ja-JP". JavaScript does not know this one.',
    },
    {
        name: 'RangeError',
        message: /invalid currency code/i,
        say: () => 'A currency is written with its three letters, like "USD", "EUR" or "JPY".',
    },
    {
        name: 'RangeError',
        message: /^Invalid time zone/i,
        say: () => 'A time zone is written like "UTC" or "Europe/Paris".',
    },
]

export const explainError = (site: ErrorSite): string | undefined => {
    for (const help of HELP) {
        if (help.name !== site.name) continue
        const match = site.message.match(help.message)
        if (match) return help.say(site, match)
    }
    return undefined
}
