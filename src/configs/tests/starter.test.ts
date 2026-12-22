import { describe, expect, it } from 'vitest'
import { parseCode, runProgram } from '@/core'
import { getExampleById } from '@/configs/examples'
import { FIRST_EXAMPLES, STARTER_CHANGE, STARTER_CODE, STARTER_FILE, getStarterFiles } from '@/configs/starter'

describe('starter program', () => {
    it('runs to its end in a few steps', () => {
        const steps = runProgram(parseCode(STARTER_CODE))
        expect(steps.length).toBeGreaterThan(10)
        expect(steps.length).toBeLessThan(80)
    })

    it('gives the same answer as JavaScript', () => {
        const jam = new Function(`${STARTER_CODE}; return jam`)()
        expect(jam).toBe(10)
    })

    it('asks for a first change that is there to make, and that changes the answer', () => {
        const { from, to, line, column, name } = STARTER_CHANGE
        const lines = STARTER_CODE.split('\n')
        // the note says "the 3 on line 1": that line holds it once, where the caret is put
        expect(lines[line - 1].split(from)).toHaveLength(2)
        expect(lines[line - 1].slice(column - 1, column - 1 + from.length)).toBe(from)
        lines[line - 1] = lines[line - 1].replace(from, to)
        const changed = lines.join('\n')
        const before = new Function(`${STARTER_CODE}; return ${name}`)() as unknown
        const after = new Function(`${changed}; return ${name}`)() as unknown
        expect(after).toBe(24)
        expect(after).not.toBe(before)
        // and the simulator runs the changed program to its end
        expect(runProgram(parseCode(changed)).length).toBeGreaterThan(10)
    })

    it('is the main file of the editor', () => {
        expect(getStarterFiles()).toEqual({ [STARTER_FILE]: STARTER_CODE })
        expect(STARTER_FILE).toContain('main.js')
    })

    it('offers examples that are in the menu', () => {
        for (const id of FIRST_EXAMPLES) {
            expect(getExampleById(id)?.active, id).toBe(true)
        }
    })
})
