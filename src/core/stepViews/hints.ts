import * as ESTree from 'estree'
import { Heap, JSValue } from '@/core/types'
import type { Sub } from '@/core/stepViews/types'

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

// The words that follow the answer in the sentence: ": why." or ", but …". '' when the answer
// needs no word.
export const explainNative = ({ name, call, holder, given, givenList, value, heap, isAlone }: NativeAnswer): string => {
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
    const isNaN = value?.type === 'primitive' && Number.isNaN(value.value)
    if (isNaN && givenList && (name === 'Math.max' || name === 'Math.min') && call.arguments.length === 1) {
        const first = call.arguments[0]
        return `: ${name} takes numbers, not an array. Write ${first.type === 'Identifier' ? `${name}(...${first.name})` : 'the numbers without [ ]'}.`
    }
    if (isNaN && isText(given)) {
        if (name === 'Number') return `: ${given} is not a number.`
        if (name === 'parseInt' || name === 'parseFloat') return `: ${given} does not start with a number.`
    }
    return ''
}
