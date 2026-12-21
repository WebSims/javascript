import { describe, expect, it } from 'vitest'
import { LESSONS } from '@/lessons/lessons'
import { Progress } from '@/lessons/progress'
import { REVIEW_ITEMS, Review, SESSION_SIZE, WAITS, addDays, countReady, getQuestionKey, grade, isReady, pickSession } from '@/lessons/review'

const TODAY = '2026-12-21'
const DONE = { done: true, sharp: false, turn: false }

const [first, second, third] = REVIEW_ITEMS

describe('practice', () => {
    it('knows every question of the path by a key of its own', () => {
        const questions = LESSONS.flatMap(lesson => lesson.beats.filter(beat => beat.question))
        expect(REVIEW_ITEMS).toHaveLength(questions.length)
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
        const ready = REVIEW_ITEMS.filter(item => item.lesson.id === 'variables' || item.lesson.id === 'math')
        expect(countReady({}, progress, TODAY)).toBe(ready.length)
        const session = pickSession({}, progress, TODAY)
        expect(session).toHaveLength(Math.min(SESSION_SIZE, ready.length))
        expect(session.slice(0, 2).map(item => item.lesson.id)).toEqual(['variables', 'math'])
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
