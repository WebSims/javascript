import { ExecStep, JS_VALUE_TDZ } from '@/types/simulator'
import { formatValue } from '@/core/stepViews'
import { Anchor, Goal, Lesson } from '@/lessons/types'

// Ties the parts of a lesson to the steps of its run, and reads what a run left in memory.

// The first line of the code a step is on, as it is written.
const getStepLine = (step: ExecStep, code: string) => {
    const range = (step.node as { range?: [number, number] }).range
    return range ? code.slice(range[0], range[1]).split('\n')[0].trim() : ''
}

// The step an anchor points at, or -1 when the run has no such step.
export const getAnchorStep = (anchor: Anchor, steps: ExecStep[], code: string): number => {
    if (anchor === 'start') return steps.length > 0 ? 0 : -1
    if (anchor === 'end') return steps.length - 1
    const { on, step = 'executing', visit = 1 } = anchor
    let visits = 0
    for (const item of steps) {
        if (item.type !== step || getStepLine(item, code) !== on) continue
        visits++
        if (visits === visit) return item.index
    }
    return -1
}

// The step every part of a lesson starts at, or null when the steps are not this lesson's run:
// every part has to be there, each one after the part before it.
export const getBeatSteps = (lesson: Lesson, steps: ExecStep[], code: string): number[] | null => {
    if (code !== lesson.code || steps.length === 0) return null
    const beatSteps = lesson.beats.map(beat => getAnchorStep(beat.at, steps, code))
    const isInOrder = beatSteps.every((step, index) => step >= 0 && (index === 0 || step > beatSteps[index - 1]))
    return isInOrder ? beatSteps : null
}

// The part of the lesson a step belongs to: the last one that started at or before it.
export const getBeatAt = (beatSteps: number[], stepIndex: number) => {
    let beat = 0
    beatSteps.forEach((step, index) => {
        if (step <= stepIndex) beat = index
    })
    return beat
}

// What a variable holds after a step, written as in code. The newest scope that has the name
// is asked first, like the computer does. undefined: no scope has it, or it is still empty.
export const readVariable = (step: ExecStep | undefined, name: string): string | undefined => {
    if (!step) return undefined
    const { scopes, heap } = step.memorySnapshot
    for (let index = scopes.length - 1; index >= 0; index--) {
        const variable = scopes[index].variables[name]
        if (!variable) continue
        const { value } = variable
        const isEmpty = value.type === 'primitive' && value.value === JS_VALUE_TDZ.value
        return isEmpty ? undefined : formatValue(value, heap)
    }
    return undefined
}

// Whether a run reached a goal, given its last step.
export const isGoalReached = (goal: Goal, lastStep: ExecStep | undefined) => readVariable(lastStep, goal.variable) === goal.equals

// What stopped a run before its end: the error nothing caught, in the engine's words, like
// 'ReferenceError: totl is not defined'. undefined when the run got to its end.
export const getUncaughtError = (lastStep: ExecStep | undefined): string | undefined => {
    if (!lastStep || lastStep.bubbleUp !== 'throw') return undefined
    const value = lastStep.consoleAdded?.[lastStep.consoleAdded.length - 1]?.values[0]
    return value?.type === 'primitive' ? String(value.value).replace(/^Uncaught /, '') : 'an error'
}
