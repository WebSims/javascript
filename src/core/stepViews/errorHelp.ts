import * as ESTree from 'estree'
import { JSValue, Scope, isHole } from '@/core/types'
import { Memory, formatShort } from '@/core/stepViews/values'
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
}

/* Reading memory */

const NOTHING: JSValue = { type: 'primitive', value: undefined }

const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key)

// The scopes a name is looked up in, from where the code runs now and outwards.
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

// The value of a simple piece of code, read from memory without running anything: a name, a
// literal, a property of those. undefined when it cannot be told this way.
const resolve = (site: ErrorSite, node: ESTree.Node): JSValue | undefined => {
    if (node.type === 'Identifier') return node.name === 'undefined' ? NOTHING : readName(site.memory, node.name)
    if (node.type === 'Literal' && !('regex' in node)) return { type: 'primitive', value: node.value as string | number | boolean | null }
    if (node.type === 'MemberExpression' && node.object.type !== 'Super') {
        const object = resolve(site, node.object)
        const key = keyOf(site, node)
        return object && key !== undefined ? readKey(site.memory, object, key) : undefined
    }
    return undefined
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

const didYouMean = (name: string, known: string[]) => {
    const close = findClose(name, known)
    return close ? ` Did you mean ${close}?` : ''
}

// " Did you mean length?" for a property name the value does not have, when it has a close one.
// '' when it has none. A list and a string have a length that memory does not keep as a property.
export const suggestKey = (memory: Memory, holder: JSValue, key: string): string => {
    const isList = holder.type === 'reference' ? memory.heap[holder.ref]?.type === 'array' : typeof holder.value === 'string'
    return didYouMean(key, [...listKeys(memory, holder), ...(isList ? ['length'] : [])])
}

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

/* Why a piece of code is undefined or null */

// Says what `node` is and, when memory tells, why: a property the object does not have, an
// item past the end of a list, a call that gave nothing back.
const explainMissing = (site: ErrorSite, node: ESTree.Node, missing: string): string => {
    const code = site.src(node)
    const plain = `${code} is ${missing}`
    if (node.type === 'CallExpression') {
        return missing === 'undefined' ? `${code} gave back undefined. A function without a return gives back undefined.` : `${code} gave back null.`
    }
    // null or undefined written out in the code needs no "is".
    if (node.type === 'Literal' || (node.type === 'Identifier' && node.name === 'undefined')) return `${missing} has no properties.`
    if (node.type === 'ThisExpression') {
        return missing === 'undefined' ? `${plain} here: the function was called on its own, not as a method of an object.` : `${plain}.`
    }
    if (node.type === 'Identifier') {
        if (missing !== 'undefined') return `${plain}.`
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
    if (!holder || key === undefined) return `${plain}.`
    const holderCode = site.src(node.object)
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
    return `${plain}: ${holderCode} has no property ${key}.${didYouMean(key, keys)}`
}

/* The errors */

// Names that a browser gives a page, and names that Node.js gives a program. JavaScript itself
// does not have them, and neither does the simulator.
const PAGE_NAMES = ['document', 'window', 'navigator', 'location', 'history', 'localStorage', 'sessionStorage', 'fetch', 'XMLHttpRequest', 'requestAnimationFrame', 'addEventListener', 'Image', 'Audio']
const NODE_NAMES = ['require', 'process', 'module', 'exports', '__dirname', '__filename', 'Buffer']

type Help = { name: string, message: RegExp, say: (site: ErrorSite, match: RegExpMatchArray) => string | undefined }

// The object of `a.b`, `a.b = 1`, `a.b++` or `a.b()`: the part that has to be an object.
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
        say: () => 'Too many calls wait inside each other, and there is no room for one more. Does a function here call itself without ever stopping?',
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
            if (value?.type === 'reference' && site.memory.heap[value.ref]?.type === 'function') {
                return `${site.src(callee)} needs a function to call, and got ${subject.replace(/^(number|string|boolean) /, '')}.`
            }
            if (callee.type === 'MemberExpression' && callee.object.type !== 'Super' && isUndefined(value)) {
                const holder = resolve(site, callee.object)
                const key = keyOf(site, callee)
                const keys = holder ? listKeys(site.memory, holder) : []
                if (holder && key !== undefined && !keys.includes(key)) {
                    const who = holder.type === 'primitive' ? `${describe(site, callee.object, holder)}, and` : site.src(callee.object)
                    return `${who} has no method ${key}.${didYouMean(key, keys) || otherName(site.memory, holder, key, site.src(callee.object))} ${CALL_RULE}`
                }
            }
            if (callee.type === 'Literal' || (callee.type === 'Identifier' && callee.name === 'undefined')) return CALL_RULE
            if (isUndefined(value)) return `${explainMissing(site, callee, 'undefined')} ${CALL_RULE}`
            if (value) return `${describe(site, callee, value)}, not a function. ${CALL_RULE}`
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
            const known = [...listScopes(site.memory).flatMap(scope => Object.keys(scope.variables)), ...KNOWN_GLOBALS]
            const close = findClose(name, known)
            if (!close) return `No variable is named ${name} here. Make it first with let or const, or check the spelling.`
            const caseOnly = close.toLowerCase() === name.toLowerCase()
            return `No variable is named ${name} here. Did you mean ${close}?${caseOnly ? ' Upper and lower case letters count.' : ''}`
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
        say: () => 'Only a list of items can be gone through one by one: an array, a text, a Map or a Set. For the properties of an object, use Object.keys(object).',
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
        say: () => 'Taking values out with { } or [ ] needs an object or an array on the right side. Here it is undefined or null.',
    },
    {
        name: 'TypeError',
        message: /^Generator is already running$/,
        say: () => 'A generator runs one next() at a time. Its own code cannot call next() on it while it runs.',
    },
    {
        name: 'RangeError',
        message: /^Invalid count value|digits argument must be between|precision .* out of range|radix must be|Invalid time value|Invalid string length/,
        say: () => 'The built-in function got a number outside of what it accepts.',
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
