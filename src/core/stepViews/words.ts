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

// `new Number(5)`, `new String("a")`, `Object(5)`: the object around a plain value. `value` is
// how that object is written, like [Number: 5]. null when the call gave a plain value.
const describeWrapper = (code: string, value: string): string | null => {
    const made = /^\[(Number|String|Boolean|Symbol|BigInt): (.*)\]$/.exec(value)
    if (!made) return null
    const [, kind, inner] = made
    if (kind === 'Boolean') return `${code} makes an object that holds ${inner}. Every object counts as true.`
    return `${code} makes an object that holds ${inner}, not a plain ${kind === 'String' ? 'text' : kind === 'Number' ? 'number' : 'value'}.`
}

// What some built-in functions do, said in place of "… is …". `code` is the call as the line
// shows it, `value` its answer.
const NATIVE_WORDS: Record<string, (code: string, value: string) => string | null> = {
    'Number': describeWrapper,
    'String': describeWrapper,
    'Boolean': describeWrapper,
    'Object': describeWrapper,
    'structuredClone': (code, value) => `${code} makes a full copy: ${value}. The copy shares nothing with the first one.`,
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
    'Array.prototype.forEach': () => 'forEach is done. It gives nothing back.',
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

// A box of the browser: what it shows and what the call gives back. `answer` is the text typed
// into prompt (null for Cancel), or the button pressed in confirm.
export const describeDialog = (kind: string, message: string, answer: string | boolean | null | undefined): string => {
    const said = /[.!?]$/.test(message) ? message : `${message}.`
    if (!message) return `${kind} shows a box with no text.${kind === 'alert' ? '' : ` It gives back ${JSON.stringify(answer)}.`}`
    if (kind === 'alert') return `alert shows a box that says: ${said} The program waits until the box is closed.`
    if (kind === 'confirm') {
        return `confirm asks in a box: ${said} The answer is ${answer ? 'OK' : 'Cancel'}, so confirm gives back ${answer ? 'true' : 'false'}.`
    }
    return answer === null
        ? `prompt asks in a box: ${said} The box is closed with Cancel, so prompt gives back null.`
        : `prompt asks in a box: ${said} The answer is ${JSON.stringify(answer)}. prompt always gives back a text, also for a number.`
}

export const describeNative = (name: string, code: string, value: string): string | null =>
    Object.prototype.hasOwnProperty.call(NATIVE_WORDS, name) ? NATIVE_WORDS[name](code, value) : null
