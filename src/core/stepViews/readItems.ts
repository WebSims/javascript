import { Heap, JSValue } from '@/core/types'
import type { HeapItem } from '@/core/stepViews/types'
import type { Reading, StepNote } from '@/core/stepViews/reading'
import { formatSaid, isSameValue, isTaken } from '@/core/stepViews/values'
import { isAdvanced, say } from '@/core/stepViews/level'

// A built-in like map, filter or reduce calls a function once for each item of an array. The
// sentences say which item a call is for, what the built-in does with the answer, and what
// it made when it is done.

// Where an item is: its array, and its place in it.
export type ItemSpot = { ref: number, index: number }

// The call of a function for one item of an array.
export type ItemCall = ItemSpot & {
    // the built-in that makes the call, like 'map'
    method: string
    // which of the values the function gets is the item: the first, or the second for reduce
    at: number
    // the item as a sentence says it. Undefined when that is long.
    item?: string
}

// The items a loop or a built-in is at: the item of each for...of loop that runs, of each
// call made for an item, and of the call that closes in this step.
export const findCurrentItems = (reading: Reading, note: StepNote): ItemSpot[] => {
    const spots: ItemSpot[] = reading.frames.flatMap(frame => [...(frame.itemCall ? [frame.itemCall] : []), ...(frame.compare?.spots ?? []), ...(frame.loops ?? []).flatMap(loop => loop.item ? [loop.item] : [])])
    if (reading.pendingCall?.itemCall) spots.push(reading.pendingCall.itemCall)
    if (reading.pendingCall?.compare?.spots) spots.push(...reading.pendingCall.compare.spots)
    if (note.itemSpot) spots.push(note.itemSpot)
    if (note.compared) spots.push(...note.compared)
    return spots
}

// Marks the rows of those items.
export const markCurrentItems = (objects: HeapItem[], spots: ItemSpot[]): HeapItem[] => {
    if (spots.length === 0) return objects
    return objects.map(object => {
        const places = spots.filter(spot => spot.ref === object.ref).map(spot => String(spot.index))
        if (object.type !== 'array' || places.length === 0) return object
        return { ...object, entries: object.entries.map(entry => places.includes(entry.key) ? { ...entry, isCurrent: true } : entry) }
    })
}

// These hand the function an item, its place and the array.
const ITEM_METHODS = ['map', 'filter', 'find', 'findIndex', 'some', 'every', 'forEach']

// A longer item is not spelled out in a sentence.
const MAX_ITEM = 30

// `values` is everything the built-in hands to the function. null when the call is not for an
// item of an array.
export const readItemCall = (calledBy: string | undefined, values: JSValue[], heap: Heap): ItemCall | null => {
    const isReduce = calledBy === 'reduce'
    if (!calledBy || (!isReduce && !ITEM_METHODS.includes(calledBy))) return null
    // reduce hands over its result so far first
    if (values.length !== (isReduce ? 4 : 3)) return null
    const [item, index, list] = isReduce ? values.slice(1) : values
    if (list.type !== 'reference' || heap[list.ref]?.type !== 'array' || index.type !== 'primitive' || typeof index.value !== 'number') return null
    const text = formatSaid(item, heap)
    return { method: calledBy, ref: list.ref, index: index.value, at: isReduce ? 1 : 0, item: text.length <= MAX_ITEM ? text : undefined }
}

// The step that makes the call. `shown` is what the title of the call shows between ( ),
// `hasStart` says that the code gives reduce a value to start with, `waits` is the sentence
// about the card that waits. '' when there is nothing to say about the item.
export const describeItemCall = ({ method, index, item }: Pick<ItemCall, 'method' | 'index' | 'item'>, title: string, shown: string[], hasStart: boolean, waits: string): string => {
    if (method === 'reduce') {
        if (shown.length < 2) return ''
        const isFirst = index === (hasStart ? 0 : 1)
        const what = say(!isFirst ? `${shown[0]} is the result so far, ${shown[1]} the next item`
            : hasStart ? `${shown[0]} is the start value, ${shown[1]} the first item`
                : `${shown[0]} is the first item, ${shown[1]} the next one`,
        !isFirst ? `${shown[0]} is the accumulator, ${shown[1]} the element at index ${index}`
            : hasStart ? `${shown[0]} is the initial value, ${shown[1]} the element at index 0`
                : `${shown[0]}, the element at index 0, is the initial accumulator, ${shown[1]} the next element`)
        return `${say('reduce calls', 'reduce calls its callback')} ${title}: ${what}.${isFirst ? ` ${waits}` : ''}`
    }
    return say(
        `${method} takes the ${index === 0 ? 'first' : 'next'} item${item === undefined ? '' : `, ${item},`} and calls ${title}.${index === 0 ? ` ${waits}` : ''}`,
        `${method} calls its callback ${title} with ${item === undefined ? 'the element' : `${item}, the element`} at index ${index}.${index === 0 ? ` ${waits}` : ''}`,
    )
}

// The card of such a call closes: what the built-in does with the answer. `answer` is the
// answer as a sentence says it. `isReturned`: a `return` of the function gave it.
export const describeItemEnd = ({ method, item }: Pick<ItemCall, 'method' | 'item'>, title: string, value: JSValue | undefined, answer: string, isReturned = false): string => {
    const isYes = value !== undefined && isTaken(value)
    const isPlain = value?.type === 'primitive' && typeof value.value === 'boolean'
    // `return n` in the function given to forEach: the value goes nowhere.
    const isDropped = isReturned && value && !(value.type === 'primitive' && value.value === undefined) && answer.length <= MAX_ITEM
    if (!isAdvanced()) {
        const done = `The ${title} card is finished.`
        const says = isPlain ? `Its answer is ${answer}` : `Its answer, ${answer}, counts as ${isYes}`
        const which = item ?? 'this item'
        switch (method) {
            case 'map':
                return `${done} map puts its answer, ${answer}, in the new array.`
            case 'filter':
                return `${done} ${says}, so filter ${isYes ? `keeps ${which}` : `leaves ${which} out`}.`
            case 'find':
            case 'findIndex':
            case 'some':
                return `${done} ${says}, so ${method} ${isYes ? 'stops here' : 'goes on'}.`
            case 'every':
                return `${done} ${says}, so every ${isYes ? 'goes on' : 'stops here'}.`
            case 'reduce':
                return `${done} reduce keeps its answer, ${answer}, as the result so far.`
            default:
                return isDropped ? `${done} ${method} does nothing with its answer, ${answer}.` : `${done} ${method} needs no answer.`
        }
    }
    // A value that is not true or false is read as truthy or falsy.
    const returns = `${title} returns ${answer}${isPlain ? '' : `, which is ${isYes ? 'truthy' : 'falsy'}`}`
    const which = item ?? 'the element'
    switch (method) {
        case 'map':
            return `${title} returns ${answer}. map stores it in the new array.`
        case 'filter':
            return `${returns}, so filter ${isYes ? `keeps ${which}` : `skips ${which}`}.`
        case 'find':
        case 'findIndex':
        case 'some':
            return `${returns}, so ${method} ${isYes ? 'stops iterating' : 'moves on to the next element'}.`
        case 'every':
            return `${returns}, so every ${isYes ? 'moves on to the next element' : 'stops iterating'}.`
        case 'reduce':
            return `${title} returns ${answer}. reduce keeps it as the accumulator.`
        default:
            return isDropped ? `${title} returns ${answer}, but ${method} ignores return values.` : `${title} returns. ${method} ignores return values.`
    }
}

// sort and toSorted hand the function two items and read only the sign of its answer.
const SORTS = ['sort', 'toSorted']

// Two values are named in a sentence when each is this short.
const MAX_COMPARED = 12

// The call of a function that compares two items for a sort.
export type CompareCall = {
    method: string
    // the two items as a sentence says them. Undefined for objects and for long values.
    pair?: [string, string]
    // what a sentence calls the two: the values when they are short, else the names the
    // function gives them, like a and b
    names: [string, string]
    // where the two items are in the array, when that is certain
    spots?: ItemSpot[]
}

// Where two values are in an array: each at its one place, or the same value at its two
// places. Undefined when a value is there more often: then nobody can say which one is meant.
const findCompared = (values: JSValue[], ref: number | undefined, heap: Heap): ItemSpot[] | undefined => {
    const array = ref === undefined ? undefined : heap[ref]
    if (ref === undefined || array?.type !== 'array') return undefined
    const [first, second] = values.map(value => array.elements.flatMap((item, index) => isSameValue(item as JSValue | undefined, value) ? [index] : []))
    const places = first.length === 1 && second.length === 1 ? [first[0], second[0]]
        : first.length === 2 && second.length === 2 ? first : []
    return places.length === 2 && places[0] !== places[1] ? places.map(index => ({ ref, index })) : undefined
}

// `values` is everything the built-in hands to the function, `params` the names the function
// gives them, `ref` the array that is sorted. null when it is not a sort.
export const readCompareCall = (calledBy: string | undefined, values: JSValue[], params: string[], ref: number | undefined, heap: Heap): CompareCall | null => {
    if (!calledBy || !SORTS.includes(calledBy) || values.length !== 2) return null
    const texts = values.map(value => formatSaid(value, heap))
    const isShort = values.every(value => value.type === 'primitive') && texts.every(text => text.length <= MAX_COMPARED)
    const pair: [string, string] | undefined = isShort ? [texts[0], texts[1]] : undefined
    const isNamed = params.length >= 2 && params.slice(0, 2).every(name => /^[\w$]+$/.test(name))
    return { method: calledBy, pair, names: pair ?? (isNamed ? [params[0], params[1]] : ['the first item', 'the second item']), spots: findCompared(values, ref, heap) }
}

// The step that makes such a call. `isFirst`: the first call of this sort, `waits` is the
// sentence about the card that waits.
export const describeCompareCall = ({ method, pair }: CompareCall, title: string, waits: string, isFirst: boolean): string => say(
    `${method} asks which ${pair ? `comes first, ${pair[0]} or ${pair[1]}` : 'of two items comes first'}: it calls ${title}.${isFirst ? ` ${waits}` : ''}`,
    `${method} calls the comparator ${title} to order ${pair ? `${pair[0]} and ${pair[1]}` : 'two elements'}.${isFirst ? ` ${waits}` : ''}`,
)

// The card of such a call closes: what the sign of the answer means for the two items. null
// when the answer is not one a sort can read, which has its own words.
export const describeCompareEnd = ({ method, names: [first, second] }: CompareCall, title: string, value: JSValue | undefined, answer: string): string | null => {
    const done = say(`The ${title} card is finished.`, `${title} returns ${answer}.`)
    if (value?.type !== 'primitive') return null
    // `(a, b) => a > b` gives true or false: never less than 0, so the order comes out wrong.
    if (typeof value.value === 'boolean') {
        return say(
            `${done} Careful: its answer is ${answer}, but ${method} needs a number: less than 0 when ${first} comes first, more than 0 when ${second} comes first.`,
            `${done} Careful: a comparator must return a number: negative when ${first} goes first, positive when ${second} goes first. A boolean is coerced to 1 or 0.`,
        )
    }
    if (typeof value.value !== 'number' || Number.isNaN(value.value)) return null
    // short: a phone shows two lines, and the order is the point
    if (value.value === 0) return say(`${done} 0 means no difference: ${first} and ${second} keep their order.`, `${done} 0 means equal: ${first} and ${second} keep their order.`)
    return value.value > 0
        ? say(`${done} ${answer} is more than 0, so ${second} comes before ${first}.`, `${done} A positive number puts ${second} before ${first}.`)
        : say(`${done} ${answer} is less than 0, so ${first} comes before ${second}.`, `${done} A negative number puts ${first} before ${second}.`)
}

// The built-in is done: what it made of the answers. `name` is its full name, like
// 'Array.prototype.map'. null when it is not one of these.
export const describeItemsAnswer = (name: string, value: JSValue | undefined, valueText: string, heap: Heap): string | null => {
    if (!name.startsWith('Array.prototype.')) return null
    const method = name.slice('Array.prototype.'.length)
    const made = value?.type === 'reference' ? heap[value.ref] : undefined
    const isMissing = value?.type === 'primitive' && (value.value === undefined || value.value === -1)
    const isYes = value?.type === 'primitive' && value.value === true
    const isEmpty = made?.type === 'array' && made.elements.length === 0
    switch (method) {
        case 'map':
            return say(`map is done. It made a new array from the answers: ${valueText}.`, `map returns a new array of the callback's return values: ${valueText}.`)
        case 'filter':
            return isEmpty
                ? say('filter is done. It kept no item, so the new array is empty.', 'filter returns a new, empty array: no element passed the test.')
                : say(`filter is done. It made a new array of the items it kept: ${valueText}.`, `filter returns a new array of the elements that passed the test: ${valueText}.`)
        case 'find':
            return isMissing
                ? say('find is done. No item got true, so its answer is undefined.', 'find returns undefined: no element passed the test.')
                : say(`find is done. Its answer is ${valueText}, the first item that got true.`, `find returns ${valueText}, the first element that passed the test.`)
        case 'findIndex':
            return isMissing
                ? say('findIndex is done. No item got true, so its answer is -1.', 'findIndex returns -1: no element passed the test.')
                : say(`findIndex is done. Its answer is ${valueText}, the place of the first item that got true.`, `findIndex returns ${valueText}, the index of the first element that passed the test.`)
        case 'some':
            return say(`some is done. Its answer is ${valueText}: ${isYes ? 'an item' : 'no item'} got true.`, `some returns ${valueText}: ${isYes ? 'at least one element' : 'no element'} passed the test.`)
        case 'every':
            return say(`every is done. Its answer is ${valueText}: ${isYes ? 'every item got true' : 'an item got false'}.`, `every returns ${valueText}: ${isYes ? 'every element passed the test' : 'an element failed the test'}.`)
        case 'reduce':
            return say(`reduce is done. Its answer is ${valueText}, the last result.`, `reduce returns the final value of the accumulator, ${valueText}.`)
        default:
            return null
    }
}
