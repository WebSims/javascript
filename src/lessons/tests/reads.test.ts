import { describe, expect, it } from 'vitest'
import { runEngine } from '@/lessons/tests/run'
import { getTryState } from '@/lessons/beats'
import { BUGS } from '@/lessons/bugs'
import { LESSONS, UNITS } from '@/lessons/lessons'
import { READ_AGAIN_LINE, READ_FIRST_LINE, READ_NEXT_LINE, READ_QUESTION, getReadLead, getReadTexts, getReadVerdict } from '@/lessons/lines'
import { PROJECTS } from '@/lessons/projects'
import { PUZZLES } from '@/lessons/puzzles'
import { READINGS, moveOn } from '@/lessons/reads'

describe('the readings', () => {
    it('come after the lessons of a unit, each with an id of its own', () => {
        expect(UNITS.map(unit => unit.reading?.id)).toEqual(['read-values', 'read-choices', 'read-flow', 'read-functions', 'read-data', 'read-objects', 'read-modern', 'read-deeper'])
        const ids = [...LESSONS, ...READINGS, ...PUZZLES, ...BUGS, ...PROJECTS].map(item => item.id)
        expect(new Set(ids).size).toBe(ids.length)
    })

    it('lead up to the first program, the next ones, and one that is back, each in its own words', () => {
        expect(getReadLead(0, false)).toBe(READ_FIRST_LINE)
        expect(getReadLead(1, false)).toBe(READ_NEXT_LINE)
        expect(getReadLead(3, true)).toBe(READ_AGAIN_LINE)
    })

    it('bring a program that was read wrong back after the others, until all are read right', () => {
        expect(moveOn([0, 1, 2], true)).toEqual([1, 2])
        expect(moveOn([0, 1, 2], false)).toEqual([1, 2, 0])
        expect(moveOn([2], false)).toEqual([2])
        expect(moveOn([2], true)).toEqual([])
    })

    it('show no program that a lesson of its unit has shown', () => {
        UNITS.forEach(unit => {
            const seen = unit.lessons.map(lesson => lesson.code.trim())
            unit.reading?.cards.forEach(card => expect(seen).not.toContain(card.code.trim()))
        })
    })
})

describe.each(READINGS)('reading $id', reading => {
    it('has three programs, none of them twice', () => {
        expect(reading.cards).toHaveLength(3)
        expect(new Set(reading.cards.map(card => card.code)).size).toBe(3)
        // the answers are told apart by their text
        expect(new Set(reading.cards.map(card => card.answer)).size).toBe(3)
    })

    it.each(reading.cards.map((card, index) => ({ card, number: index + 1 })))('program $number is small enough for a phone', ({ card }) => {
        const lines = card.code.trimEnd().split('\n')
        expect(lines.length).toBeLessThanOrEqual(8)
        expect(Math.max(...lines.map(line => line.length))).toBeLessThanOrEqual(36)
        for (const choice of [card.answer, ...card.wrong]) expect(choice.length).toBeLessThanOrEqual(56)
    })

    it.each(reading.cards.map((card, index) => ({ card, number: index + 1 })))('program $number runs to its end and shows what its answer says', ({ card }) => {
        const state = getTryState({ draft: card.code, astError: null, simulatorError: null, isRunning: false, steps: runEngine(card.code), stepsCode: card.code }, card.goals)
        expect(state).toEqual({ status: 'reached' })
        expect(card.goals.length).toBeGreaterThan(0)
    })

    it.each(reading.cards.map((card, index) => ({ card, number: index + 1 })))('program $number has one right answer among three, in plain words', ({ card }) => {
        const choices = [card.answer, ...card.wrong]
        expect(choices).toHaveLength(3)
        expect(new Set(choices).size).toBe(3)
        // an answer is shown as plain text: code marks would show as they are
        for (const choice of choices) expect(choice).not.toMatch(/[`*]/)
        expect(card.why).not.toBe('')
    })

    // The voice of a reading is recorded, so what a reading can say has to be known ahead.
    it('knows what it says: what it asks, what it thinks of each answer, and its ending', () => {
        const texts = getReadTexts(reading)
        expect(texts).toEqual(expect.arrayContaining([READ_QUESTION, READ_FIRST_LINE, READ_NEXT_LINE, READ_AGAIN_LINE, reading.learned]))
        for (const card of reading.cards) {
            expect(getReadVerdict(card, true)).toContain('Right!')
            expect(getReadVerdict(card, false)).toContain('Not quite.')
            expect(texts).toEqual(expect.arrayContaining([getReadVerdict(card, true), getReadVerdict(card, false)]))
        }
    })
})
