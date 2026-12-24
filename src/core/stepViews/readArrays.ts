import * as ESTree from 'estree'
import { JSValue } from '@/core/types'
import { MAX_QUOTE, RangedNode, rangeKey } from '@/core/stepViews/code'
import { findRow } from '@/core/stepViews/memory'
import { Moment, Tools } from '@/core/stepViews/reading'
import { say } from '@/core/stepViews/level'
import { formatHeld, isFunctionValue, isSameValue } from '@/core/stepViews/values'
import { listAll, namePlaces } from '@/core/stepViews/words'

// A method that changes the array it is called on, like push, pop or sort. "list.push(4) is 3."
// is true, but it is not what the line is for. The sentence says what happens to the array, and
// a value that goes in flies from the code to its row.

// The built-ins that change the array they are called on.
export const CHANGES_ARRAY = ['push', 'pop', 'shift', 'unshift', 'sort', 'reverse', 'splice', 'fill', 'copyWithin'].map(method => `Array.prototype.${method}`)

// More values than this do not fly into the array one by one.
const MAX_FLIGHTS = 4

// Longer than this, the values are counted, not spelled out.
const MAX_ITEMS_TEXT = 40

const countItems = (count: number) => say(count === 1 ? '1 item' : `${count} items`, count === 1 ? '1 element' : `${count} elements`)

// A whole number given to the call, like the 1 of `list.splice(1, 2)`. null when it is not known.
const readNumber = (argument: ESTree.Node | undefined, { src }: Tools, { frame }: Moment): number | null => {
    if (!argument) return null
    const text = frame.subs.get(rangeKey((argument as RangedNode).range))?.text ?? src(argument)
    return /^-?\d+$/.test(text) ? Number(text) : null
}

// Returns false when the step is not such a change. `hint` is what the sentence of a sort has to
// add, see hints.ts.
export const readArrayChange = (tools: Tools, moment: Moment, call: ESTree.CallExpression, _written: string, isAlone: boolean, hint: string): boolean => {
    const { src, show } = tools
    const { step, before, frame, memory, heap, value, valueText, note } = moment
    const name = step.nativeCall ?? ''
    const { callee } = call
    if (!name.startsWith('Array.prototype.') || callee.type !== 'MemberExpression' || callee.object.type === 'Super') return false
    const method = name.slice('Array.prototype.'.length)
    if (callee.computed || callee.property.type !== 'Identifier' || callee.property.name !== method) return false
    const ref = frame.subs.get(rangeKey((callee.object as RangedNode).range))?.ref
    const array = ref !== undefined ? heap[ref] : undefined
    const old = ref !== undefined ? before?.memorySnapshot.heap[ref] : undefined
    if (ref === undefined || array?.type !== 'array' || old?.type !== 'array') return false

    const ownerCode = src(callee.object)
    // An array that has no name, like `[3, 1].sort()`, is not spelled out twice.
    const isNamed = callee.object.type === 'Identifier' || callee.object.type === 'MemberExpression' || callee.object.type === 'ThisExpression'
    const owner = isNamed && ownerCode.length <= MAX_QUOTE / 2 ? ownerCode : 'the array'
    // The sentence names the method, not the call as written: the line shows that.
    const does = method
    const was = old.elements.length
    const now = array.elements.length
    const sayItems = (items: JSValue[]) => {
        const text = listAll(items.map(item => formatHeld(item, heap)))
        return text.length <= MAX_ITEMS_TEXT ? text : items.length === 1 ? say('the new item', 'the new element') : say(`${items.length} new items`, `${items.length} new elements`)
    }
    // The values that went in fly from where the code gives them to their rows.
    const fly = (items: JSValue[], from: number) => {
        const given = call.arguments.slice(call.arguments.length - items.length)
        if (items.length > MAX_FLIGHTS || given.length !== items.length || call.arguments.some(item => item.type === 'SpreadElement')) return
        items.forEach((item, index) => {
            const to = findRow(memory, ref, from + index)
            if (!to || isFunctionValue(item, heap)) return
            note.flights.push({ kind: 'write', ...show(item, memory), from: { layerId: frame.id, place: 'code', range: (given[index] as RangedNode).range }, to })
        })
    }
    // What a sort or a reverse adds: the array has no copy. An array without a name shows how it is now.
    const sameArray = !isNamed ? `: ${valueText}.` : isAlone ? say('. No new array is made.', '. No new array is created.')
        : say('. It gives back the same array, not a copy.', '. It returns a reference to the same array, not a copy.')

    switch (method) {
        case 'push':
        case 'unshift': {
            if (now <= was) return false
            const isPush = method === 'push'
            const added = isPush ? array.elements.slice(was) : array.elements.slice(0, now - was)
            const after = isAlone ? say(`It now has ${countItems(now)}.`, `Its length is now ${now}.`)
                : say(`It gives back the new length, ${valueText}, not the array.`, `It returns the new length, ${valueText}, not the array.`)
            note.sentence = say(
                `${does} adds ${sayItems(added)} to the ${isPush ? 'end' : 'start'} of ${owner}. ${after}`,
                `${does} ${isPush ? 'appends' : 'prepends'} ${sayItems(added)} to ${owner}, mutating it in place. ${after}`,
            )
            fly(added, isPush ? was : 0)
            return true
        }
        case 'pop':
        case 'shift': {
            const side = method === 'pop' ? 'last' : 'first'
            if (was === 0) {
                note.sentence = say(
                    `${isNamed ? owner : 'The array'} is empty, so ${method} takes nothing out. It gives back undefined.`,
                    `${isNamed ? owner : 'The array'} has no elements, so ${method} removes nothing and returns undefined.`,
                )
                return true
            }
            if (now !== was - 1) return false
            const isShort = valueText.length <= MAX_ITEMS_TEXT
            // The row of the item stays on the stage for this step, and the item flies from it
            // into the code that uses it.
            const index = method === 'pop' ? now : 0
            if (value && isSameValue(old.elements[index] as JSValue | undefined, value)) {
                note.taken = { ref, index, values: [value] }
                if (!isAlone && !isFunctionValue(value, heap)) {
                    note.flights.push({ kind: 'read', ...show(value, memory), from: { layerId: -1, place: 'object', ref, key: String(index) }, to: { layerId: frame.id, place: 'code', range: moment.node.range } })
                }
            }
            if (!isAlone) {
                note.sentence = say(
                    `${does} takes the ${side} item out of ${owner} and gives it back${isShort ? `: ${valueText}` : ''}.`,
                    `${does} removes the ${side} element of ${owner} and returns it${isShort ? `: ${valueText}` : ''}.`,
                )
                return true
            }
            const left = say(now === 0 ? `${owner} is empty now.` : `${countItems(now)} ${now === 1 ? 'is' : 'are'} left.`, `Its length is now ${now}.`)
            note.sentence = say(
                `${does} takes the ${side} item${isShort ? `, ${valueText},` : ''} out of ${owner}. ${left}`,
                `${does} removes the ${side} element${isShort ? `, ${valueText},` : ''} from ${owner}. ${left}`,
            )
            return true
        }
        case 'sort':
            note.sentence = say(`${does} puts the items of ${owner} in order${hint || sameArray}`, `${does} reorders ${owner} in place${hint || sameArray}`)
            return true
        case 'reverse':
            note.sentence = say(`${does} turns the order of ${owner} around${sameArray}`, `${does} reverses ${owner} in place${sameArray}`)
            return true
        case 'splice': {
            const taken = value?.type === 'reference' ? heap[value.ref] : undefined
            const removed = taken?.type === 'array' ? taken.elements.length : 0
            const inserted = now - was + removed
            if (removed === 0 && inserted <= 0) return false
            const given = readNumber(call.arguments[0], tools, moment)
            const start = given === null ? null : given < 0 ? Math.max(was + given, 0) : Math.min(given, was)
            const added = start === null ? [] : array.elements.slice(start, start + inserted)
            const items = start === null ? countItems(inserted) : sayItems(added)
            const where = start === null ? '' : ` at ${namePlaces(start, start + removed - 1)}`
            // `splice(-2)` counts from the end: "place 3" would come from nowhere
            const fromEnd = given !== null && given < 0 && start !== null && removed > 0 && start + removed === was
            const item = say('item', 'element')
            const plural = say('items', 'elements')
            const takes = say(start === null ? `takes ${countItems(removed)} out of ${owner}`
                : fromEnd ? `takes the last ${removed === 1 ? item : `${removed} ${plural}`} out of ${owner}`
                    : `takes the ${removed === 1 ? item : plural}${where} out of ${owner}`,
            start === null ? `removes ${countItems(removed)} from ${owner}`
                : fromEnd ? `removes the last ${removed === 1 ? item : `${removed} ${plural}`} from ${owner}`
                    : `removes the ${removed === 1 ? item : plural}${where} from ${owner}`)
            const back = isAlone || removed === 0 ? '' : say(` It gives back what it took out, as a new array: ${valueText}.`, ` It returns the removed ${plural} in a new array: ${valueText}.`)
            const at = start === null ? '' : say(` at place ${start}`, ` at index ${start}`)
            if (inserted === 0) note.sentence = `${does} ${takes}${say('', ', in place')}.${back}`
            else if (removed === 0) note.sentence = say(`${does} puts ${items} into ${owner}${at}.`, `${does} inserts ${items} into ${owner}${at}, in place.`)
            else note.sentence = say(`${does} ${takes} and puts ${items} ${start === null ? 'in' : 'there'}.${back}`, `${does} ${takes} and inserts ${items} in their place.${back}`)
            if (start !== null) fly(added, start)
            // Items that only leave keep their rows for this step, and fly into the new array
            // when the line keeps it.
            const gone = start !== null && inserted === 0 && removed <= MAX_FLIGHTS && taken?.type === 'array' && value?.type === 'reference' ? taken.elements : []
            if (start !== null && value?.type === 'reference' && gone.length > 0 && gone.every((item, index) => isSameValue(old.elements[start + index] as JSValue | undefined, item))) {
                note.taken = { ref, index: start, values: gone, into: value.ref }
                if (!isAlone) {
                    gone.forEach((item, index) => {
                        if (isFunctionValue(item, heap)) return
                        note.flights.push({ kind: 'write', ...show(item, memory), from: { layerId: -1, place: 'object', ref, key: String(start + index) }, to: { layerId: -1, place: 'object', ref: value.ref, key: String(index) } })
                    })
                }
            }
            return true
        }
        default:
            return false
    }
}
