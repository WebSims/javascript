import { KeptMemory, Layer, Shown, StepView, StepViews } from '@/core/stepViews'
import { ExecStep } from '@/core/types'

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
    // For a call that pauses in between, like a generator's: the steps at which it paused. A
    // call that is still paused when the run ends has the last step of the run as its last.
    pauses?: number[]
    // the most variables it ever holds
    cellCount: number
    // The objects it uses while it runs, by their refs: the ones its variables link to, and the
    // ones it reads, makes or changes. The canvas keeps them in view with the call.
    objects?: Set<number>
    // the answer it gave back, once it has given one
    result?: Shown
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

// A finished call whose memory lives on, because a function made in it can still use it: its
// variables are shown as they are now, not as the call left them. The look is made once for
// every state of that memory.
const keptLooks = new WeakMap<KeptMemory, Layer>()

const withKept = (finished: Layer, kept: KeptMemory): Layer => {
    let look = keptLooks.get(kept)
    if (!look) {
        const now = new Map(kept.cells.map(cell => [`${cell.scope}:${cell.name}`, cell]))
        const own = new Set(finished.memory.map(cell => cell.scope))
        const isAlive = kept.cells.some(cell => cell.kept !== undefined)
        look = {
            ...finished,
            memory: [
                // what it keeps of blocks that ended before the call did
                ...kept.cells.filter(cell => cell.kept !== undefined && !own.has(cell.scope)),
                ...finished.memory.map(cell => now.get(`${cell.scope}:${cell.name}`) ?? cell),
            ],
            keptFor: isAlive ? kept.users : undefined,
        }
        keptLooks.set(kept, look)
    }
    return look
}

// The layer of a call while it is on the stack. Most calls are as deep on the stack as they are
// in the tree. A call that paused can be woken up from anywhere, so it is looked for by its id.
export const findLayer = (view: StepView, id: number): Layer | undefined =>
    view.layers.find(layer => layer.id === id)

// A call as the canvas shows it at a step: as it is now while it is on the stack, as it gives
// its answer back while it closes, and as it ended once it has finished. undefined for a call
// that has not been made yet.
export const getCallAt = (views: StepViews, view: StepView, id: number): Layer | undefined => {
    const call = views.tree.calls.get(id)
    if (!call || call.firstStep > view.index) return undefined
    if (view.leaving?.id === id) return view.leaving
    const live = findLayer(view, id)
    if (live) return live
    const paused = view.paused.get(id)
    if (paused) return paused
    const last = views.lastOf(id)
    if (!last) return undefined
    const kept = view.kept.get(id)
    return kept ? withKept(toFinished(last), kept) : toFinished(last)
}

// The call that runs at a step: the top of the stack.
const getRunningCall = (views: StepViews, index: number): Call | undefined => {
    const layers = views.at(index)?.layers
    const top = layers?.[layers.length - 1]
    return top && views.tree.calls.get(top.id)
}

// The step at which a call that runs at `index` leaves the stack again: the next step at which
// it pauses, or else the step at which it gives its answer back.
const getLeaveStep = (call: Call, index: number) =>
    call.pauses?.find(step => step > index) ?? call.lastStep + 1

// The step after `index` for a viewer who skips calls: a call that the next step makes or wakes
// up plays as one step, up to the step at which it gives its answer back or pauses. Without a
// call, it is the next step.
export const getStepOver = (views: StepViews, index: number): number => {
    const last = views.length - 1
    const before = views.at(index)?.layers
    const after = views.at(index + 1)?.layers
    const next = after && views.tree.calls.get(after[after.length - 1]?.id)
    if (!before || !after || !next || after.length <= before.length) return Math.min(index + 1, last)
    return Math.min(getLeaveStep(next, index), last)
}

// The step at which the call that runs at `index` gives its answer back to its caller, or
// pauses. The main program has no caller: it runs to its last step.
export const getStepOut = (views: StepViews, index: number): number => {
    const last = views.length - 1
    const running = getRunningCall(views, index)
    return running ? Math.min(getLeaveStep(running, index), last) : Math.min(index + 1, last)
}

// A statement starts to run at this step: a line like `let total = 0` or `if (age > 17)`.
const startsStatement = (step: ExecStep | undefined) => step?.type === 'executing'

// The next step at which a statement starts to run, like the next line in a debugger.
// `skipsCalls`: a call that the code makes plays as one step, the way a debugger's "step over"
// does: the statement found is one of the call that runs now, or of a caller. Without it, the
// first statement inside a call that is made is the next one ("step in"). With no statement
// left, it is the last step.
export const getNextStatement = (views: StepViews, steps: ExecStep[], index: number, skipsCalls = false): number => {
    const last = Math.min(views.length, steps.length) - 1
    const depth = views.at(index)?.layers.length ?? 0
    let at = index + 1
    while (at <= last) {
        if (!startsStatement(steps[at])) {
            at++
            continue
        }
        const layers = skipsCalls ? views.at(at)?.layers : undefined
        if (!layers || layers.length <= depth) return at
        // inside a call made from here: on to where that call leaves the stack
        const call = views.tree.calls.get(layers[depth].id)
        at = call ? Math.max(at + 1, getLeaveStep(call, at)) : at + 1
    }
    return Math.max(0, last)
}
