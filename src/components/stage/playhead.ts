import { clamp } from '@/components/stage/geometry'

// The canvas follows the step slider the way the picture of a video follows its playhead.
// These are the rules of that chase, kept apart from the page so that they can be tested.

// Further behind than this many steps, the canvas does not play its way there: it jumps to the
// step next to the target and plays only the last change.
export const MAX_CHASE = 6

// Steps that follow each other faster than this, in milliseconds, are a scrub: they make no sound.
export const QUIET_GAP = 280

// How long one change of step may take while more of them wait, in milliseconds.
export const getHurryTime = (ahead: number) => clamp(240 / (ahead + 1), 40, 120)

type RateOptions = {
    // how many more changes of step wait behind the one that plays
    ahead: number
    // what is left of the one that plays, in milliseconds at normal speed
    remaining: number
    // the speed when nothing waits
    base: number
}

// How fast a change of step plays. The last one before the target plays at its own speed.
// The ones before it are hurried, the more so the further the target is.
export const getRate = ({ ahead, remaining, base }: RateOptions) =>
    ahead <= 0 ? base : Math.max(base, remaining / getHurryTime(ahead))

// The player moves on at its own pace. A change of step must be over before the next one comes.
export const getBaseRate = (length: number, isPlaying: boolean, speed: number) => {
    if (!isPlaying || speed <= 0) return 1
    return Math.max(1, length / Math.max(120, 1000 / speed - 40))
}

export type Change = {
    // the step the canvas stands on when the change starts: not always where it stood, see MAX_CHASE
    from: number
    direction: 1 | -1
    // The change is the one between the step before `step` and `step`. Played backward, it
    // ends on the step before.
    step: number
}

// Which change of step to play next, for a canvas that stands on `step`.
export const getNextChange = (step: number, target: number): Change => {
    const direction = target > step ? 1 : -1
    const from = Math.abs(target - step) > MAX_CHASE ? target - direction : step
    return { from, direction, step: direction === 1 ? from + 1 : from }
}

// How many changes of step wait behind the change to `step` that plays in `direction`.
export const countAhead = (step: number, direction: 1 | -1, target: number) =>
    direction === 1 ? target - step : step - 1 - target
