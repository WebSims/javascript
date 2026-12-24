import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { StepViews } from '@/core'
import { getNextStatement, getStepOut, getStepOver } from '@/core/runTree'
import { createSeekHead } from '@/contexts/simulator/seekHead'
import { ExecStep } from '@/core/types'
import { NORMAL_SPEED } from '@/configs/playSpeeds'

// how long the player waits after the voice lets it go, in milliseconds
const AFTER_HOLD = 250

// Where the player is in the steps of a run, and what moves it: the buttons, the slider, the
// play button's own pace, a lesson that holds it at a step and the voice that makes it wait.
export const usePlayback = (steps: ExecStep[], stepViews: StepViews) => {
    // The step on screen, with the run it belongs to: a new run starts at its first step.
    const [shown, setShown] = useState({ steps, index: 0 })
    const [isPlaying, setIsPlaying] = useState(false)
    // in steps a second
    const [speed, setSpeed] = useState(NORMAL_SPEED.stepsASecond)
    const [stepLimit, setStepLimit] = useState<number | null>(null)
    const [limitHits, setLimitHits] = useState(0)
    const [isHeld, setIsHeld] = useState(false)
    const wasHeldRef = useRef(false)
    // the knob of the slider while the viewer holds it: see seekHead.ts
    const [seekHead] = useState(createSeekHead)

    const totalSteps = steps.length
    const currentStep: ExecStep | null = steps[shown.steps === steps ? shown.index : 0] ?? null

    const show = (index: number) => {
        setShown(now => now.steps === steps && now.index === index ? now : { steps, index })
    }

    const changeStep = (index: number) => {
        if (index < 0 || index >= totalSteps) return
        if (stepLimit !== null && index > stepLimit) {
            // held at the limit: the player stops there
            setLimitHits(hits => hits + 1)
            setIsPlaying(false)
            show(stepLimit)
            return
        }
        show(index)
    }

    const togglePlaying = (state?: boolean) => {
        setIsPlaying(state ?? !isPlaying)
    }

    const stepForward = () => {
        const currentIndex = currentStep?.index ?? -1
        if (currentIndex < totalSteps - 1) changeStep(currentIndex + 1)
        else setIsPlaying(false)
    }

    const stepBackward = () => {
        const currentIndex = currentStep?.index ?? 0
        if (currentIndex > 0) changeStep(currentIndex - 1)
    }

    // the next step, with a call that it makes played as one step
    const stepOver = () => {
        if (currentStep) changeStep(getStepOver(stepViews, currentStep.index))
    }

    // on to where the call that runs now gives its answer back
    const stepOut = () => {
        if (currentStep) changeStep(getStepOut(stepViews, currentStep.index))
    }

    // On to the next statement that starts, like the next line in a debugger. `skipsCalls`: a
    // call that the code makes plays as one step ("step over"). Without it the next statement
    // can be the first one inside a call ("step in").
    const nextStatement = (skipsCalls = false) => {
        if (currentStep) changeStep(getNextStatement(stepViews, steps, currentStep.index, skipsCalls))
    }

    // A run with no steps has nothing to play.
    if (isPlaying && totalSteps === 0) setIsPlaying(false)

    const handleTick = useEffectEvent(() => {
        wasHeldRef.current = false
        stepForward()
    })

    // The player moves on at its own pace. After the voice has held it, the next step comes
    // sooner: the sentence was the wait.
    useEffect(() => {
        if (!isPlaying || totalSteps === 0) return
        if (isHeld) {
            wasHeldRef.current = true
            return
        }
        const pace = 1000 / speed
        const interval = setInterval(handleTick, wasHeldRef.current ? Math.min(pace, AFTER_HOLD) : pace)

        return () => clearInterval(interval)
    }, [isPlaying, speed, currentStep, totalSteps, isHeld])

    return {
        currentStep,
        totalSteps,
        isPlaying,
        togglePlaying,
        stepForward,
        stepBackward,
        stepOver,
        stepOut,
        nextStatement,
        changeStep,
        seekHead,
        stepLimit,
        setStepLimit,
        limitHits,
        holdPlayer: setIsHeld,
        speed,
        setSpeed,
    }
}
