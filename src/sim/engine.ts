// The engine on its own: code in, steps out, and what the screen says for each step.
// It draws nothing, so it also runs in Node (tests, the voice recorder).

export {
    CannotRunError,
    LimitError,
    NO_STEP_VIEWS,
    buildStepViews,
    createStepViews,
    parseCode,
    runProgram,
} from '@/core'
export type { Host, Limit, Limits, StepView, StepViews } from '@/core'
export { formatValue } from '@/core/stepViews'
export type { Shown, ValueType } from '@/core/stepViews'
export { JS_VALUE_TDZ } from '@/core/types'
export type { ExecStep, ExecStepType } from '@/core/types'

// The voice's sentences: the parts a sentence is read in, and the names of recorded files.
export { getRecordedName } from '@/voice/recorded'
export { MODEL, SPEED, VOICE } from '@/voice/protocol'
export { toSpoken } from '@/voice/speakable'
