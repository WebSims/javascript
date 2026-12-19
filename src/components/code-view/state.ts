import { ExecStep } from '@/core/types'
import { Layer, Shown, StepView } from '@/core/stepViews'
import { Range, RangedNode, isInside, isSameRange, keyOf } from '@/components/code-view/source'

// What the code looks like at one step: the parts that have a value by now, the part the
// computer works on, and the calls that wait for an answer. Parts read it to draw themselves.
export type CodeState = {
    // values by the range of the part they replace
    values: Record<string, Shown>
    focus: Range | null
    tone: 'running' | 'waiting' | 'returning'
    waiting: Range[]
}

const TONES: Record<Layer['status'], CodeState['tone']> = {
    running: 'running',
    done: 'running',
    waiting: 'waiting',
    paused: 'waiting',
    returning: 'returning',
}

const toValue = ({ text, type, ref }: Shown): Shown => (ref === undefined ? { text, type } : { text, type, ref })

// One layer (the main program or one function call) at one step.
export const toCodeState = (layer: Layer): CodeState => ({
    values: Object.fromEntries(layer.subs.map(sub => [keyOf(sub.range), toValue(sub)])),
    focus: layer.focus,
    tone: TONES[layer.status],
    waiting: [],
})

// The whole program at one step. A function's code shows the call that runs now. A layer
// further down only shows the parts outside the code of the layers above it, like the line
// of the main program that waits for the answer.
export const getProgramState = (view: StepView): CodeState => {
    const values: Record<string, Shown> = {}
    const waiting: Range[] = []
    const taken: Range[] = []
    const isFree = (range: Range) => !taken.some(code => isInside(range, code))
    for (const layer of [...view.layers].reverse()) {
        layer.subs.filter(sub => isFree(sub.range)).forEach(sub => { values[keyOf(sub.range)] = toValue(sub) })
        if (layer.status === 'waiting' && layer.focus && isFree(layer.focus)) waiting.push(layer.focus)
        taken.push(layer.codeRange)
    }
    const top = view.layers[view.layers.length - 1]
    return { values, focus: top?.focus ?? null, tone: 'running', waiting }
}

// Keeps only what lies inside `range`.
const clipState = (state: CodeState, range: Range): CodeState => {
    const focus = state.focus && state.focus[1] > range[0] && state.focus[0] < range[1]
        ? [Math.max(state.focus[0], range[0]), Math.min(state.focus[1], range[1])] as Range
        : null
    return {
        values: Object.fromEntries(Object.entries(state.values).filter(([key]) => {
            const [start, end] = key.split(':').map(Number)
            return isInside([start, end], range)
        })),
        focus,
        tone: state.tone,
        waiting: state.waiting.filter(item => isInside(item, range)),
    }
}

const STARTS = ['executing', 'evaluating']
const ENDS = ['executed', 'evaluated']

const rangeOf = (step: ExecStep) => (step.node as RangedNode).range

// The steps where a part starts to run. A part inside a function starts once per call.
export const findRuns = (steps: ExecStep[], range: Range) =>
    steps.filter(step => STARTS.includes(step.type) && isSameRange(rangeOf(step), range)).map(step => step.index)

export type CutRow = {
    // the first and last step that look like this
    from: number
    to: number
    state: CodeState
    // what happens in the first of these steps
    sentence: string
}

// A cut of the steps: one part from the step it starts to the step it is finished, in the
// call it runs in. Steps that change nothing in this part are folded into one row, so each
// row shows one visible change, like the lines of an equation solved step by step.
export const getStepCut = (steps: ExecStep[], views: StepView[], range: Range, run = 0): CutRow[] => {
    const start = findRuns(steps, range)[run]
    if (start === undefined || !views[start]) return []
    const startLayers = views[start].layers
    const layerId = startLayers[startLayers.length - 1]?.id
    const rows: (CutRow & { look: string })[] = []

    for (let index = start; index < steps.length && index < views.length; index++) {
        const view = views[index]
        const step = steps[index]
        const isLeaving = view.leaving?.id === layerId
        const layer = view.layers.find(item => item.id === layerId) ?? (isLeaving ? view.leaving : null)
        if (!layer) break
        const isTop = view.layers[view.layers.length - 1]?.id === layerId
        // The layer moved on to a line outside this part.
        if (index > start && isTop && step.type === 'executing' && !isInside(rangeOf(step), range)) break

        const state = clipState(toCodeState(layer), range)
        const look = JSON.stringify(state)
        const last = rows[rows.length - 1]
        if (last && last.look === look) last.to = index
        else rows.push({ from: index, to: index, state, sentence: view.sentence, look })

        if (isLeaving) break
        if (index > start && isTop && ENDS.includes(step.type) && isSameRange(rangeOf(step), range)) break
    }
    return rows.map(row => ({ from: row.from, to: row.to, state: row.state, sentence: row.sentence }))
}
