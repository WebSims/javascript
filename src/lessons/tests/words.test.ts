import { describe, expect, it } from 'vitest'
import { LESSONS } from '@/lessons/lessons'
import { ALL_WORDS, WORDS, findWords, getWords } from '@/lessons/words'

describe('the words programmers use', () => {
    it('gives every lesson two to four words, and no word to a lesson that is not there', () => {
        for (const lesson of LESSONS) {
            expect(getWords(lesson.id).length, lesson.id).toBeGreaterThanOrEqual(2)
            expect(getWords(lesson.id).length, lesson.id).toBeLessThanOrEqual(4)
        }
        expect(Object.keys(WORDS).sort()).toEqual(LESSONS.map(lesson => lesson.id).sort())
        expect(getWords('nope')).toEqual([])
    })

    it('teaches a word once, with the first lesson that shows it', () => {
        const names = ALL_WORDS.map(word => word.name.toLowerCase())
        expect(new Set(names).size).toBe(names.length)
        expect(ALL_WORDS[0]).toMatchObject({ name: 'variable', lessonNumber: 1 })
        expect(ALL_WORDS.map(word => word.lessonNumber)).toEqual([...ALL_WORDS.map(word => word.lessonNumber)].sort((first, second) => first - second))
    })

    it('says what each word means in one or two short sentences', () => {
        for (const word of ALL_WORDS) {
            expect(word.means, word.name).toMatch(/[.?]$/)
            expect(word.means.length, word.name).toBeLessThanOrEqual(110)
            // code marks come in pairs
            expect((word.means.match(/`/g) ?? []).length % 2, word.name).toBe(0)
        }
    })

    it('has the words a beginner meets first in books and error messages', () => {
        const names = ALL_WORDS.map(word => word.name)
        expect(names).toEqual(expect.arrayContaining(['variable', 'string', 'boolean', 'function', 'parameter', 'argument', 'array', 'index', 'object', 'property', 'undefined', 'callback']))
    })

    it('finds words by their name first, then by what they mean', () => {
        expect(findWords('')).toBe(ALL_WORDS)
        expect(findWords('  ')).toBe(ALL_WORDS)
        expect(findWords('ARG').map(word => word.name)).toEqual(['argument'])
        // "call" starts two names, is inside others, and is in the meaning of more
        const calls = findWords('call').map(word => word.name)
        expect(calls.slice(0, 2)).toEqual(['call', 'call stack'])
        expect(calls).toContain('callback')
        expect(calls).toContain('recursive call')
        expect(calls).toContain('parameter')
        expect(calls.indexOf('recursive call')).toBeLessThan(calls.indexOf('parameter'))
        expect(findWords('zzz')).toEqual([])
    })
})
