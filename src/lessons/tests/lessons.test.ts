import { describe, expect, it } from 'vitest'
import { runEngine } from '@/core/tests/run'
import { buildStepViews } from '@/core/stepViews'
import { LESSONS, getLesson, getLessonNumber } from '@/lessons/lessons'
import { getAnchorStep, getBeatAt, getBeatSteps, getUncaughtError, isGoalReached, readVariable } from '@/lessons/beats'

describe('the beginner path', () => {
    it('has 8 lessons, each with its own id', () => {
        expect(LESSONS).toHaveLength(8)
        expect(new Set(LESSONS.map(lesson => lesson.id)).size).toBe(8)
        expect(getLesson('loops')?.title).toBe('Do it again')
        expect(getLesson('nope')).toBeUndefined()
        expect(getLessonNumber('variables')).toBe(1)
    })
})

describe.each(LESSONS)('lesson $id', lesson => {
    const steps = runEngine(lesson.code)
    const beatSteps = getBeatSteps(lesson, steps, lesson.code)

    it('finds every part in the run, in order', () => {
        expect(lesson.beats.map(beat => getAnchorStep(beat.at, steps, lesson.code))).not.toContain(-1)
        expect(beatSteps).not.toBeNull()
        expect(beatSteps![0]).toBe(0)
        expect(beatSteps![beatSteps!.length - 1]).toBe(steps.length - 1)
    })

    it('runs without an error and can be drawn at every step', () => {
        const views = buildStepViews(steps, lesson.code)
        expect(views).toHaveLength(steps.length)
        expect(views.some(view => /error/i.test(view.sentence))).toBe(false)
    })

    it('asks questions that have their answer among the choices', () => {
        for (const { question } of lesson.beats) {
            if (!question) continue
            expect(question.choices).toContain(question.answer)
            expect(new Set(question.choices).size).toBe(question.choices.length)
        }
        expect(lesson.beats[0].question).toBeUndefined()
        expect(lesson.beats[lesson.beats.length - 1].question).toBeUndefined()
    })

    it('gives answers that the engine agrees with', () => {
        lesson.beats.forEach((beat, index) => {
            const proof = beat.question?.proof
            if (!proof) return
            const at = getAnchorStep(proof.at ?? 'end', steps, lesson.code)
            expect(at).toBeGreaterThan(beatSteps![index])
            // not known yet when the question is asked
            expect(readVariable(steps[beatSteps![index]], proof.variable)).not.toBe(proof.value)
            expect(readVariable(steps[at], proof.variable)).toBe(proof.value)
        })
    })

    it('has a goal that its code does not reach yet, and its solution does', () => {
        const { goal, solution } = lesson.challenge
        expect(isGoalReached(goal, steps[steps.length - 1])).toBe(false)
        const solved = runEngine(solution)
        expect(isGoalReached(goal, solved[solved.length - 1])).toBe(true)
    })
})

describe('parts and steps', () => {
    const lesson = getLesson('loops')!
    const steps = runEngine(lesson.code)

    it('finds a line every time the loop gets to it', () => {
        const visits = [1, 2, 3, 4].map(visit => getAnchorStep({ on: 'sum = sum + i', visit }, steps, lesson.code))
        expect(visits.slice(0, 3).every(step => step > 0)).toBe(true)
        expect(visits[0]).toBeLessThan(visits[1])
        expect(visits[3]).toBe(-1)
    })

    it('gives no parts for the steps of other code', () => {
        expect(getBeatSteps(lesson, steps, lesson.code + '\n')).toBeNull()
        expect(getBeatSteps(lesson, [], lesson.code)).toBeNull()
    })

    it('knows which part a step belongs to', () => {
        expect(getBeatAt([0, 5, 9], 0)).toBe(0)
        expect(getBeatAt([0, 5, 9], 4)).toBe(0)
        expect(getBeatAt([0, 5, 9], 5)).toBe(1)
        expect(getBeatAt([0, 5, 9], 30)).toBe(2)
    })

    it('reads a variable as it is written in code, and nothing while it is empty', () => {
        expect(readVariable(steps[2], 'sum')).toBeUndefined()
        expect(readVariable(steps[steps.length - 1], 'sum')).toBe('6')
        expect(readVariable(steps[steps.length - 1], 'nope')).toBeUndefined()
    })

    it('says what stopped a run that did not get to its end', () => {
        expect(getUncaughtError(steps[steps.length - 1])).toBeUndefined()
        const stopped = runEngine('let change = 20 - totl\n')
        expect(getUncaughtError(stopped[stopped.length - 1])).toBe('ReferenceError: totl is not defined')
        expect(getUncaughtError(undefined)).toBeUndefined()
    })
})
