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

// What a function of the console does, other than plainly printing its values. `line` is what
// it printed, or '' when it printed nothing. null for console.log and the like.
export const describePrint = (name: string, line: string, isTable: boolean): string | null => {
    switch (name) {
        case 'console.table':
            return isTable ? 'Print the list as a table on the screen: a row for each item, a column for each property.' : null
        case 'console.group':
        case 'console.groupCollapsed':
            return line ? `Print ${line} as the name of a group. The lines printed after it are moved in.` : 'Start a group: the lines printed after this are moved in.'
        case 'console.groupEnd':
            return 'The group ends: the next printed lines are not moved in any more.'
        case 'console.count':
            return `Count one more for this label, and print ${line} on the screen.`
        case 'console.countReset':
            return 'Set the counter of this label back to 0.'
        case 'console.assert':
            return line ? `The check is false, so console.assert prints ${line}.` : 'The check is true, so console.assert prints nothing.'
        case 'console.time':
            return 'Start a stopwatch. console.timeEnd will print how long it ran.'
        case 'console.timeEnd':
        case 'console.timeLog':
            return line ? `Print how long the stopwatch has run: ${line}. The clock here only moves while the program waits for a timer.` : 'No stopwatch with this label runs, so nothing is printed.'
        case 'console.clear':
            return 'console.clear() empties the console. Here the printed lines stay, so you can still step back.'
        default:
            return null
    }
}

export const describeNative = (name: string, code: string, value: string): string | null =>
    Object.prototype.hasOwnProperty.call(NATIVE_WORDS, name) ? NATIVE_WORDS[name](code, value) : null
