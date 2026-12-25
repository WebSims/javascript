import { ConsoleEntry, ExecStep, Heap, HeapObject, JSValue, PropertyFlags, Scope, Wrapped, isHole } from '@/core/types'
import { ENTRY_KEY, ENTRY_VALUE, isEntryKey, isPrivateKey, isSpecialKey, keyLabel } from '@/core/keys'
import type { Shown, ValueType } from '@/core/stepViews/types'
import { say } from '@/core/stepViews/level'

// Values, as text and by type.

export const isTdz = (value: JSValue) => value.type === 'primitive' && value.value === 'not_initialized'

const pad = (value: number) => String(value).padStart(2, '0')

// A date the way a person writes it: 2024-03-10, with the time when it is not midnight.
const formatDate = (time: number) => {
    if (Number.isNaN(time)) return 'Invalid Date'
    const date = new Date(time)
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    const seconds = date.getSeconds() || date.getMilliseconds() ? `:${pad(date.getSeconds())}` : ''
    const clock = date.getHours() || date.getMinutes() || seconds ? ` ${pad(date.getHours())}:${pad(date.getMinutes())}${seconds}` : ''
    return `Date ${day}${clock}`
}

// The object around a plain value, written as the console writes it: [Number: 5], [String: "a"].
const formatWrapper = (wraps: Wrapped): string => {
    const kind = typeof wraps
    const text = kind === 'string' ? JSON.stringify(wraps) : kind === 'bigint' ? `${String(wraps)}n` : String(wraps)
    return `[${kind === 'bigint' ? 'BigInt' : kind[0].toUpperCase() + kind.slice(1)}: ${text}]`
}

// An object that is one value to the reader, like a regular expression or a date: it is shown
// by its text, where it is used, and not as an object with properties.
export const writtenObject = (object: HeapObject | undefined): string | undefined => {
    if (object?.regex) return `/${object.regex.source}/${object.regex.flags}`
    if (object?.date !== undefined) return formatDate(object.date)
    // a formatter of Intl, by its kind and the language it writes in: NumberFormat en-US
    if (object?.intl) return `${object.intl.kind} ${object.intl.locale}`
    if (object?.wraps !== undefined) return formatWrapper(object.wraps)
    return undefined
}

// A sentence or a printed line shows this many items of an array, entries of a Map or
// properties of an object, and this many letters of a text. Then it says how many more there
// are: nobody reads 6,000 items in a sentence, and writing them out at every step takes long.
export const MAX_ITEMS = 100
export const MAX_LETTERS = 1000

// How much of a long value is written out: up to `items` things and `letters` letters it is
// whole, past that only the first `firstItems` and `firstLetters`.
type Sizes = { items: number, firstItems: number, letters: number, firstLetters: number }
const FULL: Sizes = { items: MAX_ITEMS, firstItems: MAX_ITEMS, letters: MAX_LETTERS, firstLetters: MAX_LETTERS }
// A sentence is read in a moment, and a phone shows two lines of it: a long array or text is
// on the stage, so the sentence shows how it starts and how much more there is.
const SAID: Sizes = { items: 12, firstItems: 10, letters: 120, firstLetters: 100 }

const countMore = (count: number) => count.toLocaleString('en-US')

// The first things of a long list, and how many more there are.
const cutList = <Item>(items: Item[], write: (item: Item) => string, sizes: Sizes): string[] => items.length <= sizes.items
    ? items.map(write)
    : [...items.slice(0, sizes.firstItems).map(write), `… ${countMore(items.length - sizes.firstItems)} more`]

// `asPrinted`: the way console.log writes it, where #private fields stay out.
export const formatValue = (value: JSValue | undefined, heap: Heap, depth = 0, asPrinted = false, sizes = FULL): string => {
    if (!value) return 'undefined'
    if (value.type === 'primitive') {
        const raw = value.value
        if (typeof raw === 'string') {
            return raw.length <= sizes.letters ? JSON.stringify(raw) : `${JSON.stringify(raw.slice(0, sizes.firstLetters))}… ${countMore(raw.length - sizes.firstLetters)} more letters`
        }
        if (raw === null) return 'null'
        if (raw === undefined) return 'undefined'
        if (typeof raw === 'bigint') return `${raw}n`
        return String(raw)
    }
    const object = heap[value.ref]
    if (!object) return '…'
    if (object.type === 'function') return object.classNode ? 'class' : 'function'
    if (object.builtin) return object.builtin
    const written = writtenObject(object)
    if (written) {
        // What the program added to such an object follows, as the console writes it.
        const added = depth > 0 ? [] : listRowKeys(object)
            .filter(key => !object.flags?.[key]?.hidden && !(asPrinted && isPrivateKey(key)))
            .map(key => `${keyLabel(key)}: ${formatValue(object.properties[key], heap, depth + 1, asPrinted, sizes)}`)
        return added.length ? `${written} { ${added.join(', ')} }` : written
    }
    if (object.made) return object.made === 'iterator' ? 'an iterator' : 'a generator'
    if (object.promise) {
        if (depth > 0) return 'a promise'
        if (object.promise.status === 'pending') return 'a promise that is still pending'
        return `a promise ${object.promise.status} with ${formatError(object.promise.value, heap)}`
    }
    // An error is written the way it reads, also inside another value. What the program added
    // to it follows.
    const kind = errorName(object, heap)
    if (kind !== undefined) {
        const text = formatError(value, heap)
        const added = depth > 0 ? [] : listRowKeys(object)
            .filter(key => !object.flags?.[key]?.hidden && !(asPrinted && isPrivateKey(key)))
            .map(key => `${keyLabel(key)}: ${formatValue(object.properties[key], heap, depth + 1, asPrinted, sizes)}`)
        return added.length ? `${text} { ${added.join(', ')} }` : text
    }
    if (depth > 0) return object.type === 'array' ? '[…]' : '{…}'
    if (object.type === 'array') {
        return `[${formatItems(object.elements, element => formatValue(element, heap, depth + 1, asPrinted, sizes), sizes).join(', ')}]`
    }
    if (object.type === 'object' && object.kind) {
        const name = COLLECTION_WORDS[object.kind]
        if (object.kind === 'weakmap' || object.kind === 'weakset') return `${name} { … }`
        const all = listEntries(object)
        const entries = cutList(all, ([key, value]) =>
            value ? `${formatValue(key, heap, depth + 1, asPrinted, sizes)} => ${formatValue(value, heap, depth + 1, asPrinted, sizes)}` : formatValue(key, heap, depth + 1, asPrinted, sizes), sizes)
        return all.length ? `${name}(${all.length}) { ${entries.join(', ')} }` : `${name}(0) {}`
    }
    // As the console writes an object: the properties a loop would list and the ones named by a
    // symbol, a getter without running it. A sentence also names the #private fields.
    const keys = listRowKeys(object).filter(key => !object.flags?.[key]?.hidden && !(asPrinted && isPrivateKey(key)))
    const entries = cutList(keys, key => `${keyLabel(key)}: ${object.flags?.[key]?.accessor ? `[${accessorWords(object.flags[key], 'Getter', 'Setter', '/')}]` : formatValue(object.properties[key], heap, depth + 1, asPrinted, sizes)}`, sizes)
    if (entries.length === 0) return '{}'
    return `{ ${entries.join(', ')} }`
}

const COLLECTION_WORDS = { map: 'Map', set: 'Set', weakmap: 'WeakMap', weakset: 'WeakSet' } as const

// The entries of a Map (key and value) or a Set (the value alone), in the order they were added.
export const listEntries = (object: HeapObject): [JSValue, JSValue | undefined][] => Object.keys(object.properties)
    .filter(isEntryKey)
    .map(key => [object.properties[key], object.properties[ENTRY_VALUE + key.slice(ENTRY_KEY.length)]])

// Whether a property has a getter, a setter or both, in the given words.
export const accessorWords = (flags: PropertyFlags, getter: string, setter: string, both: string) =>
    [flags.get !== undefined ? getter : '', flags.set !== undefined ? setter : ''].filter(Boolean).join(both)

// The properties of an object that get a row on the stage, by key. A #private method is left
// out, like the methods a class keeps on its prototype: it is the same for every object.
export const listRowKeys = (object: HeapObject): string[] => Object.keys(object.properties).filter(key => {
    if (!isSpecialKey(key)) return true
    if (isEntryKey(key)) return false
    if (!isPrivateKey(key)) return true
    const flags = object.flags?.[key]
    return !flags?.accessor && !flags?.readonly
})

// An error object as a sentence says it, like `TypeError: x is not a function`. Any other value as it is.
export const formatError = (value: JSValue | undefined, heap: Heap): string => {
    const object = value?.type === 'reference' ? heap[value.ref] : undefined
    if (!object || object.type === 'function' || object.promise) return formatValue(value, heap)
    const kind = errorName(object, heap)
    const message = object.properties.message
    if (message?.type !== 'primitive') return kind ?? formatValue(value, heap)
    const name = object.properties.name
    return `${kind ?? (name?.type === 'primitive' ? String(name.value) : 'Error')}: ${String(message.value)}`
}

// The name an error goes by, like TypeError: its own name, or the one of the kind of error it
// is. Undefined for a value that is no error.
export const errorName = (object: HeapObject, heap: Heap): string | undefined => {
    let name: string | undefined
    let current: HeapObject | undefined = object
    for (let hops = 0; current && hops < 100; hops++) {
        const own = Object.prototype.hasOwnProperty.call(current.properties, 'name') ? current.properties.name : undefined
        if (name === undefined && own?.type === 'primitive') name = String(own.value)
        if (current.builtin === 'Error.prototype') return name ?? 'Error'
        current = current.proto === undefined || current.proto === null ? undefined : heap[current.proto]
    }
    return undefined
}

// A printed line: texts as they are, other values as they look in code. A promise prints
// the way Node prints it.
export const formatPrint = (values: JSValue[], heap: Heap) => values
    .map(item => {
        if (item.type === 'primitive') return typeof item.value === 'string' ? item.value : formatValue(item, heap, 0, true)
        const state = heap[item.ref]?.promise
        if (!state || heap[item.ref].builtin) return formatValue(item, heap, 0, true)
        if (state.status === 'pending') return 'Promise { <pending> }'
        return `Promise { ${state.status === 'rejected' ? '<rejected> ' : ''}${formatValue(state.value, heap, 1, true)} }`
    })
    .join(' ')

// How a place of an array that holds nothing is written.
export const EMPTY_PLACE = 'empty'

// The items of an array as texts. A place that holds nothing at all (`[1, , 3]` has one) is
// written as the browser's console writes it: `empty`, or `empty × 3` for three in a row.
const formatItems = (elements: JSValue[], format: (element: JSValue) => string, sizes: Sizes): string[] => {
    // a list that is short enough is written whole
    const most = elements.length <= sizes.items ? sizes.items : sizes.firstItems
    const texts: string[] = []
    let empty = 0
    const closeRun = () => {
        if (empty > 0) texts.push(empty === 1 ? EMPTY_PLACE : `${EMPTY_PLACE} × ${empty}`)
        empty = 0
    }
    for (let index = 0; index < elements.length; index++) {
        const element = elements[index]
        if (isHole(element)) {
            empty++
            continue
        }
        closeRun()
        if (texts.length >= most) {
            texts.push(`… ${countMore(elements.length - index)} more`)
            return texts
        }
        texts.push(format(element))
    }
    closeRun()
    return texts
}

// The rows of console.table as lines of text: a row for each item of the list (or property of
// the object), a column for each property of the items. `only` is the list of columns to keep.
const formatTable = (data: JSValue, only: JSValue | undefined, heap: Heap): string => {
    const object = data.type === 'reference' ? heap[data.ref] : undefined
    if (!object || object.type === 'function' || (object.type === 'object' && object.kind)) return formatPrint([data], heap)
    const rows: [string, JSValue][] = object.type === 'array'
        ? object.elements.flatMap((item, index): [string, JSValue][] => isHole(item) ? [] : [[String(index), item]])
        : listRowKeys(object).filter(key => !object.flags?.[key]?.hidden && !isPrivateKey(key)).map(key => [keyLabel(key), object.properties[key]])
    const asked = only?.type === 'reference' ? heap[only.ref] : undefined
    const columns: string[] = []
    let hasValues = false
    const cells = rows.map(([, item]) => {
        const inner = item.type === 'reference' ? heap[item.ref] : undefined
        const row = new Map<string, string>()
        if (!inner || inner.type === 'function') {
            hasValues = true
            row.set(VALUES, formatValue(item, heap, 1, true))
            return row
        }
        const entries: [string, JSValue][] = inner.type === 'array'
            ? inner.elements.flatMap((value, index): [string, JSValue][] => isHole(value) ? [] : [[String(index), value]])
            : listRowKeys(inner).filter(key => !inner.flags?.[key]?.hidden && !isPrivateKey(key)).map(key => [keyLabel(key), inner.properties[key]])
        for (const [key, value] of entries) {
            if (!columns.includes(key)) columns.push(key)
            row.set(key, formatValue(value, heap, 1, true))
        }
        return row
    })
    const kept = asked?.type === 'array'
        ? asked.elements.map(item => item.type === 'primitive' ? String(item.value) : '')
        : [...columns, ...(hasValues ? [VALUES] : [])]
    const table = [['(index)', ...kept], ...rows.map(([index], position) => [index, ...kept.map(column => cells[position].get(column) ?? '')])]
    const widths = table[0].map((_, column) => Math.max(...table.map(row => row[column].length)))
    const line = (left: string, middle: string, right: string) => `${left}${widths.map(width => '─'.repeat(width + 2)).join(middle)}${right}`
    const write = (row: string[]) => `│ ${row.map((cell, column) => cell.padEnd(widths[column])).join(' │ ')} │`
    return [line('┌', '┬', '┐'), write(table[0]), line('├', '┼', '┤'), ...table.slice(1).map(write), line('└', '┴', '┘')].join('\n')
}

// The column of console.table for the items that are plain values, not objects.
const VALUES = 'Values'

// A box of the browser as plain values: its message, which box it is, and the answer.
export const readDialog = (entry: ConsoleEntry): [message: string, kind: string, answer: string | boolean | null | undefined] => {
    const [message, kind, answer] = entry.values.map(value => value.type === 'primitive' ? value.value : undefined)
    return [String(message), String(kind), answer as string | boolean | null | undefined]
}

// The line a box of the browser leaves in the list of printed lines.
const formatDialog = (kind: string, message: string, answer: string | boolean | null | undefined): string => {
    if (kind === 'alert') return `alert: ${message}`
    if (kind === 'confirm') return `confirm: ${message} Answer: ${answer ? 'OK' : 'Cancel'}`
    return `prompt: ${message} Answer: ${answer === null ? 'Cancel' : JSON.stringify(answer)}`
}

// What one print puts on the screen. A table is drawn with lines. Inside a group
// (console.group) every line is moved in.
export const formatEntry = (entry: ConsoleEntry, heap: Heap): string => {
    if (entry.type === 'dialog') {
        const [message, kind, answer] = readDialog(entry)
        return formatDialog(kind, message, answer)
    }
    const text = entry.type === 'table' ? formatTable(entry.values[0], entry.values[1], heap) : formatPrint(entry.values, heap)
    if (!entry.indent) return text
    const space = '  '.repeat(entry.indent)
    return text.split('\n').map(line => space + line).join('\n')
}

// Whether two values are the same one: the same plain value, or links to the same object.
export const isSameValue = (a: JSValue | undefined, b: JSValue) =>
    !!a && (a.type === 'reference' ? b.type === 'reference' && a.ref === b.ref : b.type === 'primitive' && Object.is(a.value, b.value))

// What JavaScript takes for false where it needs a yes or a no. Everything else is taken for true.
export const isTaken = (value: JSValue) =>
    value.type === 'reference' || !(value.value === false || value.value === 0 || value.value === '' || value.value === null || value.value === undefined || value.value === BigInt(0) || Number.isNaN(value.value))

// A value as a sentence says what a variable holds. An object or an array is not in the
// variable itself: the variable holds a link to it.
// A value as a sentence writes it: a long array, object or text is cut short.
export const formatSaid = (value: JSValue | undefined, heap: Heap): string => formatValue(value, heap, 0, false, SAID)

export const formatHeld = (value: JSValue | undefined, heap: Heap) => {
    const object = value?.type === 'reference' ? heap[value.ref] : undefined
    const isLink = !!object && object.type !== 'function' && !object.builtin && !object.made && !object.promise && !writtenObject(object)
    const text = formatSaid(value, heap)
    // "double now holds a function."
    const article = text === 'function' || text === 'class' ? 'a ' : ''
    return `${isLink ? say('a link to ', 'a reference to ') : article}${text}`
}

// Short form for code and titles: objects and arrays are named, not spelled out
export const formatShort = (value: JSValue | undefined, heap: Heap) => {
    if (value?.type === 'reference') {
        const object = heap[value.ref]
        if (object?.builtin && object.type !== 'function') return object.builtin
        if (writtenObject(object)) return formatValue(value, heap)
        if (object?.made) return object.made
        if (object?.promise) return 'promise'
        if (object?.type === 'array') return 'array'
        if (object?.type === 'object') return object.kind ? COLLECTION_SHORT[object.kind] : 'object'
    }
    return formatValue(value, heap)
}

const COLLECTION_SHORT = { map: 'map', set: 'set', weakmap: 'weak map', weakset: 'weak set' } as const

const CLASS_HOME = /^(.+)\.prototype$/

// The class an object keeps the methods of (its prototype): the name of that class. Undefined
// for an object of JavaScript's own, like Array.prototype.
export const nameClassHome = (home: HeapObject | undefined, heap: Heap): string | undefined => {
    const name = home?.builtin ? CLASS_HOME.exec(home.builtin)?.[1] : undefined
    // `properties.constructor` by a key of its own: a plain read finds the one every object has
    const key: string = 'constructor'
    const made = home && Object.prototype.hasOwnProperty.call(home.properties, key) ? home.properties[key] : undefined
    const maker = made?.type === 'reference' ? heap[made.ref] : undefined
    return name && maker?.type === 'function' && !maker.native && !maker.builtin ? name : undefined
}

// The class, or the function called with new, that an object was made with. Undefined for an
// object that was written as { }.
export const classOf = (object: HeapObject | undefined, heap: Heap): string | undefined =>
    object && typeof object.proto === 'number' ? nameClassHome(heap[object.proto], heap) : undefined

export const isFunctionValue = (value: JSValue | undefined, heap: Heap) =>
    value?.type === 'reference' && heap[value.ref]?.type === 'function'

export const isClassValue = (value: JSValue | undefined, heap: Heap) => {
    const object = value?.type === 'reference' ? heap[value.ref] : undefined
    return object?.type === 'function' && Boolean(object.classNode)
}

// Part of JavaScript itself, like console, Math or a class's prototype: not drawn as the program's own.
export const isBuiltin = (value: JSValue | undefined, heap: Heap) =>
    value?.type === 'reference' && Boolean(heap[value.ref]?.builtin)

// The global object: `this` where code works on no object, and globalThis.
export const isGlobalObject = (value: JSValue | undefined, heap: Heap) =>
    value?.type === 'reference' && heap[value.ref]?.builtin === 'globalThis'

// A regular expression or a date: see writtenObject.
export const isWritten = (value: JSValue | undefined, heap: Heap) =>
    value?.type === 'reference' && writtenObject(heap[value.ref]) !== undefined

export const getValueType = (value: JSValue | undefined, heap: Heap): ValueType => {
    if (!value) return 'undefined'
    if (value.type === 'reference') {
        const object = heap[value.ref]
        if (object?.type === 'function') return 'function'
        if (object?.promise && !object.builtin) return 'promise'
        return object?.type === 'array' ? 'array' : 'object'
    }
    const raw = value.value
    if (raw === null) return 'null'
    if (typeof raw === 'string') return 'string'
    if (typeof raw === 'boolean') return 'boolean'
    if (typeof raw === 'number' || typeof raw === 'bigint') return 'number'
    if (typeof raw === 'symbol') return 'symbol'
    return 'undefined'
}

export type Memory = ExecStep['memorySnapshot']

export const isEmptyScope = (scope: Scope) => Object.keys(scope.variables).length === 0

// The numbers of the kept scopes that hold a variable, by scope id, in the order they ended.
// `marks`: the symbols of the functions of the program, by their refs.
export type KeptNumbers = { get: (id: number) => number | undefined, marks?: { get: (ref: number) => string | undefined } }

// The value as the stage shows it. Objects, arrays, promises and the program's own
// functions keep their `ref`: it says which one it is.
// A function written in a scope that has ended carries the number of that kept memory.
export const showValue = (value: JSValue | undefined, { heap, ended }: Memory, numbers: KeptNumbers): Shown => {
    const type = getValueType(value, heap)
    const shown: Shown = { text: formatShort(value, heap), type }
    if (value?.type !== 'reference') return shown
    const object = heap[value.ref]
    // An iterator or a generator is shown by its word alone: it has no keys to look at.
    if (type !== 'function' && !isBuiltin(value, heap) && !isWritten(value, heap) && !object?.made) shown.ref = value.ref
    if (object?.type === 'function') {
        const mark = numbers.marks?.get(value.ref)
        if (mark) Object.assign(shown, { ref: value.ref, mark })
        // The nearest scope around the function's code that has ended and holds a variable.
        let scope: Scope | undefined = ended[object.scopeId]
        while (scope && isEmptyScope(scope)) scope = scope.parentId === null ? undefined : ended[scope.parentId]
        if (scope) shown.keeps = numbers.get(scope.id)
    }
    return shown
}
