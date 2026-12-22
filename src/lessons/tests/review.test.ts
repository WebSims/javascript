import { describe, expect, it } from 'vitest'
import { getReadQuestion } from '@/lessons/lines'
import { LESSONS, UNITS } from '@/lessons/lessons'
import { Progress } from '@/lessons/progress'
import { REVIEW_ITEMS, Review, ReviewItem, SESSION_SIZE, WAITS, addDays, countReady, getQuestionKey, getReadKey, grade, isReady, pickSession } from '@/lessons/review'
import { shuffle } from '@/lessons/shuffle'

const TODAY = '2026-12-21'
const DONE = { done: true, sharp: false, turn: false }

const [first, second, third] = REVIEW_ITEMS

// the lesson or the reading an item is from
const getSource = (item: ReviewItem) => item.kind === 'read' ? item.reading.id : item.lesson.id

describe('practice', () => {
    it('knows every question of the path by a key of its own', () => {
        const questions = LESSONS.flatMap(lesson => lesson.beats.filter(beat => beat.question))
        const programs = UNITS.flatMap(unit => unit.reading?.cards ?? [])
        expect(REVIEW_ITEMS).toHaveLength(questions.length + programs.length)
        expect(new Set(REVIEW_ITEMS.map(item => item.key)).size).toBe(REVIEW_ITEMS.length)
        expect(getQuestionKey('loops', 'end')).toBe('loops/end')
        expect(getQuestionKey('loops', { on: 'total = total + 1' })).toBe('loops/total = total + 1/executing/1')
        expect(getQuestionKey('loops', { on: 'i++', step: 'executed', visit: 2 })).toBe('loops/i++/executed/2')
    })

    it('counts days over the end of a month and a year', () => {
        expect(addDays('2026-12-21', 0)).toBe('2026-12-21')
        expect(addDays('2026-12-21', 16)).toBe('2027-01-06')
        expect(addDays('2026-02-27', 3)).toBe('2026-03-02')
    })

    it('lets a right answer wait longer every time, up to the last box', () => {
        let review: Review = {}
        let day = TODAY
        WAITS.slice(1).forEach((wait, index) => {
            review = grade(review, first.key, true, day)
            expect(review[first.key]).toEqual({ box: index + 1, due: addDays(day, wait) })
            day = review[first.key].due
        })
        review = grade(review, first.key, true, day)
        expect(review[first.key].box).toBe(WAITS.length - 1)
    })

    it('asks a wrong answer again on the same day', () => {
        const review = grade({ [first.key]: { box: 4, due: TODAY } }, first.key, false, TODAY)
        expect(review[first.key]).toEqual({ box: 0, due: TODAY })
        expect(isReady(review, first.key, TODAY)).toBe(true)
    })

    it('leaves a question that is not due where it is when the answer is right', () => {
        const review: Review = { [first.key]: { box: 2, due: addDays(TODAY, 2) } }
        expect(isReady(review, first.key, TODAY)).toBe(false)
        expect(grade(review, first.key, true, TODAY)).toBe(review)
        expect(grade(review, first.key, false, TODAY)[first.key]).toEqual({ box: 0, due: TODAY })
    })

    it('has nothing to ask before a question was answered or a lesson was finished', () => {
        expect(pickSession({}, {}, TODAY)).toEqual([])
        expect(countReady({}, {}, TODAY)).toBe(0)
    })

    it('asks what is due first: the lowest box, then the oldest', () => {
        const review: Review = {
            [first.key]: { box: 3, due: addDays(TODAY, -5) },
            [second.key]: { box: 0, due: TODAY },
            [third.key]: { box: 0, due: addDays(TODAY, -1) },
        }
        expect(pickSession(review, {}, TODAY).map(item => item.key)).toEqual([third.key, second.key, first.key])
        expect(countReady(review, {}, TODAY)).toBe(3)
    })

    it('asks the questions of finished lessons that were never answered, one of every lesson first', () => {
        const progress: Progress = { variables: DONE, math: DONE }
        const ready = REVIEW_ITEMS.filter(item => getSource(item) === 'variables' || getSource(item) === 'math')
        expect(countReady({}, progress, TODAY)).toBe(ready.length)
        const session = pickSession({}, progress, TODAY)
        expect(session).toHaveLength(Math.min(SESSION_SIZE, ready.length))
        expect(session.slice(0, 2).map(getSource)).toEqual(['variables', 'math'])
    })

    it('asks the programs of a reading after the questions of its unit', () => {
        const sources = [...new Set(REVIEW_ITEMS.map(getSource))]
        const [unit] = UNITS
        expect(sources.slice(0, unit.lessons.length + 2)).toEqual([...unit.lessons.map(lesson => lesson.id), 'read-values', UNITS[1].lessons[0].id])
        expect(getReadKey('read-values', 1)).toBe('read-values/1')
        expect(REVIEW_ITEMS.filter(item => item.kind === 'read').map(item => item.key)).toContain('read-values/1')
    })

    it('brings a program that was read wrong back at once, and one of a finished reading later', () => {
        const key = getReadKey('read-flow', 2)
        const missed = grade({}, key, false, TODAY)
        expect(pickSession(missed, {}, TODAY).map(item => item.key)).toEqual([key])
        const known = grade({}, key, true, TODAY)
        expect(countReady(known, {}, TODAY)).toBe(0)
        expect(countReady(known, {}, addDays(TODAY, 1))).toBe(1)
        // a reading that was finished before its programs were kept: all of them are new
        expect(pickSession({}, { 'read-flow': DONE }, TODAY).map(item => item.key)).toEqual([0, 1, 2].map(index => getReadKey('read-flow', index)))
    })

    it('asks a program of a reading with its answers in another order than the reading', () => {
        for (const card of UNITS.flatMap(unit => unit.reading?.cards ?? [])) {
            const question = getReadQuestion(card)
            expect([...question.choices].sort()).toEqual([card.answer, ...card.wrong].sort())
            // useReadRun shows a program for the first time in this order
            expect(question.choices).not.toEqual(shuffle([card.answer, ...card.wrong], card.code.length))
            expect(question.answer).toBe(card.answer)
            expect(question.why).toBe(card.why)
        }
    })

    it('asks only what is ready, and the next ones to come due when nothing is', () => {
        const review: Review = {
            [first.key]: { box: 2, due: addDays(TODAY, 3) },
            [second.key]: { box: 1, due: addDays(TODAY, 1) },
            [third.key]: { box: 0, due: TODAY },
        }
        expect(pickSession(review, {}, TODAY).map(item => item.key)).toEqual([third.key])
        expect(countReady(review, {}, TODAY)).toBe(1)
        const later = { ...review, [third.key]: { box: 1, due: addDays(TODAY, 2) } }
        expect(countReady(later, {}, TODAY)).toBe(0)
        expect(pickSession(later, {}, TODAY).map(item => item.key)).toEqual([second.key, third.key, first.key])
        expect(pickSession(later, {}, TODAY, 2)).toHaveLength(2)
    })
})
