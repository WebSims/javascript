import { describe, expect, it } from 'vitest'
import { parseCode, runProgram } from '@/core'
import { getExampleById } from '@/configs/examples'
import { FIRST_EXAMPLES, STARTER_CODE, STARTER_FILE, getStarterFiles } from '@/configs/starter'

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
