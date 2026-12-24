import { EXEC_STEP_TYPE, ExecStep, ExecStepType, RunStop } from '@/core/types'
import type { Level } from '@/lib/level'

// The steps as the player shows them: the tag, color and name of each kind of step,
// the color of a scope by its depth, and the colors of the strip under the slider.

interface StepConfigItem {
    tag: string | ((step: ExecStep) => string)
    className: string | ((step: ExecStep) => string)
    // the name of the step, in the words of each level
    tooltip: Record<Level, string>
}

const STEP_CONFIG: Record<ExecStepType, StepConfigItem> = {
    [EXEC_STEP_TYPE.SCRIPT_EXECUTION]: {
        tag: 'S',
        className: 'bg-white',
        tooltip: { beginner: 'Program Starts', advanced: 'Script Execution' },
    },
    [EXEC_STEP_TYPE.PUSH_SCOPE]: {
        tag: '{',
        className: (step: ExecStep) => {
            if (step.memoryChange?.type === 'push_scope' && step.memoryChange.kind === 'function') {
                return 'bg-blue-100'
            }
            return 'bg-gray-100'
        },
        tooltip: { beginner: 'Space Opens', advanced: 'Create Scope' },
    },
    [EXEC_STEP_TYPE.HOISTING]: {
        tag: 'H',
        className: 'bg-orange-200',
        tooltip: { beginner: 'Making Room', advanced: 'Hoisting' },
    },
    [EXEC_STEP_TYPE.POP_SCOPE]: {
        tag: '}',
        className: (step: ExecStep) => {
            if (step.memoryChange?.type === 'pop_scope' && step.memoryChange.kind === 'function') {
                return 'bg-blue-100'
            }
            return 'bg-gray-100'
        },
        tooltip: { beginner: 'Space Closes', advanced: 'Remove Scope' },
    },
    [EXEC_STEP_TYPE.EXECUTING]: {
        tag: 'S',
        className: 'bg-yellow-200',
        tooltip: { beginner: 'Next Line', advanced: 'Executing Statement' },
    },
    [EXEC_STEP_TYPE.EXECUTED]: {
        tag: ';',
        className: 'bg-yellow-200',
        tooltip: { beginner: 'Line Done', advanced: 'Statement Executed' },
    },
    [EXEC_STEP_TYPE.EVALUATING]: {
        tag: '(',
        className: 'bg-green-100',
        tooltip: { beginner: 'Working It Out', advanced: 'Evaluating Expression' },
    },
    [EXEC_STEP_TYPE.EVALUATED]: {
        tag: ')',
        className: 'bg-green-100',
        tooltip: { beginner: 'Value Ready', advanced: 'Expression Evaluated' },
    },
    [EXEC_STEP_TYPE.FUNCTION_CALL]: {
        tag: 'F',
        className: 'bg-purple-100',
        tooltip: { beginner: 'Function Call', advanced: 'Function Call' },
    },
    [EXEC_STEP_TYPE.PAUSE]: {
        tag: '⏸',
        className: 'bg-indigo-100',
        tooltip: { beginner: 'Function Pauses', advanced: 'Call Paused' },
    },
    [EXEC_STEP_TYPE.RESUME]: {
        tag: '▶',
        className: 'bg-indigo-100',
        tooltip: { beginner: 'Function Goes On', advanced: 'Call Resumed' },
    },
    [EXEC_STEP_TYPE.JOB]: {
        tag: 'Q',
        className: 'bg-teal-100',
        tooltip: { beginner: 'Waiting Code Starts', advanced: 'Queued Job Starts' },
    },
    [EXEC_STEP_TYPE.SETTLE]: {
        tag: 'P',
        className: 'bg-teal-100',
        tooltip: { beginner: 'Promise Done', advanced: 'Promise Settled' },
    },
    [EXEC_STEP_TYPE.SCRIPT_EXECUTED]: {
        tag: 'S',
        className: 'bg-white',
        tooltip: { beginner: 'Program Done', advanced: 'Script Executed' },
    },
}

export const TOOLTIP_WIDTH = 260 

export const getStepTag = (stepType: ExecStepType, step?: ExecStep): string => {
    const config = STEP_CONFIG[stepType]
    const tag = config.tag

    if (typeof tag === 'function' && step) {
        return tag(step)
    }

    return typeof tag === 'string' ? tag : ''
}

export const getStepClassName = (stepType: ExecStepType, step?: ExecStep): string => {
    const config = STEP_CONFIG[stepType]
    const className = config.className

    if (typeof className === 'function' && step) {
        return className(step)
    }

    return typeof className === 'string' ? className : ''
}

export const getStepTooltip = (stepType: ExecStepType, level: Level): string => {
    return STEP_CONFIG[stepType].tooltip[level]
}

export interface ScopeColorConfig {
    backgroundColor: string
    borderColor: string
    textColor: string
}

export const getStepColorByDepth = (depth: number, maxDepth: number, isFunctionScope: boolean = false): ScopeColorConfig => {
    // Calculate lightness based on depth percentage
    const baseLightness = 25
    const maxLightness = 75
    const lightnessRange = maxLightness - baseLightness

    const depthPercentage = maxDepth > 0 ? depth / maxDepth : 0
    const lightness = baseLightness + (depthPercentage * lightnessRange)

    if (isFunctionScope) {
        // Blue color scheme for function scopes
        return {
            backgroundColor: `hsl(220, 100%, ${lightness}%)`,
            borderColor: `hsl(220, 100%, ${lightness - 5}%)`,
            textColor: lightness > 65 ? '#1e293b' : '#ffffff'
        }
    } else {
        // Grayscale for regular scopes
        return {
            backgroundColor: `hsl(0, 0%, ${lightness}%)`,
            borderColor: `hsl(0, 0%, ${lightness - 5}%)`,
            textColor: lightness > 65 ? '#1e293b' : '#ffffff'
        }
    }
} 

// A colour of the strip as red, green and blue, each from 0 to 255, so that colours can be mixed.
export const hslToRgb = (hue: number, saturation: number, lightness: number): [number, number, number] => {
    const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
    const channel = (turn: number) => {
        const k = (turn + hue / 30) % 12
        return Math.round(255 * (lightness - chroma / 2 * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
    }
    return [channel(0), channel(8), channel(4)]
}

const HSL = /^hsl\((\d+), (\d+)%, (-?[\d.]+)%\)$/

// The colours of the step strip under the slider: one for each of `width` columns, from the
// first step to the last. The part of the strip between two steps has the colour of the scope
// the step runs in, deeper is lighter. With more steps than columns, a column is the mix of
// its steps, the way a picture is made smaller: a long run keeps its light and dark stretches.
export const getStripColumns = (steps: ExecStep[], width: number): string[] => {
    const parts = steps.length - 1
    if (parts < 1 || width < 1) return []
    let maxDepth = 0
    for (const step of steps) if (step.scopeIndex > maxDepth) maxDepth = step.scopeIndex
    // The colour of every depth, outside a function and inside one. The first and the last step
    // run in no scope, at depth -1.
    const palette = [false, true].map(isFunctionScope => Array.from({ length: maxDepth + 2 }, (_, index) => {
        const [, hue, saturation, lightness] = HSL.exec(getStepColorByDepth(index - 1, maxDepth, isFunctionScope).backgroundColor) ?? []
        return hslToRgb(Number(hue), Number(saturation) / 100, Math.max(0, Math.min(Number(lightness) / 100, 1)))
    }))
    const getColor = (index: number) => {
        // A step that closes a scope is shown as the step after it.
        const shown = steps[index].type === EXEC_STEP_TYPE.POP_SCOPE ? steps[index + 1] : steps[index]
        const isFunctionScope = shown.memorySnapshot.scopes[shown.scopeIndex]?.type === 'function'
        return palette[isFunctionScope ? 1 : 0][shown.scopeIndex + 1]
    }
    const columns: string[] = []
    for (let column = 0; column < width; column++) {
        const first = Math.floor(column * parts / width)
        const end = Math.max(first + 1, Math.floor((column + 1) * parts / width))
        let [red, green, blue] = [0, 0, 0]
        for (let index = first; index < end; index++) {
            const color = getColor(index)
            red += color[0]
            green += color[1]
            blue += color[2]
        }
        const count = end - first
        columns.push(`rgb(${Math.round(red / count)}, ${Math.round(green / count)}, ${Math.round(blue / count)})`)
    }
    return columns
}

// What the player says about a run the simulator stopped in the middle, at every step before
// the last one. The last step says why in its own sentence.
export const getStopNotice = (stopped: RunStop) => stopped.reason === 'same'
    ? 'This program has a loop that never ends, so the simulator stops it.'
    : stopped.reason === 'memory' ? 'This program changes more data than the simulator can keep, so the simulator stops it.'
    : 'This program is too long to follow to its end, so the simulator stops it.'
