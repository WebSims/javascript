import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import * as ESTree from 'estree'
import { CannotRunError, Host, Limit, LimitError, NO_STEP_VIEWS, StepViews, createStepViews, runProgram } from '@/core'
import { ExecStep } from '@/core/types'
import { useLevel } from '@/hooks/useLevel'

// The steps of a program and the code they came from.
type Run = {
    steps: ExecStep[]
    code: string
}

const NO_RUN: Run = { steps: [], code: '' }

// Calls back once the page has been painted, so that what is on it now is seen during slow work.
// A page in the background is not painted: there the callback comes after a short wait.
const afterPaint = (callback: () => void) => {
    let timer = setTimeout(() => {
        cancelAnimationFrame(frame)
        callback()
    }, 300)
    const frame = requestAnimationFrame(() => {
        clearTimeout(timer)
        timer = setTimeout(callback, 0)
    })
    return () => {
        cancelAnimationFrame(frame)
        clearTimeout(timer)
    }
}

// A view that can't be built is logged and left out, so one bad step does not take the page down.
const guard = <Args extends unknown[], Result>(build: (...args: Args) => Result) => (...args: Args) => {
    try {
        return build(...args)
    } catch (error) {
        console.error('Step view error:', error)
        return undefined
    }
}

// prompt() and confirm() in the program ask the person with the browser's own boxes, while the
// program runs. The steps then show each answer where the program got it.
const HOST: Host = {
    prompt: (message, suggested) => window.prompt(message, suggested),
    confirm: message => window.confirm(message),
}

type RunOptions = {
    mode: 'CODE' | 'RUN'
    program: ESTree.Program | null
    code: string
    // called when the steps of a new run are there
    onRun: () => void
}

// Runs the program and keeps its steps. The steps are made when the program changes, and only
// in RUN mode. A long program keeps the page busy while it runs (a million steps take about a
// second), so the page first shows that it is running, and the run starts once that is painted.
export const useRun = ({ mode, program, code, onRun }: RunOptions) => {
    const [run, setRun] = useState<Run>(NO_RUN)
    const [simulatorError, setSimulatorError] = useState<string | null>(null)
    const [runLimit, setRunLimit] = useState<Limit | null>(null)
    // the line the run was on when a limit stopped it
    const [runLimitLine, setRunLimitLine] = useState<number | null>(null)
    // the program that is about to run, with its code
    const [pending, setPending] = useState<{ program: ESTree.Program, code: string } | null>(null)
    // the program the steps were made from
    const ranRef = useRef<ESTree.Program | null>(null)

    useEffect(() => {
        const isDue = mode === 'RUN' && program && program !== ranRef.current
        setPending(isDue ? { program, code } : null)
    }, [mode, program, code])

    const handleRun = useEffectEvent(onRun)

    useEffect(() => {
        if (!pending) return
        return afterPaint(() => {
            try {
                setRun({ steps: runProgram(pending.program, undefined, HOST), code: pending.code })
                setSimulatorError(null)
                setRunLimit(null)
                setRunLimitLine(null)
                ranRef.current = pending.program
                handleRun()
            } catch (error) {
                console.error('Simulator error:', error)
                setSimulatorError(error instanceof Error ? error.message : 'Unknown error')
                setRunLimit(error instanceof LimitError ? error.limit : null)
                setRunLimitLine(error instanceof LimitError || error instanceof CannotRunError ? error.line : null)
                setRun(NO_RUN)
            }
            // Another program may be waiting by now.
            setPending(now => now === pending ? null : now)
        })
    }, [pending])

    // Beginner view of each step: layers, memory and one sentence (from the code the steps came from).
    // The view of a step is built when it is shown, so a step that can't be drawn shows nothing.
    const allViews = useMemo((): StepViews => {
        if (run.steps.length === 0) return NO_STEP_VIEWS
        return guard(createStepViews)(run.steps, run.code) ?? NO_STEP_VIEWS
    }, [run])
    // The sentences take the words of the level the learner chose. A change of level reads the
    // same run again with other words: the steps and what the stage shows stay.
    const { level } = useLevel()
    const stepViews = useMemo((): StepViews => {
        if (allViews === NO_STEP_VIEWS) return NO_STEP_VIEWS
        const views = guard(allViews.inLevel)(level)
        return views ? { ...views, at: guard(views.at), lastOf: guard(views.lastOf) } : NO_STEP_VIEWS
    }, [allViews, level])

    return {
        steps: run.steps,
        stepsCode: run.code,
        stepViews,
        simulatorError,
        runLimit,
        runLimitLine,
        // true from the moment a program is about to run until its steps are there
        isRunning: pending !== null,
    }
}
