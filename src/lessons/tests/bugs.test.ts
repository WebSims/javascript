import { describe, expect, it } from 'vitest'
import { runEngine } from '@/lessons/tests/run'
import { getTryState, isCodeLine } from '@/lessons/beats'
import { BUGS, fixProgram, getBugLines, getFixes } from '@/lessons/bugs'
import { LESSONS, UNITS } from '@/lessons/lessons'
import { getBugTexts, getFixVerdict, getMissLine } from '@/lessons/lines'
import { PUZZLES } from '@/lessons/puzzles'
import { BugHunt } from '@/lessons/types'

// What the simulator says about a program once it has run.
const tryProgram = (bug: BugHunt, draft: string) =>
    getTryState({ draft, astError: null, simulatorError: null, isRunning: false, steps: runEngine(draft), stepsCode: draft }, bug.goals)

describe('the bug hunts', () => {
    it('come after the lessons of a unit, each with an id of its own', () => {
        expect(UNITS.map(unit => unit.bug?.id)).toEqual(['bug-values', 'bug-choices', 'bug-flow', 'bug-functions', 'bug-data', 'bug-objects', 'bug-modern', 'bug-deeper'])
        const ids = [...LESSONS, ...PUZZLES, ...BUGS].map(item => item.id)
        expect(new Set(ids).size).toBe(ids.length)
    })
})

describe.each(BUGS)('bug hunt $id', bug => {
    const lines = getBugLines(bug)

    it('is small enough for a phone', () => {
        expect(lines.length).toBeLessThanOrEqual(7)
        expect(Math.max(...lines.map(line => line.length), ...getFixes(bug).map(fix => fix.length))).toBeLessThanOrEqual(36)
    })

    it('runs to its end without an error, and misses a goal', () => {
        const state = tryProgram(bug, bug.code)
        expect(state.status).toBe('not-yet')
    })

    it('has its bug on a line of code that the fix is not on yet', () => {
        expect(isCodeLine(lines[bug.line])).toBe(true)
        expect(lines[bug.line].trim()).not.toBe(bug.fix)
        expect(fixProgram(bug, bug.fix).split('\n')[bug.line]).toBe(lines[bug.line].replace(/\S.*$/, '') + bug.fix)
    })

    it('is fixed by its fix, and by no other line it offers', () => {
        expect(tryProgram(bug, fixProgram(bug, bug.fix))).toEqual({ status: 'reached' })
        const started = performance.now()
        bug.wrong.forEach(fix => expect(tryProgram(bug, fixProgram(bug, fix)).status).not.toBe('reached'))
        expect(performance.now() - started).toBeLessThan(2000)
    })

    // The voice of a bug hunt is recorded, so what a bug hunt can say has to be known ahead.
    it('knows what it says: its story, what it thinks of each line, and how each fix does', () => {
        const texts = getBugTexts(bug)
        expect(texts).toEqual(expect.arrayContaining([bug.story, bug.hint, bug.found, bug.learned]))
        expect(lines.filter((_, line) => texts.includes(getMissLine(line)))).toHaveLength(lines.length - 1)
        expect(texts).not.toContain(getMissLine(bug.line))
        for (const fix of bug.wrong) {
            const verdict = getFixVerdict(fix, tryProgram(bug, fixProgram(bug, fix)))
            expect(verdict).toContain('Not fixed yet.')
            expect(texts).toContain(verdict)
        }
    })

    it('offers its fixes mixed up, each one once', () => {
        const fixes = getFixes(bug)
        expect([...fixes].sort()).toEqual([bug.fix, ...bug.wrong].sort())
        expect(new Set(fixes).size).toBe(fixes.length)
        expect(getFixes(bug)).toEqual(fixes)
    })
})
