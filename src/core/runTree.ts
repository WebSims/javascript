import { Layer, StepView } from '@/core/stepViews'

// The whole run as a tree of calls: the main program, and under every call the calls it made.
// The canvas shows all of it, so a call stays in view after it has finished.

export type Call = {
    // the id of the call's layer
    id: number
    parentId: number | null
    // the call as written in the caller's code
    site: [number, number] | null
    title: string
    depth: number
    scopeIndex: number
    codeRange: [number, number]
    // the first and the last step at which the call is running or waiting
    firstStep: number
    lastStep: number
    // the call as it looked at its last step
    last: Layer
    // the most variables it ever holds
    cellCount: number
    // the calls it made, in the order it made them
    children: number[]
}

export type RunTree = {
    rootId: number | null
    calls: Map<number, Call>
}

export const buildRunTree = (views: StepView[]): RunTree => {
    const calls = new Map<number, Call>()
    let rootId: number | null = null

    for (const view of views) {
        view.layers.forEach((layer, position) => {
            const known = calls.get(layer.id)
            if (known) {
                known.lastStep = view.index
                known.last = layer
                known.cellCount = Math.max(known.cellCount, layer.memory.length)
                return
            }
            const parent = position > 0 ? view.layers[position - 1] : null
            calls.set(layer.id, {
                id: layer.id,
                parentId: parent?.id ?? null,
                site: parent?.focus ?? null,
                title: layer.title,
                depth: layer.depth,
                scopeIndex: layer.scopeIndex,
                codeRange: layer.codeRange,
                firstStep: view.index,
                lastStep: view.index,
                last: layer,
                cellCount: layer.memory.length,
                children: [],
            })
            if (parent) calls.get(parent.id)?.children.push(layer.id)
            else if (rootId === null) rootId = layer.id
        })
    }
    return { rootId, calls }
}

// A call that has finished, as the canvas keeps showing it: nothing in it is in focus any more.
const toFinished = (layer: Layer): Layer => ({
    ...layer,
    status: 'done',
    focus: null,
    memory: layer.memory.map(cell => ({ ...cell, changed: false, read: false })),
})

// Every call the program has made up to this step, oldest first: the ones still on the stack as
// they are now, the one that is just closing, and the finished ones as they ended.
export const getCallsAt = (tree: RunTree, view: StepView): Layer[] => {
    const live = new Map(view.layers.map(layer => [layer.id, layer]))
    return [...tree.calls.values()]
        .filter(call => call.firstStep <= view.index)
        .map(call => live.get(call.id) ?? (view.leaving?.id === call.id ? view.leaving : toFinished(call.last)))
}
