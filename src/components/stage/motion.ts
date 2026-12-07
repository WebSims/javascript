import { createContext, useContext } from 'react'
import { Anchor } from '@/core/stepViews'

// How long each kind of movement takes, in milliseconds, when stepping by hand.
export const TIMING = {
    // a call's card opening
    move: 520,
    // a value travelling from where it was to where it is needed: its pipe grows, then it goes
    flight: 680,
    // a part of the code turning into its value
    morph: 340,
    // the camera flying to the call that runs now
    camera: 620,
}

export const EASING = {
    move: 'cubic-bezier(0.22, 1, 0.36, 1)',
    flight: 'cubic-bezier(0.45, 0, 0.25, 1)',
    pop: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
}

export type StageMotion = {
    // true when the viewer moved one step forward: only then do things animate
    isAnimated: boolean
    // true while values are in the air; their targets keep showing what was there before
    isFlying: boolean
    targets: Anchor[]
    // 1 when stepping by hand, smaller when the player runs fast
    pace: number
}

export const StageMotionContext = createContext<StageMotion>({ isAnimated: false, isFlying: false, targets: [], pace: 1 })

export const useStageMotion = () => useContext(StageMotionContext)

// While a value is flying to a variable, its box keeps the old content until the value lands.
export const useIsAwaitingMemoryValue = (layerId: number, name: string) => {
    const { isFlying, targets } = useStageMotion()
    return isFlying && targets.some(target => target.place === 'memory' && target.layerId === layerId && target.name === name)
}

export const useIsAwaitingResult = (layerId: number) => {
    const { isFlying, targets } = useStageMotion()
    return isFlying && targets.some(target => target.place === 'result' && target.layerId === layerId)
}

export const isMotionReduced = () =>
    typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// The player's speed is in steps per second. Movements must be over before the next step.
export const getPace = (isPlaying: boolean, speed: number) => {
    if (!isPlaying || speed <= 0) return 1
    return Math.min(1, Math.max(0.25, (1000 / speed - 40) / TIMING.flight))
}
