import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { CATEGORY_TITLES, EXAMPLES_CONFIG, examplesCategories, getExampleGroups, getExamplePath } from '@/configs/examples'

const EXAMPLES_DIR = path.resolve(__dirname, '../../examples')

describe('the examples menu', () => {
    it('lists every example that has code, once', () => {
        const folders = fs.readdirSync(EXAMPLES_DIR).sort()
        const ids = EXAMPLES_CONFIG.map(example => example.id).sort()
        expect(ids).toEqual(folders)
    })

    it('shows every example in one group, with a title for the group', () => {
        const groups = getExampleGroups()
        expect(groups.map(group => group.category)).toEqual([...examplesCategories])
        expect(groups.flatMap(group => group.examples)).toHaveLength(EXAMPLES_CONFIG.length)
        for (const group of groups) {
            expect(group.title).toBe(CATEGORY_TITLES[group.category])
            expect(group.examples.length, group.title).toBeGreaterThan(0)
        }
    })

    it('starts with an example a beginner can read', () => {
        const first = getExampleGroups()[0].examples[0]
        expect(first.active).toBe(true)
        const code = fs.readFileSync(path.join(EXAMPLES_DIR, first.id, 'main.js'), 'utf8')
        expect(code).not.toMatch(/function|class|=>/)
    })

    it('has every example turned on', () => {
        expect(EXAMPLES_CONFIG.filter(example => !example.active).map(example => example.id)).toEqual([])
    })

    it('opens an example in the view the learner is in', () => {
        expect(getExamplePath('for-loop', false)).toEqual({ pathname: '/examples/for-loop', search: '' })
        expect(getExamplePath('for-loop', true)).toEqual({ pathname: '/examples/for-loop', search: '?mode=run' })
    })
})
