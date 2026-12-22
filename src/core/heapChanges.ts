import { Heap, HeapRef } from '@/core/types'

// Which objects differ between the heaps of two steps.
//
// Each step keeps the whole heap as it was then, and two heaps share every object that did not
// change between them. The engine knows which objects it copied for a new heap. It notes them
// here, so a reader of the steps does not have to compare thousands of objects to find the one
// that changed. The notes live as long as the heaps do.

const changes = new WeakMap<Heap, { from: Heap | undefined, refs: HeapRef[] }>()

// The heap `heap` was made from `from`: the objects under `refs` are new or changed in it.
export const noteHeapChanges = (heap: Heap, from: Heap | undefined, refs: Iterable<HeapRef>) => {
    changes.set(heap, { from, refs: [...refs] })
}

// A heap can be made between two steps without a step of its own. More of those than this
// in a row, and the reader compares the heaps itself.
const MAX_HEAPS_BETWEEN = 16

// The objects that were made or changed on the way from the heap `since` to `heap`. An object
// can be listed twice. null when that is not known: the reader then looks at every object.
export const listHeapChanges = (heap: Heap, since: Heap): HeapRef[] | null => {
    const refs: HeapRef[] = []
    let at: Heap | undefined = heap
    for (let count = 0; at !== since; count++) {
        const change: { from: Heap | undefined, refs: HeapRef[] } | undefined = at && changes.get(at)
        if (!change || count > MAX_HEAPS_BETWEEN) return null
        for (const ref of change.refs) refs.push(ref)
        at = change.from
    }
    return refs
}
