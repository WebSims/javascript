import { describe, expect, it } from 'vitest'
import { EXAMPLES_CONFIG } from '@/configs/examples'
import { NEXT_TOPICS, READ_ON } from '@/lessons/next'

describe('what comes after the path', () => {
    it('points at examples of the menu that are there', () => {
        const active = EXAMPLES_CONFIG.filter(example => example.active).map(example => example.id)
        for (const topic of NEXT_TOPICS) expect(active, topic.exampleId).toContain(topic.exampleId)
        expect(new Set(NEXT_TOPICS.map(topic => topic.exampleId)).size).toBe(NEXT_TOPICS.length)
        expect(NEXT_TOPICS.length).toBeGreaterThanOrEqual(5)
    })

    it('says in one or two short sentences why each topic is next', () => {
        for (const topic of NEXT_TOPICS) {
            expect(topic.why, topic.title).toMatch(/\.$/)
            expect(topic.why.length, topic.title).toBeLessThanOrEqual(100)
            expect((topic.why.match(/`/g) ?? []).length % 2, topic.title).toBe(0)
        }
    })

    it('sends readers on to pages with a safe address', () => {
        for (const book of READ_ON) expect(book.url).toMatch(/^https:\/\//)
        expect(new Set(READ_ON.map(book => book.url)).size).toBe(READ_ON.length)
    })
})
