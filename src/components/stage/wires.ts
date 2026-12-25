import type { StepView } from '@/core/stepViews'

// How the names and the objects of a step hang together.

// Where a link lies: in a variable of a call, or in a row of an object.
export type LinkSource =
    | { layerId: number, name: string, scope: number }
    | { ref: number, key: string }

// The way to an object, as the code would go it: the variable that holds the first link, and
// then row by row, each in the object the link before leads to. The last link leads to the
// object itself. It is the shortest way there is, from a variable of the call that runs where
// two are as short, and there from one the step reads or changes. null when no variable leads there.
export const findPath = (view: StepView, target: number): LinkSource[] | null => {
    const found = new Map<number, { source: LinkSource, before: number | null }>()
    const queue: number[] = []
    const reach = (ref: number | undefined, source: LinkSource, before: number | null) => {
        if (ref === undefined || found.has(ref)) return
        found.set(ref, { source, before })
        queue.push(ref)
    }
    const memories = [
        ...[...view.layers].reverse().map(layer => ({ id: layer.id, cells: layer.memory })),
        ...[...view.paused].map(([id, layer]) => ({ id, cells: layer.memory })),
        ...[...view.kept].map(([id, kept]) => ({ id, cells: kept.cells })),
    ]
    for (const { id, cells } of memories) {
        const inUse = cells.filter(cell => cell.read || cell.changed)
        for (const cell of [...inUse, ...cells]) reach(cell.ref, { layerId: id, name: cell.name, scope: cell.scope }, null)
    }
    const rowsOf = new Map(view.objects.map(object => [object.ref, object.entries]))
    for (let place = 0; place < queue.length && !found.has(target); place++) {
        for (const entry of rowsOf.get(queue[place]) ?? []) reach(entry.ref, { ref: queue[place], key: entry.id ?? entry.key }, queue[place])
    }
    const path: LinkSource[] = []
    for (let step = found.get(target); step; step = step.before === null ? undefined : found.get(step.before)) path.unshift(step.source)
    return path.length > 0 ? path : null
}

// The objects a step uses, by their refs: the running call reads or changes a variable that
// links to one, or a value flies to or from one of its rows.
export const getUsedObjects = (view: StepView): Set<number> => {
    const used = new Set<number>()
    for (const cell of view.layers[view.layers.length - 1]?.memory ?? []) {
        if (cell.ref !== undefined && (cell.read || cell.changed)) used.add(cell.ref)
    }
    for (const flight of view.flights) {
        for (const anchor of [flight.from, flight.to]) if (anchor.place === 'object') used.add(anchor.ref)
    }
    return used
}

// The functions a step reads from memory, by their refs: their scrolls light up.
export const getReadFunctions = (view: StepView): Set<number> => new Set(
    view.layers.flatMap(layer => layer.memory).flatMap(cell => cell.read && cell.mark !== undefined && cell.ref !== undefined ? [cell.ref] : []),
)
