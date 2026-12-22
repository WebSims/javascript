import { ExecStep, HEAP_OBJECT_TYPE, HeapObject, JSValue } from '@/core/types'

// map and filter make their new array when they are done. On the stage it is there from their
// first call, and it gets an item each time a call gives its answer: what the sentences say,
// "map puts its answer, 10, in the new array", is what the eyes see.

// The built-ins whose new array shows while it grows.
export const BUILDERS = ['map', 'filter']

// The array a map or a filter that runs has made so far.
export type Building = {
    method: string
    // the step of its first call: the key under which the run knows the array it becomes
    start: number
    // The items so far are the first `length` of `values`. The list is shared by every moment
    // of the same call, and only ever gets longer.
    values: JSValue[]
    length: number
}

export const startBuilding = (method: string, start: number): Building => ({ method, start, values: [], length: 0 })

// One more item. A new object: the moments before keep their own length.
export const addBuilt = (building: Building, value: JSValue): Building => {
    building.values[building.length] = value
    return { ...building, length: building.length + 1 }
}

// The array is not in memory yet, so it has no number of its own. It shows under the number
// it gets when the built-in is done: then its card stays the very same one. A call that never
// gets there (an error ended it) has a number no object has.
export const refOfBuilt = (built: Map<number, number>, building: Building) => built.get(building.start) ?? -1_000_000 - building.start

// The step as the stage shows its objects: with the arrays that are being built in memory.
// `added` is the array that got an item in this very step.
export const withBuilt = (step: ExecStep, buildings: Building[], built: Map<number, number>, added?: Building): ExecStep => {
    if (buildings.length === 0) return step
    const heap = { ...step.memorySnapshot.heap }
    for (const building of buildings) {
        const array: HeapObject = { type: HEAP_OBJECT_TYPE.ARRAY, properties: {}, elements: building.values.slice(0, building.length) }
        heap[refOfBuilt(built, building)] = array
    }
    const shown = { ...step, memorySnapshot: { ...step.memorySnapshot, heap } }
    if (!added || added.length === 0) return shown
    return { ...shown, memoryChange: { type: 'write_property', ref: refOfBuilt(built, added), property: added.length - 1, value: added.values[added.length - 1] } }
}
