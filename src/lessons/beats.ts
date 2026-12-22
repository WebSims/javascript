import { ExecStep, JS_VALUE_TDZ } from '@/core/types'
import { formatValue } from '@/core/stepViews'
import { Anchor, Challenge, Goal, Lesson, Picked, Question } from '@/lessons/types'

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

// What to tell the learner when the simulator stopped their program in the middle, because it
// would not end by itself. undefined for a program that got to its end.
export const getStopLine = (lastStep: ExecStep | undefined): string | undefined => {
    if (!lastStep?.stopped) return undefined
    if (lastStep.stopped.reason === 'memory') return 'Your program was stopped: it changes more data, step by step, than the simulator can keep. Try it with fewer items or fewer rounds.'
    return lastStep.stopped.reason === 'same'
        ? 'Your program never ends: its loop goes around again and again, and nothing changes. Play it to see. What should change in each round?'
        : `Your program was stopped after ${lastStep.index.toLocaleString('en-US')} steps, with no end in sight. Is there a loop that never ends? Play it to see.`
}

// How the learner's own code is doing.
export type TryState =
    | { status: 'checking' }
    | { status: 'broken', message: string }
    | { status: 'reached' }
    // the first goal that is not reached: `value` is what its variable holds at the end, or
    // undefined when there is none
    | { status: 'not-yet', goal: Goal, value: string | undefined }

// What the simulator knows about the code it was given last.
type Tried = {
    // the code the learner wants run
    draft: string
    astError: string | null
    simulatorError: string | null
    isRunning: boolean
    steps: ExecStep[]
    // the code the steps came from
    stepsCode: string
}

// Whether the learner's code reaches every goal, as far as the simulator can tell by now.
export const getTryState = ({ draft, astError, simulatorError, isRunning, steps, stepsCode }: Tried, goals: Goal[]): TryState => {
    if (astError) return { status: 'broken', message: 'The computer can\'t read this code yet. Is a piece missing, or is one too many?' }
    if (isRunning) return { status: 'checking' }
    if (simulatorError) return { status: 'broken', message: simulatorError }
    if (stepsCode !== draft) return { status: 'checking' }
    const lastStep = steps[steps.length - 1]
    // A program that was stopped has no end, whatever its variables hold at that moment.
    const stop = getStopLine(lastStep)
    if (stop) return { status: 'broken', message: stop }
    const missed = goals.find(goal => !isGoalReached(goal, lastStep))
    if (!missed) return { status: 'reached' }
    const error = getUncaughtError(lastStep)
    if (error) return { status: 'broken', message: `Your program stopped with an error. ${error}. Play it to see where.` }
    return { status: 'not-yet', goal: missed, value: readVariable(lastStep, missed.variable) }
}

// The line of the code a step is on, counted from 0.
const getStepLineNumber = (step: ExecStep, code: string) => {
    const range = (step.node as { range?: [number, number] }).range
    return range ? code.slice(0, range[0]).split('\n').length - 1 : -1
}

// An arrow function without braces holds no statement: a call of it goes to its line when
// its card opens.
const opensArrow = (steps: ExecStep[], index: number): boolean =>
    steps[index].type === 'push_scope' && steps[index - 1]?.type === 'function_call' && steps[index].node.type !== 'BlockStatement'

// The next line the run goes to after a step: where the first statement on another line starts.
// -1 when the run ends without one.
export const getNextLine = (steps: ExecStep[], code: string, from: number): number => {
    const now = steps[from] ? getStepLineNumber(steps[from], code) : -1
    for (let index = from + 1; index < steps.length; index++) {
        if (steps[index].type !== 'executing' && !opensArrow(steps, index)) continue
        const line = getStepLineNumber(steps[index], code)
        if (line !== now) return line
    }
    return -1
}

// The same order every time for the same seed, so tiles don't jump when the page draws again.
export const shuffle = <Item>(items: Item[], seed: number): Item[] => {
    const mixed = [...items]
    let state = seed + 1
    for (let index = mixed.length - 1; index > 0; index--) {
        state = (state * 1103515245 + 12345) % 2147483648
        const other = state % (index + 1)
        const kept = mixed[index]
        mixed[index] = mixed[other]
        mixed[other] = kept
    }
    return mixed
}

// A question as it is asked in a run: the right answer, taken from the engine where the
// question does not give it, and what the learner picks from.
export type Asked = {
    truth: Picked
    // the right answer in words, for when the learner missed it
    truthText: string
    // 'boxes': the values to put in the boxes, the right ones among them
    tiles: string[]
    // 'line': the lines of the code, and the one the computer is on now
    lines: string[]
    nowLine: number
}

// undefined when the engine has no answer, which the tests rule out for every lesson.
export const askQuestion = (question: Question, steps: ExecStep[], code: string, from: number): Asked | undefined => {
    const lines = code.replace(/\n$/, '').split('\n')
    const base = { tiles: [], lines, nowLine: steps[from] ? getStepLineNumber(steps[from], code) : -1 }
    if (question.kind === 'choice') return { ...base, truth: question.answer, truthText: question.answer }
    if (question.kind === 'line') {
        const line = getNextLine(steps, code, from)
        return line < 0 ? undefined : { ...base, truth: line, truthText: lines[line].trim() }
    }
    const values = question.boxes.map(name => readVariable(steps[getAnchorStep(question.at ?? 'end', steps, code)], name))
    if (values.some(value => value === undefined)) return undefined
    const truth = values as string[]
    return {
        ...base,
        truth,
        truthText: question.boxes.map((name, index) => `${name} = ${truth[index]}`).join(', '),
        tiles: shuffle([...truth, ...question.extras], from),
    }
}

// Whether the learner has picked all that the question asks for.
export const isPickComplete = (question: Question, picked: Picked | undefined): picked is Picked => {
    if (picked === undefined) return false
    if (question.kind === 'boxes') return Array.isArray(picked) && picked.length === question.boxes.length && picked.every(value => value !== '')
    return true
}

export const isPickRight = (picked: Picked, truth: Picked) =>
    Array.isArray(picked) && Array.isArray(truth)
        ? picked.length === truth.length && picked.every((value, index) => value === truth[index])
        : picked === truth

// A line the learner can tap: one with code on it, not only a brace.
export const isCodeLine = (line: string) => /[A-Za-z0-9]/.test(line)

// "Your turn": the code with the learner's tiles where the piece goes.
export const SLOT = '___'

export const buildCode = (challenge: Challenge, placed: string[]) => challenge.template.replace(SLOT, placed.join(' '))
