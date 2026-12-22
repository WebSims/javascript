import { ExecStep, JSValue } from '@/core/types'

// pop, shift, splice and a shorter `length` take items out of an array, and delete takes a
// property out of an object. In memory they are gone at once. On the stage their rows stay for
// that one step, marked as leaving, so that the eyes see what came out and where the value in
// the code (or the new array of a splice) comes from.

// The items a step takes out of an array: where the first one was, and what they are.
// `into` is the new array a splice puts them in.
export type Taken = { ref: number, index: number, values: JSValue[], into?: number }

// The step as the stage shows its objects: the array still has the items that leave.
export const withTaken = (step: ExecStep, taken: Taken | undefined): ExecStep => {
    const array = taken ? step.memorySnapshot.heap[taken.ref] : undefined
    if (!taken || array?.type !== 'array') return step
    const elements = [...array.elements]
    elements.splice(taken.index, 0, ...taken.values)
    const heap = { ...step.memorySnapshot.heap, [taken.ref]: { ...array, elements } }
    // No row changed: the rows are the ones of the step before. The new array of a splice
    // stays the thing this step made.
    const memoryChange = step.memoryChange.type === 'create_heap_object' && step.memoryChange.ref === taken.into ? step.memoryChange : { type: 'none' as const }
    return { ...step, memorySnapshot: { ...step.memorySnapshot, heap }, memoryChange }
}

// The property a delete takes out of an object.
export type Dropped = { ref: number, key: string }

// The step as the stage shows its objects: the object is still the one of the step before.
export const withDropped = (step: ExecStep, before: ExecStep | undefined, dropped: Dropped | undefined): ExecStep => {
    const old = dropped ? before?.memorySnapshot.heap[dropped.ref] : undefined
    if (!dropped || !old) return step
    const heap = { ...step.memorySnapshot.heap, [dropped.ref]: old }
    return { ...step, memorySnapshot: { ...step.memorySnapshot, heap }, memoryChange: { type: 'none' } }
}
