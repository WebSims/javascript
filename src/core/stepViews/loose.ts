import { findReachable } from '@/core/reach'
import { ExecStep, JSValue } from '@/core/types'
import { formatSaid } from '@/core/stepViews/values'
import { say } from '@/core/stepViews/level'
import type { Flight } from '@/core/stepViews/types'
import type { FrameState } from '@/core/stepViews/reading'

// An object that nothing links to any more is of no use to the program: JavaScript throws it
// away. The stage does the same. Whether a link is left is asked of the engine's own memory at
// a step. That memory does not show what the engine itself holds for a while, like an error on
// its way to a catch, so an object that a later step still works with counts as linked too.

// The last step that works with each object, by its ref: the step is given it, reads it,
// changes it or hands it on.
export type LastUses = Map<number, number>

const noteValue = (uses: LastUses, value: JSValue | undefined, index: number) => {
    if (value?.type === 'reference') uses.set(value.ref, index)
}

// Notes the objects a step works with. Called once for every step, in order.
export const noteUses = (uses: LastUses, step: ExecStep) => {
    const { index } = step
    for (const change of step.memvalChanges) noteValue(uses, change.value, index)
    const change = step.memoryChange
    if (change.type === 'write_variable') noteValue(uses, change.value, index)
    else if (change.type === 'write_property') {
        uses.set(change.ref, index)
        noteValue(uses, change.value, index)
    } else if (change.type === 'delete_property') uses.set(change.ref, index)
    else if (change.type === 'create_heap_object') {
        uses.set(change.ref, index)
        const made = change.value
        for (const key in made.properties) noteValue(uses, made.properties[key], index)
        if (made.type === 'array') for (const item of made.elements) noteValue(uses, item, index)
    } else if (change.type === 'push_scope') {
        for (const name in change.scope.variables) noteValue(uses, change.scope.variables[name].value, index)
        noteValue(uses, change.scope.thisValue, index)
    } else if (change.type === 'declaration') {
        for (const declaration of change.declarations) noteValue(uses, declaration.initialValue, index)
    }
    if (step.job) {
        noteValue(uses, step.job.fn, index)
        noteValue(uses, step.job.value, index)
        step.job.args?.forEach(value => noteValue(uses, value, index))
        if (step.job.promise !== undefined) uses.set(step.job.promise, index)
    }
    if (step.settled !== undefined) uses.set(step.settled, index)
}

// Notes the objects the stage shows a link to at a step, or moves a value of: a part of the
// running card's code that stands for an object, the item a loop or a built-in is at, a row a
// value flies from or to. Such an object stays through that step. Called once for every step,
// in order, with the call that runs. (A call that waits is asked again when it goes on.)
// A card that closes still shows its variables at that step: `before` is the step before.
export const noteShown = (shown: LastUses, frame: FrameState | undefined, flights: Flight[], step: ExecStep, before: ExecStep | undefined) => {
    const { index } = step
    const change = step.memoryChange
    const closed = change.type === 'pop_scope' ? before?.memorySnapshot.scopes[change.scopeIndex] : undefined
    if (closed) for (const name in closed.variables) noteValue(shown, closed.variables[name].value, index)
    for (const flight of flights) {
        if (flight.from.place === 'object') shown.set(flight.from.ref, index)
        if (flight.to.place === 'object') shown.set(flight.to.ref, index)
    }
    // The last line is over when the program ends: what only it worked with is let go.
    if (!frame || step.type === 'script_executed') return
    for (const sub of frame.subs.values()) if (sub.ref !== undefined) shown.set(sub.ref, index)
    if (frame.fn !== undefined) shown.set(frame.fn, index)
    if (frame.itemCall) shown.set(frame.itemCall.ref, index)
    for (const loop of frame.loops ?? []) {
        if (loop.item) shown.set(loop.item.ref, index)
        if (loop.source !== undefined) shown.set(loop.source, index)
    }
}

// The objects of the program that nothing links to at this step, that no later step works
// with, and that the stage shows no link to from this step on: by their refs.
export const findLoose = (step: ExecStep, uses: LastUses, shown: LastUses): Set<number> => {
    const memory = step.memorySnapshot
    const later: JSValue[] = []
    for (const [ref, last] of uses) if (last > step.index) later.push({ type: 'reference', ref })
    for (const [ref, last] of shown) if (last >= step.index) later.push({ type: 'reference', ref })
    // A promise stays: its card shows how it ended, also when nothing waits for it.
    for (const refText of Object.keys(memory.heap)) if (memory.heap[Number(refText)].promise) later.push({ type: 'reference', ref: Number(refText) })
    const { refs } = findReachable(memory, later)
    const loose = new Set<number>()
    for (const refText of Object.keys(memory.heap)) {
        const ref = Number(refText)
        if (!refs.has(ref)) loose.add(ref)
    }
    return loose
}

// `loose` without the objects that `links` lead to, and without what those lead to. The same
// set when no link leads to a loose object.
export const keepLinked = (step: ExecStep, loose: Set<number>, links: { ref?: number }[]): Set<number> => {
    const held = links.flatMap(link => link.ref !== undefined && loose.has(link.ref) ? [link.ref] : [])
    if (held.length === 0) return loose
    const { refs } = findReachable({ scopes: [], ended: {}, heap: step.memorySnapshot.heap, memval: [] }, held.map(ref => ({ type: 'reference', ref })))
    return new Set([...loose].filter(ref => !refs.has(ref)))
}

// The longest object a sentence writes out when it says that the object is thrown away.
const MAX_LET_GO = 28

// The object a step takes the last link from by itself: the one a variable or a property held
// until this step put another value there, or took the property out. Undefined for any other step.
export const findCut = (step: ExecStep, before: ExecStep | undefined): number | undefined => {
    const change = step.memoryChange
    const memory = before?.memorySnapshot
    if (!memory) return undefined
    let old: JSValue | undefined
    if (change.type === 'write_variable') {
        const scope = change.scopeIndex >= 0 ? memory.scopes[change.scopeIndex] : memory.ended[change.scopeId]
        old = scope?.id === change.scopeId ? scope.variables[change.variableName]?.value : undefined
    } else if (change.type === 'write_property' || change.type === 'delete_property') {
        const object = memory.heap[change.ref]
        old = object?.type === 'array' && /^\d+$/.test(String(change.property)) ? object.elements[Number(change.property)] : object?.properties[String(change.property)]
    }
    return old?.type === 'reference' ? old.ref : undefined
}

// " Nothing links to { name: "Tom" } any more: JavaScript throws it away." where this step
// took the last link from an object by itself. '' for an object that only stops being needed,
// like a value that was passed along: its card leaves without a word.
export const describeLetGo = (step: ExecStep, cut: number | undefined): string => {
    if (cut === undefined) return ''
    const { heap } = step.memorySnapshot
    const text = formatSaid({ type: 'reference', ref: cut }, heap)
    const type = heap[cut]?.type
    const kind = type === 'array' || type === 'function' ? type : 'object'
    const what = text.length <= MAX_LET_GO && type !== 'function' ? text : `this ${kind}`
    return say(` Nothing links to ${what} any more: JavaScript throws it away.`, ` Nothing references ${what} any more, so it can be garbage-collected.`)
}
