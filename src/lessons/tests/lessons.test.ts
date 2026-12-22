import { describe, expect, it } from 'vitest'
import { runEngine } from '@/core/tests/run'
import { buildStepViews } from '@/core/stepViews'
import { LESSONS, UNITS, getLesson, getLessonNumber } from '@/lessons/lessons'
import { PATH_STEPS, getNextStep, getStepAfter } from '@/lessons/path'
import { addDay, countStars, getDay, getStreak, mergeProgress } from '@/lessons/progress'
import { SLOT, askQuestion, buildCode, getAnchorStep, getBeatAt, getBeatSteps, getNextLine, getUncaughtError, isCodeLine, isGoalReached, isPickComplete, isPickRight, readVariable } from '@/lessons/beats'
import { shuffle } from '@/lessons/shuffle'

describe('the beginner path', () => {
    it('has 28 lessons, each with its own id', () => {
        expect(LESSONS).toHaveLength(28)
        expect(new Set(LESSONS.map(lesson => lesson.id)).size).toBe(28)
        expect(getLesson('loops')?.title).toBe('Do it again')
        expect(getLesson('nope')).toBeUndefined()
        expect(getLessonNumber('variables')).toBe(1)
    })

    it('is cut into units that hold every lesson once', () => {
        expect(UNITS.map(unit => unit.lessons.length)).toEqual([5, 3, 4, 2, 3, 4, 4, 3])
        expect(new Set(UNITS.map(unit => unit.id)).size).toBe(UNITS.length)
        expect(UNITS.flatMap(unit => unit.lessons)).toEqual(LESSONS)
        expect(LESSONS[0].id).toBe('variables')
        expect(LESSONS[LESSONS.length - 1].id).toBe('recursion')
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

    it('can be drawn at every step, and stops with an error only when the lesson is about one', () => {
        const views = buildStepViews(steps, lesson.code)
        expect(views).toHaveLength(steps.length)
        // a lesson that catches its error talks about one, and still runs to its end
        const catches = /\bcatch\b/.test(lesson.code)
        expect(views.some(view => /error/i.test(view.sentence))).toBe(!!lesson.stops || catches)
        expect(!!getUncaughtError(steps[steps.length - 1])).toBe(!!lesson.stops)
    })

    it('asks no question at its start or its end', () => {
        expect(lesson.beats[0].question).toBeUndefined()
        expect(lesson.beats[lesson.beats.length - 1].question).toBeUndefined()
    })

    it('asks questions that the engine has the answer to', () => {
        lesson.beats.forEach((beat, index) => {
            const { question } = beat
            if (!question) return
            const from = beatSteps![index]
            const asked = askQuestion(question, steps, lesson.code, from)
            expect(asked).toBeDefined()
            if (question.kind === 'choice') {
                expect(question.choices).toContain(question.answer)
                expect(new Set(question.choices).size).toBe(question.choices.length)
            }
            if (question.kind === 'line') {
                // another line than the one the computer is on, and one that can be tapped
                expect(asked!.truth).not.toBe(asked!.nowLine)
                expect(isCodeLine(asked!.lines[asked!.truth as number])).toBe(true)
            }
            if (question.kind === 'boxes') {
                const truth = asked!.truth as string[]
                // every wrong value is wrong, and the boxes don't show the answer yet
                expect(question.extras.filter(extra => truth.includes(extra))).toEqual([])
                expect([...asked!.tiles].sort()).toEqual([...truth, ...question.extras].sort())
                expect(question.boxes.map(name => readVariable(steps[from], name))).not.toEqual(truth)
                expect(getAnchorStep(question.at ?? 'end', steps, lesson.code)).toBeGreaterThan(from)
            }
        })
    })

    it('gives answers that the engine agrees with', () => {
        lesson.beats.forEach((beat, index) => {
            const proof = beat.question?.kind === 'choice' ? beat.question.proof : undefined
            if (!proof) return
            const at = getAnchorStep(proof.at ?? 'end', steps, lesson.code)
            expect(at).toBeGreaterThan(beatSteps![index])
            // not known yet when the question is asked
            expect(readVariable(steps[beatSteps![index]], proof.variable)).not.toBe(proof.value)
            expect(readVariable(steps[at], proof.variable)).toBe(proof.value)
        })
    })

    it('has a goal that its code does not reach yet, and its answer tiles do', () => {
        const { challenge } = lesson
        expect(challenge.template.split(SLOT)).toHaveLength(2)
        expect(isGoalReached(challenge.goal, steps[steps.length - 1])).toBe(false)
        const used = [...challenge.tiles]
        for (const tile of challenge.answer) {
            expect(used).toContain(tile)
            used.splice(used.indexOf(tile), 1)
        }
        const solved = runEngine(buildCode(challenge, challenge.answer))
        expect(isGoalReached(challenge.goal, solved[solved.length - 1])).toBe(true)
        // the tiles are not handed over in the order of the answer
        expect(challenge.tiles.slice(0, challenge.answer.length)).not.toEqual(challenge.answer)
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

    it('knows the next line the run goes to', () => {
        const loopEnd = getAnchorStep({ on: 'i <= 3', step: 'evaluating', visit: 4 }, steps, lesson.code)
        expect(lesson.code.split('\n')[getNextLine(steps, lesson.code, loopEnd)]).toBe('console.log(sum)')
        expect(getNextLine(steps, lesson.code, steps.length - 1)).toBe(-1)
    })

    it('goes to the line of an arrow function without braces when it is called', () => {
        const code = 'const triple = n => n * 3\n\nlet nine = triple(3)\nlet done = true\n'
        const run = runEngine(code)
        const call = getAnchorStep({ on: 'let nine = triple(3)' }, run, code)
        expect(getNextLine(run, code, call)).toBe(0)
        const inside = getAnchorStep({ on: 'n * 3', step: 'evaluating' }, run, code)
        expect(getNextLine(run, code, inside)).toBe(3)
    })

    it('checks what the learner picked', () => {
        const boxes = lesson.beats.find(beat => beat.question?.kind === 'boxes')!.question!
        expect(isPickComplete(boxes, undefined)).toBe(false)
        expect(isPickComplete(boxes, ['6', ''])).toBe(false)
        expect(isPickComplete(boxes, ['6', '4'])).toBe(true)
        expect(isPickRight(['6', '4'], ['6', '4'])).toBe(true)
        expect(isPickRight(['4', '6'], ['6', '4'])).toBe(false)
        expect(isPickRight(3, 3)).toBe(true)
        expect(isPickRight('3', 3)).toBe(false)
    })

    it('mixes tiles the same way every time', () => {
        const tiles = ['a', 'b', 'c', 'd', 'e']
        expect(shuffle(tiles, 7)).toEqual(shuffle(tiles, 7))
        expect([...shuffle(tiles, 7)].sort()).toEqual(tiles)
        expect(tiles).toEqual(['a', 'b', 'c', 'd', 'e'])
    })
})

describe('what the learner earned', () => {
    it('keeps a star once it is earned', () => {
        const first = mergeProgress({}, 'loops', { done: true, sharp: true })
        const again = mergeProgress(first, 'loops', { done: true, sharp: false })
        expect(again.loops).toEqual({ done: true, sharp: true, turn: false })
        expect(countStars(again.loops)).toBe(2)
        expect(countStars(undefined)).toBe(0)
    })

    it('is one line of steps: the lessons of a unit, then its reading, its puzzle, its bug hunt and its project', () => {
        expect(PATH_STEPS.slice(0, 10).map(step => step.id)).toEqual(['variables', 'math', 'text', 'copies', 'errors', 'read-values', 'puzzle-values', 'bug-values', 'project-values', 'decisions'])
        expect(PATH_STEPS).toHaveLength(LESSONS.length + 32)
        expect(new Set(PATH_STEPS.map(step => step.to)).size).toBe(PATH_STEPS.length)
        expect(PATH_STEPS[PATH_STEPS.length - 1].id).toBe('project-deeper')
    })

    it('sends the learner to the first step that is not done after the furthest one that is', () => {
        const done = (...ids: string[]) => ids.reduce((progress, id) => mergeProgress(progress, id, { done: true }), {})
        expect(getNextStep({})?.id).toBe('variables')
        expect(getNextStep(done('variables'))?.id).toBe('math')
        expect(getNextStep(done('variables', 'math', 'text', 'copies'))?.id).toBe('errors')
        expect(getNextStep(done('variables', 'math', 'text', 'copies', 'errors'))?.id).toBe('read-values')
        expect(getNextStep(done('variables', 'math', 'text', 'copies', 'errors', 'read-values'))?.id).toBe('puzzle-values')
        expect(getNextStep(done('variables', 'math', 'text', 'copies', 'errors', 'read-values', 'puzzle-values'))?.id).toBe('bug-values')
        // far along from before there were puzzles: on with the lessons, not back
        expect(getNextStep(done('variables', 'math', 'text', 'copies', 'decisions'))?.id).toBe('logic')
        // all lessons done: what is left behind comes now
        expect(getNextStep(done(...LESSONS.map(lesson => lesson.id)))?.id).toBe('read-deeper')
        expect(getNextStep(done(...LESSONS.map(lesson => lesson.id), 'read-deeper', 'puzzle-deeper', 'bug-deeper', 'project-deeper'))?.id).toBe('read-values')
        expect(getNextStep(done(...PATH_STEPS.map(step => step.id)))).toBeUndefined()
    })

    it('goes on from a step to the next one, past what is solved', () => {
        expect(getStepAfter('variables', {})?.id).toBe('math')
        expect(getStepAfter('copies', {})?.id).toBe('errors')
        expect(getStepAfter('errors', {})?.id).toBe('read-values')
        expect(getStepAfter('read-values', {})?.id).toBe('puzzle-values')
        expect(getStepAfter('puzzle-values', {})?.id).toBe('bug-values')
        expect(getStepAfter('bug-values', {})?.id).toBe('project-values')
        expect(getStepAfter('project-values', {})?.id).toBe('decisions')
        const solved = mergeProgress(mergeProgress({}, 'puzzle-values', { done: true }), 'math', { done: true })
        expect(getStepAfter('read-values', solved)?.id).toBe('bug-values')
        expect(getStepAfter('variables', solved)?.id).toBe('math')
        expect(getStepAfter('recursion', {})?.id).toBe('read-deeper')
        expect(getStepAfter('bug-deeper', {})?.id).toBe('project-deeper')
        expect(getStepAfter('project-deeper', {})).toBeUndefined()
    })

    it('counts days in a row', () => {
        const monday = addDay({ xp: 0, streak: 0, lastDay: '' }, '2026-12-14')
        expect(monday.streak).toBe(1)
        expect(addDay(monday, '2026-12-14')).toBe(monday)
        const tuesday = addDay(monday, '2026-12-15')
        expect(tuesday.streak).toBe(2)
        expect(getStreak(tuesday, '2026-12-16')).toBe(2)
        expect(getStreak(tuesday, '2026-12-17')).toBe(0)
        expect(addDay(tuesday, '2026-12-18').streak).toBe(1)
        // over the end of a month
        expect(addDay({ xp: 0, streak: 4, lastDay: '2026-11-30' }, '2026-12-01').streak).toBe(5)
        expect(getDay(new Date(2026, 0, 5))).toBe('2026-01-05')
    })
})
