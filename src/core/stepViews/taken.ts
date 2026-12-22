import { ExecStep, JSValue } from '@/core/types'

// pop and shift take an item out of an array. In memory it is gone at once. On the stage its
// row stays for that one step, marked as leaving, so that the eyes see which item came out
// and where the value in the code comes from.

// The item a step takes out of an array: where it was, and what it is.
export type Taken = { ref: number, index: number, value: JSValue }

// The step as the stage shows its objects: the array still has the item that leaves.
export const withTaken = (step: ExecStep, taken: Taken | undefined): ExecStep => {
    const array = taken ? step.memorySnapshot.heap[taken.ref] : undefined
    if (!taken || array?.type !== 'array') return step
    const elements = [...array.elements]
    elements.splice(taken.index, 0, taken.value)
    const heap = { ...step.memorySnapshot.heap, [taken.ref]: { ...array, elements } }
    // no row changed: the rows are the ones of the step before
    return { ...step, memorySnapshot: { ...step.memorySnapshot, heap }, memoryChange: { type: 'none' } }
}
