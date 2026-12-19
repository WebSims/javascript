import { it } from 'vitest'
import { runEngine } from '@/core/tests/run'
import fs from 'node:fs'
it('try', () => {
    const code = fs.readFileSync('/tmp/try.js', 'utf8')
    const steps = runEngine(code)
    const out: string[] = []
    for (const step of steps) {
        const { heap } = step.memorySnapshot
        for (const entry of step.consoleAdded ?? []) out.push(entry.type + ': ' + entry.values.map(v => v.type === 'primitive' ? String(v.value) : JSON.stringify(heap[v.ref].properties)).join(' '))
    }
    process.stderr.write(`STEPS ${steps.length}\n${out.join('\n')}\n`)
})
