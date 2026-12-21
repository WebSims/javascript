import { describe, expect, it } from 'vitest'
import { parseCode, runProgram } from '@/core'
import { createStepViews } from '@/core/stepViews'
import { ExecStep } from '@/core/types'
import { readSnippets } from '@/core/tests/audit/snippets'

// Every program of the audit that the engine can run must also be shown: the view of each of
// its steps is built here. The audit's programs use far more of JavaScript than the examples
// do, so a step the views cannot read shows up here first.

describe('the views of the audit programs', () => {
    it('builds the view of every step', () => {
        const failures: string[] = []
        let shown = 0
        for (const { code } of readSnippets()) {
            let steps: ExecStep[]
            try {
                steps = runProgram(parseCode(code))
            } catch {
                // What the engine cannot run yet is the audit's own business.
                continue
            }
            try {
                const views = createStepViews(steps, code)
                for (let index = 0; index < steps.length; index++) {
                    if (!views.at(index)?.sentence) throw new Error(`step ${index} has no sentence`)
                }
                shown++
            } catch (error) {
                failures.push(`${code}\n    ${error instanceof Error ? error.message : String(error)}`)
            }
        }
        expect(failures).toEqual([])
        expect(shown).toBeGreaterThan(300)
    }, 120000)
})
