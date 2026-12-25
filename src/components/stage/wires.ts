import type { StepView } from '@/core/stepViews'

// Which wires between links and objects a step makes strong.

// Where a wire starts: a variable of a call, or a row of an object.
export type WireSource =
    | { layerId: number, name: string, scope: number }
    | { ref: number, key: string }

// How strong a wire is drawn that the step does not use. One or two wires are clear as they
// are. The more there are, the more each one steps back, so the one in use stands out.
export const getWireOpacity = (count: number) => Math.min(0.75, Math.max(0.22, 1.5 / count))

// True when the step uses the link a wire starts on: it reads or changes that variable, or it
// changes that row of an object, or a value flies to or from that row.
export const isLinkUsed = (view: StepView, source: WireSource) => {
    if ('layerId' in source) {
        const layer = view.layers.find(item => item.id === source.layerId) ?? view.paused.get(source.layerId)
        const cell = layer?.memory.find(item => item.name === source.name && item.scope === source.scope)
        return !!cell && (cell.read || cell.changed)
    }
    const entry = view.objects.find(item => item.ref === source.ref)?.entries.find(item => (item.id ?? item.key) === source.key)
    if (entry?.changed) return true
    return view.flights.some(flight => [flight.from, flight.to].some(anchor => anchor.place === 'object' && anchor.ref === source.ref && anchor.key === source.key))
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
