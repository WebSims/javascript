import { describe, expect, it } from 'vitest'
import { parseCode, runProgram } from '@/core'
import { runEngine } from '@/core/tests/run'
import { ExecStep } from '@/core/types'
import { getTryState } from '@/lessons/beats'
import { LESSONS, UNITS } from '@/lessons/lessons'
import { getPuzzleTexts, getPuzzleVerdict } from '@/lessons/lines'
import { PUZZLES, buildProgram, getPuzzle, getStartOrder, moveLine } from '@/lessons/puzzles'
import { Puzzle } from '@/lessons/types'

// What the simulator says about a program once it has run.
// `run` is the engine: `runEngine` also checks the memory of every step, which takes long for a
// program with a thousand calls.
const tryProgram = (puzzle: Puzzle, order: number[], run: (code: string) => ExecStep[] = runEngine) => {
    const draft = buildProgram(puzzle, order)
    try {
        return getTryState({ draft, astError: null, simulatorError: null, isRunning: false, steps: run(draft), stepsCode: draft }, puzzle.goals)
    } catch {
        // the lines don't make code in this order
        return { status: 'broken' as const, message: '' }
    }
}

describe('the puzzles', () => {
    it('come after the lessons of a unit, each with an id of its own', () => {
        expect(UNITS.map(unit => unit.puzzle?.id)).toEqual(['puzzle-values', 'puzzle-choices', 'puzzle-flow', 'puzzle-functions', 'puzzle-data', 'puzzle-objects', 'puzzle-modern', 'puzzle-deeper'])
        const ids = [...LESSONS.map(lesson => lesson.id), ...PUZZLES.map(puzzle => puzzle.id)]
        expect(new Set(ids).size).toBe(ids.length)
        expect(getPuzzle('puzzle-flow')?.title).toBe('Five days of coins')
        expect(getPuzzle('variables')).toBeUndefined()
    })

    it('moves a line to another place', () => {
        expect(moveLine([0, 1, 2, 3], 0, 2)).toEqual([1, 2, 0, 3])
        expect(moveLine([0, 1, 2, 3], 3, 0)).toEqual([3, 0, 1, 2])
        expect(moveLine([0, 1, 2, 3], 1, 1)).toEqual([0, 1, 2, 3])
    })
})

describe.each(PUZZLES)('puzzle $id', puzzle => {
    const solved = puzzle.lines.map((_, index) => index)

    it('is small enough for a phone', () => {
        expect(puzzle.lines.length).toBeLessThanOrEqual(7)
        expect(Math.max(...puzzle.lines.map(line => line.length))).toBeLessThanOrEqual(36)
    })

    it('reaches its goals with the lines in order', () => {
        expect(tryProgram(puzzle, solved)).toEqual({ status: 'reached' })
    })

    it('starts mixed up: with every line, and not solved', () => {
        const start = getStartOrder(puzzle)
        expect([...start].sort()).toEqual(solved)
        expect(start).not.toEqual(solved)
        expect(tryProgram(puzzle, start).status).not.toBe('reached')
        expect(getStartOrder(puzzle)).toEqual(start)
    })

    // The voice of a puzzle is recorded, so what a puzzle can say has to be known ahead.
    it('knows what it says: its task, its ending, and how the lines do as they start', () => {
        const texts = getPuzzleTexts(puzzle)
        expect(texts).toEqual(expect.arrayContaining([puzzle.task, puzzle.hint, puzzle.learned]))
        const state = tryProgram(puzzle, getStartOrder(puzzle))
        const isUnreadable = state.status === 'broken' && state.message === ''
        expect(texts).toContain(getPuzzleVerdict(state, isUnreadable))
        expect(getPuzzleVerdict({ status: 'reached' }, false)).toBe('')
    })

    // Moving one line gives a program that runs in a blink, right or wrong: none goes round
    // without end. (A function that calls itself without end is stopped by the engine after a
    // thousand calls.) And most of these programs are wrong, so the order is what the puzzle asks.
    it('has goals that the order of the lines decides', () => {
        const orders = solved.flatMap(from => solved.map(to => moveLine(solved, from, to)))
        const started = performance.now()
        const reached = orders.filter(order => tryProgram(puzzle, order, code => runProgram(parseCode(code))).status === 'reached')
        expect(performance.now() - started).toBeLessThan(4000)
        expect(reached.length).toBeLessThan(orders.length / 2)
    })
})
