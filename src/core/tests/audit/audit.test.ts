import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { Outcome, engineOutcome, nodeOutcome } from '@/core/tests/run'
import { readSnippets } from '@/core/tests/audit/snippets'

// The audit: a few hundred short programs, each run in the engine and in Node. It measures
// how much real JavaScript the engine runs the same way, and lists what differs.
// It is not part of `npm test`: run it with `npm run audit`. The report goes to audit-report.txt
// (not committed), and the last line of the output is the score.

const here = import.meta.dirname

const short = (value: unknown) => {
    const text = JSON.stringify(value, (_, item) => typeof item === 'bigint' ? `${item}n` : item === undefined ? '<undefined>' : typeof item === 'number' && !Number.isFinite(item) ? String(item) : item) ?? 'undefined'
    return text.length > 300 ? `${text.slice(0, 300)}…` : text
}

// Where two outcomes differ first, in a line a person can read.
const describeDifference = (engine: Outcome, node: Outcome): string => {
    if (engine.error !== node.error) return `error: engine ${short(engine.error)}, node ${short(node.error)}`
    const count = Math.max(engine.logs.length, node.logs.length)
    for (let index = 0; index < count; index++) {
        if (short(engine.logs[index]) !== short(node.logs[index])) {
            return `print ${index + 1}: engine ${short(engine.logs[index])}, node ${short(node.logs[index])}`
        }
    }
    return 'same when written out, but not equal (undefined, -0 or NaN)'
}

describe.skipIf(!process.env.AUDIT)('audit: the engine against Node', () => {
    it('runs every snippet in both', () => {
        const snippets = readSnippets()
        const failures: string[] = []
        const scores: Record<string, { passed: number, total: number }> = {}
        for (const { category, code } of snippets) {
            const score = scores[category] ??= { passed: 0, total: 0 }
            score.total++
            let node: Outcome
            try {
                node = nodeOutcome(code)
            } catch (error) {
                failures.push(`[${category}] ${code}\n    Node could not run it: ${error instanceof Error ? error.message : String(error)}`)
                continue
            }
            try {
                const engine = engineOutcome(code)
                expect(engine).toEqual(node)
                score.passed++
            } catch (error) {
                let reason: string
                try {
                    reason = describeDifference(engineOutcome(code), node)
                } catch {
                    reason = `the engine stopped: ${(error instanceof Error ? error.message : String(error)).split('\n')[0]}`
                }
                failures.push(`[${category}] ${code}\n    ${reason}`)
            }
        }
        const passed = Object.values(scores).reduce((sum, score) => sum + score.passed, 0)
        const lines = Object.entries(scores).map(([category, score]) => `${category}: ${score.passed} of ${score.total}`)
        const summary = `Audit: ${passed} of ${snippets.length} snippets run the same as in Node`
        writeFileSync(path.join(here, 'audit-report.txt'), [summary, '', ...lines, '', ...failures, ''].join('\n'))
        console.log([...lines, summary].join('\n'))
    }, 600000)
})
