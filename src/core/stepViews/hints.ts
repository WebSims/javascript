import * as ESTree from 'estree'
import { Heap, JSValue } from '@/core/types'
import type { Sub } from '@/core/stepViews/types'
import type { Side } from '@/core/stepViews/words'
import { isPrivateKey, keyLabel } from '@/core/keys'

// Hints at the answer of a built-in function, where that answer is most likely not what a
// beginner expects. The step is the moment the mistake shows, so its sentence says the rule.

// What a hint needs to know of the call.
export type NativeAnswer = {
    // the built-in by its full name, like 'Array.prototype.sort'
    name: string
    call: ESTree.CallExpression
    // what the method was called on, as it stands in the code by now
    holder: Sub | undefined
    // the first value given to the call, as a sentence says it
    given: string | undefined
    // the first value given to the call is an array
    givenList: boolean
    // every value given to the call, as a sentence says it: undefined where it has no short form
    givens: (string | undefined)[]
    value: JSValue | undefined
    heap: Heap
    // nothing uses the answer: the call is a line of its own
    isAlone: boolean
}

// The methods of an array that make a new array or a text, and leave the array as it is.
const LEAVES_ARRAY = ['slice', 'concat', 'filter', 'map', 'flat', 'flatMap', 'join', 'toSorted', 'toReversed', 'toSpliced', 'with']

// A text as the code or the stage writes it: 'abc', "12px".
const isText = (text: string | undefined): text is string => text !== undefined && /^(['"`]).*\1$/s.test(text)

// The first two numbers of a sorted array that stand in the wrong order for numbers.
const findUnsorted = (value: JSValue | undefined, heap: Heap): [number, number] | null => {
    const array = value?.type === 'reference' ? heap[value.ref] : undefined
    if (array?.type !== 'array') return null
    const items = array.elements.map(item => item.type === 'primitive' ? item.value : null)
    if (!items.every(item => typeof item === 'number')) return null
    const at = items.findIndex((item, index) => index > 0 && items[index - 1] > item)
    return at > 0 ? [items[at - 1], items[at]] : null
}

// What the built-ins of the first weeks give back, for a beginner who meets them here first.
const BASIC_WORDS: Record<string, string> = {
    'Math.random': 'a number picked by chance, from 0 up to 1',
    'Math.floor': 'rounded down to a whole number',
    'Math.ceil': 'rounded up to a whole number',
    'Math.round': 'rounded to the nearest whole number',
    'Math.trunc': 'the part before the point',
    'Math.max': 'the biggest of the numbers',
    'Math.min': 'the smallest of the numbers',
    'Math.abs': 'the number without its sign',
    'parseInt': 'the whole number the text starts with',
    'parseFloat': 'the number the text starts with',
    'String.prototype.toUpperCase': 'a new text in capital letters',
    'String.prototype.toLowerCase': 'a new text in small letters',
    'String.prototype.trim': 'a new text without the spaces at its ends',
}

// A whole number as a sentence says it, like the 3 of slice(0, 3).
const toPlace = (text: string | undefined) => text !== undefined && /^-?\d+$/.test(text) ? Number(text) : undefined

const countOf = (text: string, part: string) => part === '' ? 0 : text.split(part).length - 1

// ": what the answer is." for a built-in that looks into a text or an array, or takes a part
// of it: includes, indexOf, slice, at, replace and the like. '' when there is nothing to add.
const explainLookup = ({ name, call, holder, givens, givenList, value, heap }: NativeAnswer): string => {
    const isOfText = name.startsWith('String.prototype.')
    if (!isOfText && !name.startsWith('Array.prototype.')) return ''
    const method = name.replace(/^.*\.prototype\./, '')
    const count = call.arguments.length
    const [first, second] = givens
    const answer = value?.type === 'primitive' ? value.value : undefined
    const made = value?.type === 'reference' ? heap[value.ref] : undefined
    const whole = isOfText ? 'the text' : 'the array'
    const [item, items] = isOfText ? ['character', 'characters'] : ['item', 'items']
    const start = isOfText ? '' : 'a new array with '
    // the text the method was called on, when the sentence has all of it
    const callee = call.callee.type === 'MemberExpression' ? call.callee.object : undefined
    const written = callee?.type === 'Literal' && typeof callee.value === 'string' ? callee.value : undefined
    const source = !isOfText ? undefined : isText(holder?.text) ? holder.text.slice(1, -1) : written
    const part = isText(first) ? first.slice(1, -1) : undefined

    if (count === 1 && first !== undefined && typeof answer === 'boolean' && (method === 'includes' || method === 'startsWith' || method === 'endsWith')) {
        // "banana".includes("Nan"): the letters are there, but not in this size
        const isOtherCase = !answer && source !== undefined && part !== undefined && source.toLowerCase()[method](part.toLowerCase())
        const size = isOtherCase ? ' A capital letter and a small one are different.' : ''
        if (method === 'includes') return `: ${first} is ${answer ? '' : 'not '}in ${whole}.${size}`
        if (!isOfText) return ''
        return `: the text ${answer ? `${method === 'startsWith' ? 'starts' : 'ends'} with` : `does not ${method === 'startsWith' ? 'start' : 'end'} with`} ${first}.${size}`
    }
    if (count === 1 && first !== undefined && typeof answer === 'number' && (method === 'indexOf' || method === 'lastIndexOf')) {
        if (answer < 0) return `: -1 means that ${first} is not in ${whole}.`
        const which = method === 'indexOf' ? 'first' : 'last'
        return isOfText && part !== undefined && part.length > 1
            ? `: the ${which} ${first} starts at place ${answer} of the text.`
            : `: the ${which} ${first} is at place ${answer} of ${whole}.`
    }
    if (method === 'slice' || (method === 'substring' && isOfText)) {
        const length = typeof answer === 'string' ? answer.length : made?.type === 'array' ? made.elements.length : undefined
        if (length === undefined || (isOfText && source === undefined)) return ''
        const from = toPlace(first)
        const to = toPlace(second)
        if (count === 0) return isOfText ? '' : ': a new array with the same items, a copy.'
        if (count === 1 && from !== undefined && from < 0 && method === 'slice' && length === -from) {
            return length === 1 ? `: ${start}the last ${item}.` : `: ${start}the last ${length} ${items}.`
        }
        if (count === 1 && from !== undefined && from >= 0 && length > 0) return `: ${start}the ${items} from place ${from} to the end.`
        if (count === 2 && from !== undefined && to !== undefined && from >= 0 && to - from === length) {
            return length === 1
                ? `: ${start}the ${item} at place ${from}. It stops before place ${to}.`
                : `: ${start}the ${items} from place ${from} to place ${to - 1}. It stops before place ${to}.`
        }
        return ''
    }
    if (method === 'at' || (method === 'charAt' && isOfText)) {
        const place = toPlace(first)
        if (count !== 1 || place === undefined || (isOfText ? typeof answer !== 'string' || answer === '' : value === undefined || answer === undefined && value.type === 'primitive')) return ''
        if (place >= 0) return `: the ${item} at place ${place}.`
        return place === -1 ? `: the last ${item}.` : `: the ${item} ${-place} places from the end.`
    }
    if (method === 'concat' && !isOfText && count === 1 && givenList && made?.type === 'array') return ': a new array with the items of both.'
    if (!isOfText || source === undefined || typeof answer !== 'string') return ''

    if (method === 'repeat' && count === 1 && (toPlace(first) ?? 0) > 1 && source !== '') return `: "${source}" ${first} times in a row.`
    if ((method === 'replace' || method === 'replaceAll') && count === 2 && part !== undefined && isText(second)) {
        if (answer === source) return `: ${first} is not in the text, so nothing changes.`
        if (method === 'replaceAll') return `: a new text with ${second} in place of every ${first}.`
        return countOf(source, part) > 1 ? `: a new text. Only the first ${first} turns into ${second}.` : `: a new text with ${second} in place of ${first}.`
    }
    if ((method === 'padStart' || method === 'padEnd') && toPlace(first) === answer.length && answer.length > source.length) {
        const filler = count === 1 ? 'spaces' : isText(second) ? second : undefined
        if (filler) return `: filled up with ${filler} at the ${method === 'padStart' ? 'start' : 'end'}, to ${answer.length} characters.`
    }
    return ''
}

// ": what the answer is." for one of those built-ins. '' when the call changed nothing, like
// Math.floor(3), or when it is not one of them.
const explainBasic = (native: NativeAnswer, sayAnswer: () => string): string => {
    const { name, call, holder, given, value, heap } = native
    // A text cut into an array, and an array joined into a text: where the cuts and the joins are.
    if (name === 'String.prototype.split' && value?.type === 'reference' && call.arguments.length === 1 && isText(given)) {
        const between = given.slice(1, -1)
        return between === '' ? ': a new array with each character of the text.'
            : between === ' ' ? ': a new array of the pieces between the spaces.' : `: a new array of the pieces between each ${given}.`
    }
    const joined = holder?.ref !== undefined ? heap[holder.ref] : undefined
    if (name === 'Array.prototype.join' && joined?.type === 'array' && joined.elements.length > 1) {
        if (call.arguments.length === 0) return ': the items joined into one text, with a comma between them.'
        if (isText(given)) {
            const between = given.slice(1, -1)
            return between === '' ? ': the items joined into one text.' : `: the items joined into one text, with ${between === ' ' ? 'a space' : given} between them.`
        }
    }
    // With one item or none there is nothing to put between: the text in the call shows nowhere.
    if (name === 'Array.prototype.join' && joined?.type === 'array' && joined.elements.length <= 1 && call.arguments.length === 1 && isText(given) && given.length > 2) {
        return joined.elements.length === 0 ? ': the array is empty, so the text is empty too.' : `: only one item, so no ${given} is put in.`
    }
    const looked = explainLookup(native)
    if (looked) return looked
    if (value?.type !== 'primitive' || Number.isNaN(value.value)) return ''
    // the value the call started from, to see whether it did anything
    const start = name.startsWith('String.prototype.') || name.startsWith('Number.prototype.') ? holder?.text : given
    if (name === 'Number' && isText(given) && typeof value.value === 'number') return ': the text turned into a number.'
    if (name === 'String' && given !== undefined && !isText(given) && typeof value.value === 'string') return `: ${given} turned into a text.`
    if (name === 'Number.prototype.toFixed' && typeof value.value === 'string') {
        const digits = /\.(\d+)$/.exec(value.value)?.[1].length ?? 0
        return `: a text, with ${digits === 0 ? 'no digits' : digits === 1 ? '1 digit' : `${digits} digits`} after the point.`
    }
    const words = Object.prototype.hasOwnProperty.call(BASIC_WORDS, name) ? BASIC_WORDS[name] : undefined
    if (!words || (call.arguments.length <= 1 && start === sayAnswer())) return ''
    if ((name === 'Math.max' || name === 'Math.min') && call.arguments.length < 2) return ''
    return `: ${words}.`
}

// The words that follow the answer in the sentence: ": why." or ", but …". '' when the answer
// needs no word. `sayAnswer` gives the answer as the sentence says it: asked only when needed.
export const explainNative = (native: NativeAnswer, sayAnswer: () => string = () => ''): string => {
    const { name, call, holder, given, givenList, value, heap, isAlone } = native
    const method = name.replace(/^.*\.prototype\./, '')
    const isOf = (kind: string) => name.startsWith(`${kind}.prototype.`)
    const callee = call.callee.type === 'MemberExpression' ? call.callee : undefined
    const owner = callee?.object.type === 'Identifier' ? callee.object.name : undefined

    if (isOf('Array') && (method === 'sort' || method === 'toSorted') && call.arguments.length === 0) {
        const pair = findUnsorted(value, heap)
        if (pair) return `: ${method} compares as texts, so ${pair[0]} comes before ${pair[1]}. Write ${method}((a, b) => a - b).`
    }
    if (isOf('Array') && (method === 'push' || method === 'unshift') && !isAlone) {
        return `: ${method} gives back the new length, not the array.`
    }
    if (isOf('String') && isAlone && value?.type === 'primitive' && typeof value.value === 'string') {
        // A text never changes: the method gave a new one, and this line drops it.
        return owner && holder ? `, but nothing keeps it: ${owner} is still ${holder.text}.` : ', but nothing keeps it.'
    }
    if (isOf('Array') && isAlone && LEAVES_ARRAY.includes(method)) {
        return owner ? `, but nothing keeps it. ${method} does not change ${owner}.` : ', but nothing keeps it.'
    }
    // `nums.includes("2")` where the array holds the number 2, or the other way round.
    const array = holder?.ref !== undefined ? heap[holder.ref] : undefined
    const isMiss = value?.type === 'primitive' && (value.value === false || value.value === -1)
    if (isOf('Array') && (method === 'includes' || method === 'indexOf') && isMiss && array?.type === 'array' && given !== undefined && call.arguments.length === 1) {
        const holds = (wanted: string | number) => array.elements.some(item => item.type === 'primitive' && item.value === wanted)
        if (isText(given) && given.length > 2 && !Number.isNaN(Number(given.slice(1, -1))) && holds(Number(given.slice(1, -1)))) {
            return `: ${given} is a text, and the array holds the number ${Number(given.slice(1, -1))}.`
        }
        if (/^-?\d+(\.\d+)?$/.test(given) && holds(given)) return `: ${given} is a number, and the array holds the text "${given}".`
    }
    const isNaN = value?.type === 'primitive' && Number.isNaN(value.value)
    if (isNaN && givenList && (name === 'Math.max' || name === 'Math.min') && call.arguments.length === 1) {
        const first = call.arguments[0]
        return `: ${name} takes numbers, not an array. Write ${first.type === 'Identifier' ? `${name}(...${first.name})` : 'the numbers without [ ]'}.`
    }
    if (isNaN && isText(given)) {
        if (name === 'Number') return `: ${given} is not a number.`
        if (name === 'parseInt' || name === 'parseFloat') return `: ${given} does not start with a number.`
    }
    return explainBasic(native, sayAnswer)
}

const EQUALITIES = ['===', '!==', '==', '!=']
const ORDERS = ['<', '<=', '>', '>=']
const PLAIN = ['string', 'number', 'boolean']

// The longest code a hint writes out as what to write in its place.
const MAX_ADVICE = 48

type Src = (node: ESTree.Node) => string

// Why a comparison gave an answer a beginner may not expect, from the way it is written. The
// reason ends the sentence itself. `left` and `right` are the two sides as the sentence says
// them. '' when the comparison needs no word.
export const explainComparison = (test: ESTree.BinaryExpression, [a, b]: [Side, Side], [left, right]: [string, string], src: Src): string => {
    const { operator } = test
    if (test.left.type === 'PrivateIdentifier' || !(EQUALITIES.includes(operator) || ORDERS.includes(operator))) return ''
    // `18 < age < 25`: the first comparison is a true or false by now.
    if (ORDERS.includes(operator) && test.left.type === 'BinaryExpression' && ORDERS.includes(test.left.operator) && a?.type === 'boolean') {
        const both = `${src(test.left)} && ${src(test.left.right)} ${operator} ${src(test.right)}`
        const advice = both.length <= MAX_ADVICE ? `write ${both}` : 'join two tests with &&'
        return `${src(test.left)} is ${left} by now, and ${left} counts as ${left === 'true' ? 1 : 0}. To check both, ${advice}.`
    }
    // `i < nums`: the array, where the number of its items is meant
    const lists: [ESTree.Node, Side, Side][] = [[test.left, a, b], [test.right, b, a]]
    for (const [side, own, other] of lists) {
        if (!ORDERS.includes(operator) || own?.type !== 'array' || other?.type !== 'number' || (side.type !== 'Identifier' && side.type !== 'MemberExpression')) continue
        const written = src(side)
        return `an array is not a number. ${written.length <= MAX_ADVICE ? `For how many items it has, write ${written}.length.` : 'For how many items it has, use .length.'}`
    }
    if (!EQUALITIES.includes(operator)) return ''
    // `result === NaN`
    if (left === 'NaN' || right === 'NaN') {
        const isName = (side: ESTree.Node) => side.type === 'Identifier' && side.name === 'NaN'
        const asked = isName(test.left) ? test.right : test.left
        const written = isName(asked) || src(asked).length > MAX_ADVICE ? '...' : src(asked)
        return `NaN is never equal to anything, not even to NaN. To check for it, write Number.isNaN(${written}).`
    }
    // `typeof x === undefined`
    const sides: [ESTree.Node, Side, ESTree.Node][] = [[test.left, b, test.right], [test.right, a, test.left]]
    for (const [side, other, otherNode] of sides) {
        if (side.type !== 'UnaryExpression' || side.operator !== 'typeof' || !other || other.type === 'string') continue
        const isUndefined = otherNode.type === 'Identifier' && otherNode.name === 'undefined'
        return `typeof always gives a text, like "number". ${isUndefined ? `Write ${src(side)} ${operator} "undefined".` : 'Compare it with a text.'}`
    }
    // `name.toLowerCase === "ana"`: the function, not its answer
    const pairs: [ESTree.Node, Side, Side][] = [[test.left, a, b], [test.right, b, a]]
    for (const [side, own, other] of pairs) {
        if (own?.type !== 'function' || !other || !PLAIN.includes(other.type) || (side.type !== 'MemberExpression' && side.type !== 'Identifier')) continue
        const written = src(side)
        return `${written} is the function itself, not its answer. ${written.length <= MAX_ADVICE ? `To call it, write ${written}().` : 'To call it, put ( ) after it.'}`
    }
    return ''
}

// `role === "admin" || "owner"`: the right side is a value on its own, where a second
// comparison is meant. What to write in its place, or '' when the code is not such a slip.
export const adviseSecondTest = (logic: ESTree.LogicalExpression, src: Src): string => {
    const { left, right } = logic
    if (logic.operator !== '||' || right.type !== 'Literal' || !right.value || !(typeof right.value === 'string' || typeof right.value === 'number')) return ''
    // `a === 1 || 2 || 3`: the comparison is the leftmost part
    const first = left.type === 'LogicalExpression' && left.operator === '||' ? left.left : left
    if (first.type !== 'BinaryExpression' || !EQUALITIES.includes(first.operator) || first.right.type !== 'Literal' || typeof first.right.value !== typeof right.value) return ''
    if (first.left.type === 'PrivateIdentifier') return ''
    const both = `${src(left)} || ${src(first.left)} ${first.operator} ${src(right)}`
    return both.length <= MAX_ADVICE + 12 ? `write ${both}` : `write ${src(first.left)} ${first.operator} ${src(right)} after the ||`
}

// `"Age: " + age + 1`: + works from left to right, so the last number is joined on, not added.
// `sides` are the two sides of the last +, `inner` is the right side of the first one, `left`
// the left side as the sentence says it. '' when the code is not such a sum.
export const explainJoinOrder = (sum: ESTree.BinaryExpression, [a, b]: [Side, Side], inner: Side, left: string, src: Src): string => {
    const first = sum.left
    if (sum.operator !== '+' || first.type !== 'BinaryExpression' || first.operator !== '+') return ''
    if (a?.type !== 'string' || b?.type !== 'number' || inner?.type !== 'number' || !/\d["'`]$/.test(left)) return ''
    const both = `(${src(first.right)} + ${src(sum.right)})`
    return `the left side is a text by now, so + joins. To add the numbers first, ${both.length <= MAX_ADVICE ? `write ${both}` : 'put them in ( )'}.`
}

// The methods that answer with a place, where -1 says "not found".
const GIVES_PLACE = ['indexOf', 'lastIndexOf', 'findIndex', 'search']

// A value in the test of an if or a loop that counts as true or as false against what its
// looks say: the text "false", an empty array, the place 0 that indexOf found. The words
// take the place of "That counts as …". '' when the value is no such trap.
export const warnOfCounting = (test: ESTree.Node, value: JSValue, heap: Heap, src: Src): string => {
    const written = src(test)
    if (value.type === 'primitive' && typeof value.value === 'string' && ['false', '0', 'no', 'null', 'undefined'].includes(value.value.trim().toLowerCase())) {
        return ` Careful: ${JSON.stringify(value.value)} is a text, and every text but "" counts as true.`
    }
    const held = value.type === 'reference' ? heap[value.ref] : undefined
    if (held?.type === 'array' && held.elements.length === 0 && (test.type === 'Identifier' || test.type === 'MemberExpression')) {
        return ` Careful: an array counts as true, an empty one too. To check for items, ${written.length <= MAX_ADVICE ? `write ${written}.length > 0` : 'check its length'}.`
    }
    // `if (age => 18)`: an arrow function where >= is meant
    if (test.type === 'ArrowFunctionExpression' && test.body.type !== 'BlockStatement' && test.params.length === 1 && test.params[0].type === 'Identifier') {
        const meant = `${test.params[0].name} >= ${src(test.body)}`
        return ` Careful: => makes a function, and a function counts as true. Greater or equal is written >=${meant.length <= MAX_ADVICE ? `: ${meant}` : ''}.`
    }
    const method = test.type === 'CallExpression' && test.callee.type === 'MemberExpression' && test.callee.property.type === 'Identifier' ? test.callee.property.name : undefined
    if (method && GIVES_PLACE.includes(method) && value.type === 'primitive' && (value.value === 0 || value.value === -1)) {
        const advice = written.length <= MAX_ADVICE ? `Write ${written} !== -1.` : 'Compare the answer with -1.'
        return value.value === 0
            ? ` Careful: the place 0 counts as false. ${advice}`
            : ` Careful: -1, "not found", counts as true. ${advice}`
    }
    return ''
}

// `s.name` where s is a text in JSON that has a name: the text must be turned into an object first.
export const warnOfJsonText = (shown: string, key: string, code: string): string => {
    try {
        const text: unknown = JSON.parse(shown)
        const data: unknown = typeof text === 'string' && /^\s*[{[]/.test(text) ? JSON.parse(text) : undefined
        const has = typeof data === 'object' && data !== null && Object.prototype.hasOwnProperty.call(data, key)
        return has ? ` ${code} is a text in JSON, not an object yet. JSON.parse(${code}) turns it into one.` : ''
    } catch {
        return ''
    }
}

// A read that finds nothing because the value is kept another way: a #private field of a class,
// a key or the size of a map or a set. The words that end "x is undefined: ". '' when it is
// none of these.
export const warnOfOtherKey = (object: Heap[number] | undefined, key: string, code: string): string => {
    if (object?.type !== 'object') return ''
    const name = key.replace(/^#/, '')
    if (Object.keys(object.properties).some(own => isPrivateKey(own) && keyLabel(own) === `#${name}`)) {
        return `#${name} is private. Only the code inside the class can read it, as this.#${name}.`
    }
    if (!object.kind || code.length > MAX_ADVICE / 2) return ''
    const kind = object.kind.replace('weak', '')
    if (key === 'length') return object.kind.startsWith('weak') ? '' : `a ${kind} has no length. Its number of items is ${code}.size.`
    if (kind === 'map') return `a map keeps its keys apart from its properties. To read a key, write ${code}.get(${/^\d+$/.test(key) ? key : JSON.stringify(key)}).`
    return /^\d+$/.test(key) ? `a set has no places. [...${code}][${key}] gives item ${key}.` : ''
}

// `new Promise(resolve => { return 5 })`: a promise only gets its value when the function calls
// its first input, or an error when it calls its second. The words for a function that uses
// neither, so that the promise stays pending for good. '' when it can still get a value.
export const warnOfNoResolve = (executor: ESTree.Node | undefined, src: Src): string => {
    if (executor?.type !== 'ArrowFunctionExpression' && executor?.type !== 'FunctionExpression') return ''
    const names = executor.params.slice(0, 2).map(param => param.type === 'Identifier' ? param.name : null)
    if (names.includes(null) || executor.params.some(param => param.type === 'RestElement')) return ''
    if (names.length === 0) return ' Careful: the function takes no input to call, so nothing can ever give this promise a value.'
    const body = src(executor.body)
    if (names.some(name => new RegExp(`(^|[^\\w$.])${name}([^\\w$]|$)`).test(body))) return ''
    return ` Careful: the function never calls ${names[0]}, so this promise stays pending for good.`
}
