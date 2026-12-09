import { Layer, StepView, StepViews } from '@/core/stepViews'

// The whole run as a tree of calls: the main program, and under every call the calls it made.
// The canvas shows all of it, so a call stays in view after it has finished.
// The tree is made while the steps are read (createStepViews).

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
    // the most variables it ever holds
    cellCount: number
    // the calls it made, in the order it made them
    children: number[]
}

export type RunTree = {
    rootId: number | null
    calls: Map<number, Call>
}

// A call that has finished, as the canvas keeps showing it: nothing in it is in focus any more.
// It looks the same at every later step, so the look of a layer is made once.
const finishedLooks = new WeakMap<Layer, Layer>()

const toFinished = (layer: Layer): Layer => {
    let look = finishedLooks.get(layer)
    if (!look) {
        look = {
            ...layer,
            status: 'done',
            focus: null,
            memory: layer.memory.map(cell => ({ ...cell, changed: false, read: false })),
        }
        finishedLooks.set(layer, look)
    }
    return look
}

// Every call the program has made up to this step, oldest first: the ones still on the stack as
// they are now, the one that is just closing, and the finished ones as they ended.
export const getCallsAt = (views: StepViews, view: StepView): Layer[] => {
    const live = new Map(view.layers.map(layer => [layer.id, layer]))
    const layers: Layer[] = []
    for (const call of views.tree.calls.values()) {
        // Calls are kept in the order they were made.
        if (call.firstStep > view.index) break
        const shown = live.get(call.id) ?? (view.leaving?.id === call.id ? view.leaving : null)
        const last = shown ? null : views.lastOf(call.id)
        const layer = shown ?? (last && toFinished(last))
        if (layer) layers.push(layer)
    }
    return layers
}
