import { describe, expect, it } from 'vitest'
import { EXEC_STEP_TYPE } from '@/core/types'
import { getStepTooltip, getStopNotice, getStripColumns, hslToRgb } from '@/components/simulator/player/steps'
import { runEngine } from '@/core/tests/run'

const CODE = `function double(n) {
  return n * 2
}

let a = double(1)
let b = double(a)
`

const steps = runEngine(CODE)
const parts = steps.length - 1
const maxDepth = Math.max(...steps.map(step => step.scopeIndex))

// The colour of the part of the strip that starts at a step: grey in the main program, blue in
// a function, from 25% light at the top to 75% at the deepest.
const colorOf = (index: number) => {
    const shown = steps[index].type === EXEC_STEP_TYPE.POP_SCOPE ? steps[index + 1] : steps[index]
    const isFunctionScope = shown.memorySnapshot.scopes[shown.scopeIndex]?.type === 'function'
    // The first and the last step run in no scope (depth -1), which comes out black.
    const lightness = Math.max(0, 0.25 + 0.5 * shown.scopeIndex / maxDepth)
    return isFunctionScope ? hslToRgb(220, 1, lightness) : hslToRgb(0, 0, lightness)
}
const toText = ([red, green, blue]: number[]) => `rgb(${red}, ${green}, ${blue})`
const isBlue = (color: string) => {
    const [red, , blue] = color.match(/\d+/g)?.map(Number) ?? []
    return blue > red
}

describe('the colours of the step strip', () => {
    it('turns hue, saturation and lightness into red, green and blue', () => {
        expect(hslToRgb(0, 0, 0.25)).toEqual([64, 64, 64])
        expect(hslToRgb(220, 1, 0.5)).toEqual([0, 85, 255])
        expect(hslToRgb(220, 1, 0.75)).toEqual([128, 170, 255])
        expect(hslToRgb(0, 1, 0.5)).toEqual([255, 0, 0])
        expect(hslToRgb(120, 1, 0.5)).toEqual([0, 255, 0])
    })
})

describe('the step strip under the slider', () => {
    it('gives every part between two steps the same width when there is room', () => {
        const columns = getStripColumns(steps, parts * 4)
        expect(columns).toHaveLength(parts * 4)
        columns.forEach((color, column) => expect(color).toBe(toText(colorOf(Math.floor(column / 4)))))
    })

    it('has one colour for each part when there are as many columns as parts', () => {
        expect(getStripColumns(steps, parts)).toEqual(steps.slice(0, -1).map((_, index) => toText(colorOf(index))))
    })

    it('shows the two calls in blue and the main program in grey', () => {
        const blues = getStripColumns(steps, parts).map(isBlue)
        // two runs of blue: one for each call
        expect(blues.filter((blue, column) => blue && !blues[column - 1])).toHaveLength(2)
        expect(blues[0]).toBe(false)
        expect(getStripColumns(steps, parts).slice(0, 2)).toEqual(['rgb(0, 0, 0)', 'rgb(64, 64, 64)'])
    })

    it('mixes the steps that share a column, like a picture made smaller', () => {
        const mix = (from: number, to: number) => {
            const colors = steps.slice(from, to).map((_, index) => colorOf(from + index))
            return toText([0, 1, 2].map(channel => Math.round(colors.reduce((sum, color) => sum + color[channel], 0) / colors.length)))
        }
        expect(getStripColumns(steps, 1)).toEqual([mix(0, parts)])
        const half = Math.floor(parts / 2)
        expect(getStripColumns(steps, 2)).toEqual([mix(0, half), mix(half, parts)])
        // The calls still show: the columns they fall in are bluer than the first one.
        const columns = getStripColumns(steps, 6)
        expect(columns).toHaveLength(6)
        expect(columns.some(isBlue)).toBe(true)
    })

    it('is empty without a width or without two steps', () => {
        expect(getStripColumns(steps, 0)).toEqual([])
        expect(getStripColumns(steps.slice(0, 1), 100)).toEqual([])
        expect(getStripColumns([], 100)).toEqual([])
    })
})

describe('a run the simulator stopped', () => {
    it('says why from its first step, and has a strip like any other run', () => {
        const stoppedSteps = runEngine('let i = 0\nwhile (i < 3) {}\n', { maxSameRounds: 3 })
        const last = stoppedSteps[stoppedSteps.length - 1]
        expect(last.stopped && getStopNotice(last.stopped)).toBe('This program has a loop that never ends, so the simulator stops it.')
        expect(getStopNotice({ reason: 'steps' })).toBe('This program is too long to follow to its end, so the simulator stops it.')
        expect(getStripColumns(stoppedSteps, 40).length).toBe(40)
    })
})

describe('the name of a step', () => {
    it('has the words of the level', () => {
        expect(getStepTooltip(EXEC_STEP_TYPE.EXECUTED, 'beginner')).toBe('Line Done')
        expect(getStepTooltip(EXEC_STEP_TYPE.EXECUTED, 'advanced')).toBe('Statement Executed')
    })

    it('keeps the advanced words out of the beginner names', () => {
        for (const type of Object.values(EXEC_STEP_TYPE)) {
            expect(getStepTooltip(type, 'beginner')).not.toMatch(/statement|expression|scope|hoist|closure|heap|stack|execut|evaluat|script/i)
        }
    })
})
