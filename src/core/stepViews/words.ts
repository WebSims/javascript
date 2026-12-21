// Words for the sentences of the steps.

const COMPARISON_WORDS: Record<string, string> = {
    '<': 'less than',
    '<=': 'less than or equal to',
    '>': 'greater than',
    '>=': 'greater than or equal to',
    '===': 'equal to',
    '==': 'equal to',
    '!==': 'not equal to',
    '!=': 'not equal to',
}

export const describeBinary = (operator: string, left: string, right: string, value: string) => {
    const comparison = COMPARISON_WORDS[operator]
    if (comparison) {
        return `Is ${left} ${comparison} ${right}? ${value === 'true' ? 'Yes' : 'No'}, so it is ${value}.`
    }
    return `${left} ${operator} ${right} is ${value}.`
}

// Every name in a sentence: `count`, `count and step`, `count, step and total`.
export const listAll = (names: string[]) =>
    names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

// Up to three names in a sentence: `count`, `count and step`, `count, step and more`.
export const listNames = (names: string[]) => {
    if (names.length <= 2) return names.join(' and ')
    return `${names.slice(0, 2).join(', ')} and more`
}

// What some built-in functions do, said in place of "… is …". `code` is the call as the line
// shows it, `value` its answer.
const NATIVE_WORDS: Record<string, (code: string, value: string) => string> = {
    'Object.freeze': code => `${code} freezes the object: from now on its properties cannot change.`,
    'Object.seal': code => `${code} seals the object: no property can be added or removed, but values can still change.`,
    'Object.preventExtensions': code => `${code} closes the object: no new property can be added.`,
    'Object.defineProperty': code => `${code} sets up one property of the object, the way the settings say.`,
    'Object.create': (code, value) => `${code} makes a new object, ${value}. What it does not have itself, it takes from the object it was made from.`,
    'Symbol': (code, value) => `${code} makes ${value}: a new value that is one of a kind.`,
    'Map': (code, value) => `${code} makes a map, ${value}: a list of keys, each with a value.`,
    'Set': (code, value) => `${code} makes a set, ${value}: a list where each value is kept only once.`,
    'Map.prototype.set': (code, value) => `${code} saves the value under its key. The map is now ${value}.`,
    'Map.prototype.get': (code, value) => value === 'undefined' ? `${code} is undefined: the map has no such key.` : `${code} is ${value}, the value saved under that key.`,
    'Set.prototype.add': (code, value) => `${code} puts the value in the set, if it is not there yet. The set is now ${value}.`,
}

export const describeNative = (name: string, code: string, value: string): string | null =>
    Object.prototype.hasOwnProperty.call(NATIVE_WORDS, name) ? NATIVE_WORDS[name](code, value) : null
