import { describe, expect, it } from 'vitest'
import { runEngine } from '@/lessons/tests/run'
import { getStopLine, getTryState } from '@/lessons/beats'
import { getPuzzleVerdict } from '@/lessons/lines'

const GOAL = { variable: 'total', equals: '6' }
const tryProgram = (draft: string, limits?: Parameters<typeof runEngine>[1]) =>
    getTryState({ draft, astError: null, simulatorError: null, isRunning: false, steps: runEngine(draft, limits), stepsCode: draft }, [GOAL])

describe('a program of the learner that never ends', () => {
    it('is not right, even when its variables hold what the goal asks for', () => {
        const state = tryProgram('let total = 6\nlet i = 0\nwhile (i < 3) {\n  total\n}\n')
        expect(state).toEqual({
            status: 'broken',
            message: 'Your program never ends: its loop goes around again and again, and its test never turns false. Play it to see. What should change in each round?',
        })
    })

    it('is told how long it ran when its rounds do change something', () => {
        const state = tryProgram('let total = 6\nlet i = 0\nwhile (i < 3) {\n  i--\n}\n', { maxSteps: 300 })
        expect(state).toEqual({
            status: 'broken',
            message: 'Your program was stopped after 300 steps, with no end in sight. Is there a loop that never ends? Play it to see.',
        })
    })

    it('is told that it changes too much data when the memory of the steps is full', () => {
        const state = tryProgram('let total = 6\nconst list = []\nfor (let i = 0; i < 300; i++) {\n  list.push(i)\n}\n', { memoryBudget: 20000 })
        expect(state).toEqual({
            status: 'broken',
            message: 'Your program was stopped: it changes more data, step by step, than the simulator can keep. Try it with fewer items or fewer rounds.',
        })
    })

    it('is told to watch it run where there is no play button', () => {
        const state = tryProgram('let total = 6\nwhile (total) {}\n')
        expect(getPuzzleVerdict(state, false)).toContain('Watch it run to see. What should change in each round?')
    })

    it('says nothing of a stop for a program that got to its end', () => {
        const steps = runEngine('let total = 6\n')
        expect(getStopLine(steps[steps.length - 1])).toBeUndefined()
        expect(tryProgram('let total = 6\n').status).toBe('reached')
    })
})
