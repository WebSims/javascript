import type { ValueType } from '@/core/stepViews/types'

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

// One side of an operator as a hint needs it: the type of its value and, for an object, which one.
export type Side = { type: ValueType, ref?: number } | undefined

export const TYPE_WORDS: Record<ValueType, string> = {
    number: 'a number', string: 'a text', boolean: 'a boolean', undefined: 'undefined', null: 'null',
    symbol: 'a symbol', function: 'a function', object: 'an object', array: 'an array', promise: 'a promise',
}

// A text that reads like a number, as the code or the stage writes it: '3', "18".
const isNumberText = (text: string) => /^(['"`])\s*-?\d+(\.\d+)?\s*\1$/.test(text)

const HELD = ['object', 'array', 'function', 'promise']
const SUMS = ['-', '*', '/', '%', '**']

// Why an operator gave an answer a beginner may not expect, like "12" for 1 + '2'. It is the
// moment the mistake shows, so the sentence says the rule. null when the answer needs no word.
const explainBinary = (operator: string, left: string, right: string, value: string, [a, b]: [Side, Side]): string | null => {
    if (!a || !b) return null
    const isStrict = operator === '===' || operator === '!=='
    const isLoose = operator === '==' || operator === '!='
    if ((isStrict || isLoose) && a.ref !== undefined && b.ref !== undefined && a.ref !== b.ref && HELD.includes(a.type)) {
        const what = a.type === b.type && a.type !== 'promise' ? `${a.type}s` : 'objects'
        return `two different ${what}, even if they look the same`
    }
    // `cat === same`, where both names lead to one object: equal because it is the same one.
    if ((isStrict || isLoose) && a.ref !== undefined && a.ref === b.ref && HELD.includes(a.type)) {
        return `both link to the same ${a.type}`
    }
    // `10 % 3` and `2 ** 3`: signs a beginner has not met at school.
    if (a.type === 'number' && b.type === 'number' && /^\d+$/.test(left) && /^\d+$/.test(right)) {
        const [x, y] = [Number(left), Number(right)]
        if (operator === '%' && y > 0 && x <= Number.MAX_SAFE_INTEGER) {
            const times = Math.floor(x / y)
            if (times === 0) return `${y} does not go into ${x}, so all of ${x} is left over`
            return `${y} goes into ${x} ${times === 1 ? 'once' : `${times} times`}, and ${x % y === 0 ? 'nothing' : x % y} is left over`
        }
        if (operator === '**' && y >= 2 && y <= 5) return `that is ${Array.from({ length: y }, () => left).join(' * ')}`
    }
    // `total / count` with a count of 0: no error, but no number to work with either.
    if (a.type === 'number' && b.type === 'number' && (operator === '/' || operator === '%') && Number(right) === 0) {
        if (value === 'NaN') return operator === '%' || Number(left) === 0 ? `${operator === '%' ? 'a division' : '0 divided'} by 0 has no answer` : null
        return 'a division by 0 gives no error in JavaScript, but Infinity'
    }
    // `"age" in cat`: the question is whether the object has that property.
    if (operator === 'in' && a.type === 'string' && b.type === 'object' && /^["'`]/.test(left) && !/\s/.test(right)) {
        return `${right} has ${value === 'true' ? 'a' : 'no'} property named ${left}`
    }
    if (isStrict && a.type !== b.type && !HELD.includes(a.type) && !HELD.includes(b.type)) {
        return `${TYPE_WORDS[a.type]} is never === ${TYPE_WORDS[b.type]}`
    }
    const texts = [a.type === 'string' ? left : null, b.type === 'string' ? right : null]
    const isMixed = (a.type === 'string' && b.type === 'number') || (a.type === 'number' && b.type === 'string')
    if (isLoose && isMixed && value === String(operator === '==')) return `${operator} turns the text into a number first`
    if (['<', '<=', '>', '>='].includes(operator) && texts.every(text => text !== null && isNumberText(text))) {
        return 'texts are compared letter by letter'
    }
    if (operator === '+' && isMixed && texts.some(text => text !== null && isNumberText(text))) {
        return `${texts[0] ?? texts[1]} is a text, so + joins the two`
    }
    if (value === 'NaN' && (operator === '+' || SUMS.includes(operator))) {
        if (a.type === 'undefined' || b.type === 'undefined') return 'undefined is not a number'
        const text = SUMS.includes(operator) ? texts.find(item => item !== null && !isNumberText(item)) : undefined
        if (text) return `${text} is not a number`
    }
    return null
}

// A number as the code writes it, as a whole number and the count of digits after its point.
// null for a number written another way, like 1e21.
const toDecimal = (text: string) => {
    const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text)
    if (!match) return null
    const digits = match[3] ?? ''
    return { whole: BigInt(`${match[1]}${match[2]}${digits}`), places: digits.length }
}

// The true answer of a sum of two numbers as written, like '0.3' for 0.1 + 0.2. JavaScript
// keeps a number in binary, so its own answer can be a tiny bit off. null when it is not known.
const sumExactly = (operator: string, left: string, right: string): string | null => {
    const [a, b] = [toDecimal(left), toDecimal(right)]
    if (!a || !b || !['+', '-', '*'].includes(operator)) return null
    const places = operator === '*' ? a.places + b.places : Math.max(a.places, b.places)
    const scale = (part: { whole: bigint, places: number }) => part.whole * BigInt(`1${'0'.repeat(places - part.places)}`)
    const whole = operator === '*' ? a.whole * b.whole : operator === '+' ? scale(a) + scale(b) : scale(a) - scale(b)
    const isNegative = whole < BigInt(0)
    const digits = (isNegative ? -whole : whole).toString().padStart(places + 1, '0')
    const text = places ? `${digits.slice(0, -places)}.${digits.slice(-places)}`.replace(/\.?0+$/, '') : digits
    return `${isNegative ? '-' : ''}${text}`
}

// A promise where the value in it is meant, like `user` in `user.name` after `const user =
// getUser()`: what it is, and what to write. `made` is the code that gave the promise. `gave`
// is set for a call, which gave the promise then and there. `needsAsync`: the code is in a
// function that is not async, where await does not work.
export const sayPromise = (code: string, made: string, { gave = false, needsAsync = false } = {}) =>
    `${code} ${gave ? 'gave' : 'is'} a promise, not the value in it. To take the value out, write await ${made}${needsAsync ? ', and mark this function async' : ''}.`

// The true answer of a sum is said beside JavaScript's when it has at most this many digits
// after its point.
const MAX_EXACT_DIGITS = 6

// `sides` are given where the values of both sides are known: then the sentence can say why.
// `reason` is a why the caller knows already. It ends the sentence itself.
export const describeBinary = (operator: string, left: string, right: string, value: string, sides?: [Side, Side], reason?: string) => {
    if (reason) {
        const answer = value === 'true' ? 'Yes' : 'No'
        return COMPARISON_WORDS[operator] ? `Is ${left} ${COMPARISON_WORDS[operator]} ${right}? ${answer}: ${reason}` : `${left} ${operator} ${right} is ${value}: ${reason}`
    }
    const why = sides ? explainBinary(operator, left, right, value, sides) : null
    const exact = sides?.every(side => side?.type === 'number') ? sumExactly(operator, left, right) : null
    // Only for an answer someone would work out in their head: not for a long random number.
    const isShort = exact !== null && (exact.split('.')[1] ?? '').length <= MAX_EXACT_DIGITS
    if (exact !== null && isShort && Number(exact) !== Number(value) && value.length > exact.length) {
        return `${left} ${operator} ${right} is ${value}, not ${exact}: computers keep decimals a tiny bit off.`
    }
    const comparison = COMPARISON_WORDS[operator]
    if (comparison) {
        const answer = value === 'true' ? 'Yes' : 'No'
        return `Is ${left} ${comparison} ${right}? ${answer}${why ? `: ${why}.` : `, so it is ${value}.`}`
    }
    return `${left} ${operator} ${right} is ${value}${why ? `: ${why}` : ''}.`
}

// Every name in a sentence: `count`, `count and step`, `count, step and total`.
export const listAll = (names: string[]) =>
    names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

// The places from `from` up to `to`, as a sentence names them: "place 3", "places 3 and 4", "places 3 to 6".
export const namePlaces = (from: number, to: number) =>
    from === to ? `place ${from}` : `places ${from} ${to === from + 1 ? 'and' : 'to'} ${to}`

// What a write to an array does to its length, in words: a write past the end leaves empty
// places before it, a new length makes the array longer or cuts it. '' when the length stays.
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
// What each formatter of Intl is for.
const FORMATTER_WORDS: Record<string, string> = {
    NumberFormat: 'its format method writes a number the way that language does',
    DateTimeFormat: 'its format method writes a date the way that language does',
    ListFormat: 'its format method writes a list in words, with commas and "and"',
    RelativeTimeFormat: 'its format method writes a time in words, like "3 days ago"',
    PluralRules: 'its select method says which word form goes with a number, like "one" or "other"',
    Collator: 'its compare method puts texts in the order that language uses',
}

const NATIVE_WORDS: Record<string, (code: string, value: string) => string | null> = {
    ...Object.fromEntries(Object.entries(FORMATTER_WORDS).map(([kind, words]) => [`Intl.${kind}`, (code: string, value: string) => `${code} makes a formatter, ${value}: ${words}.`])),
    'Number': describeWrapper,
    'String': describeWrapper,
    'Boolean': describeWrapper,
    'Object': describeWrapper,
    'structuredClone': (code, value) => `${code} makes a full copy: ${value}. The copy shares nothing with the first one.`,
    'Object.keys': (code, value) => `${code} makes a new array of the property names: ${value}.`,
    'Object.values': (code, value) => `${code} makes a new array of the values: ${value}.`,
    'Object.entries': code => `${code} makes a new array of pairs: each pair is a property name and its value.`,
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
