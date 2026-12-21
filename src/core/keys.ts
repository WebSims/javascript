// The names of properties. A property the code names with a text, like `user.name`, is kept
// under that text. Three other things live beside them in an object, under a key that no code
// can write, because it starts with a character that is not on any keyboard:
// - a property named by a symbol, like `list[Symbol.iterator]`
// - a #private field or method of a class, like `this.#count`
// - an entry of a Map or a Set
// Whatever lists the properties of an object for the program (for...in, Object.keys, JSON)
// skips these keys.

const MARK = '\u0000'

// A key that is not a text the code wrote.
export const isSpecialKey = (key: string) => key.charCodeAt(0) === 0

/* Symbols */

// The symbols JavaScript itself provides, like Symbol.iterator. Their key needs no number:
// there is only one of each.
export const wellKnownKey = (description: string) => `${MARK}@w:${description}`

// A symbol the program made with Symbol("id"): its number sets it apart from every other one.
export const symbolKey = (id: number, description: string | undefined) => `${MARK}@${id}:${description ?? ''}`

export const isSymbolKey = (key: string) => key.startsWith(`${MARK}@`)

// The method that makes an iterator, as code writes its name, and the key it is kept under.
export const ITERATOR_METHOD = '[Symbol.iterator]'
export const ITERATOR_KEY = wellKnownKey('Symbol.iterator')
// The method a `for await` loop asks for an iterator whose items come later, and its key.
export const ASYNC_ITERATOR_METHOD = '[Symbol.asyncIterator]'
export const ASYNC_ITERATOR_KEY = wellKnownKey('Symbol.asyncIterator')
// The key of the name an object gives itself for Object.prototype.toString: [object <name>].
export const TO_STRING_TAG_KEY = wellKnownKey('Symbol.toStringTag')
// The key of the method an object turns itself into a plain value with, for + and the like.
export const TO_PRIMITIVE_KEY = wellKnownKey('Symbol.toPrimitive')
// The key of the method a class or object answers `value instanceof it` with.
export const HAS_INSTANCE_KEY = wellKnownKey('Symbol.hasInstance')

// The symbols JavaScript itself provides, by the name code uses for them: Symbol.iterator, ...
export const WELL_KNOWN_SYMBOLS: Record<string, symbol> = {
    iterator: Symbol.iterator,
    asyncIterator: Symbol.asyncIterator,
    hasInstance: Symbol.hasInstance,
    toPrimitive: Symbol.toPrimitive,
    toStringTag: Symbol.toStringTag,
}

export const WELL_KNOWN_KEYS = new Map(Object.values(WELL_KNOWN_SYMBOLS).map(symbol => [symbol, wellKnownKey(symbol.description as string)]))

/* #private names */

// A #name belongs to the class that declares it: two classes can each have their own #count.
export const privateKey = (classRef: number, name: string) => `${MARK}#${name}:${classRef}`

export const isPrivateKey = (key: string) => key.startsWith(`${MARK}#`)

/* Maps and Sets */

// An entry of a Map or a Set is kept under what its key is: the text "1" and the number 1 are
// two keys, and an object is its own key.
export const ENTRY_KEY = `${MARK}k`
export const ENTRY_VALUE = `${MARK}v`

export const isEntryKey = (key: string) => key.startsWith(ENTRY_KEY)

/* For the screen */

// A key as the code writes it: `name`, `#count`, `[Symbol.iterator]`, `[Symbol(id)]`.
export const keyLabel = (key: string | number): string => {
    if (typeof key !== 'string' || !isSpecialKey(key)) return String(key)
    const text = key.slice(2)
    if (isPrivateKey(key)) return `#${text.slice(0, text.lastIndexOf(':'))}`
    if (isSymbolKey(key)) {
        const description = text.slice(text.indexOf(':') + 1)
        return key.startsWith(`${MARK}@w:`) ? `[${description}]` : `[Symbol(${description})]`
    }
    return text
}
