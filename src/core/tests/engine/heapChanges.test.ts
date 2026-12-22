import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { listHeapChanges } from '@/core/heapChanges'
import { runEngine } from '@/core/tests/run'

// The engine notes which objects each new heap changed (heapChanges.ts), so a reader of the
// steps looks only at those. The notes must name every object that differs between two steps.

const EXAMPLES_DIR = path.resolve(__dirname, '../../../examples')

const examples: [string, string][] = fs.readdirSync(EXAMPLES_DIR)
    .flatMap(name => fs.readdirSync(path.join(EXAMPLES_DIR, name))
        .filter(file => file.endsWith('.js'))
        .map((file): [string, string] => [name, fs.readFileSync(path.join(EXAMPLES_DIR, name, file), 'utf8')]))

const programs: [string, string][] = [
    ...examples,
    ['a built-in that changes two objects', 'const a = [3, 1, 2]\nconst b = { list: a }\nObject.assign(b, { size: a.push(4) })\na.sort()\nconst [x, ...rest] = a\n'],
    ['a loop whose rounds change an object', 'const counts = {}\nlet i = 0\nwhile (i < 30) {\n  counts[i % 3] = (counts[i % 3] ?? 0) + 1\n  i++\n}\n'],
    ['objects made while the program waits', 'const seen = []\nsetTimeout(() => seen.push({ late: true }), 10)\nPromise.resolve([1]).then(list => seen.push(list))\n'],
]

describe('the objects that changed between two steps', () => {
    it.each(programs)('%s', (_, code) => {
        const steps = runEngine(code)
        for (let index = 1; index < steps.length; index++) {
            const before = steps[index - 1].memorySnapshot.heap
            const { heap } = steps[index].memorySnapshot
            if (heap === before) continue
            const listed = listHeapChanges(heap, before)
            expect(listed, `step ${index}`).not.toBeNull()
            const differing = Object.keys(heap).map(Number).filter(ref => heap[ref] !== before[ref])
            expect([...new Set(listed)].sort((a, b) => a - b), `step ${index}`).toEqual(differing)
        }
        expect(listHeapChanges(steps[0].memorySnapshot.heap, steps[0].memorySnapshot.heap)).toEqual([])
    })

    it('names the one item a push changed', () => {
        const steps = runEngine('const list = [1]\nconst other = { a: 1 }\nlist.push(2)\n')
        const index = steps.findIndex(step => step.nativeCall === 'Array.prototype.push')
        const listed = listHeapChanges(steps[index].memorySnapshot.heap, steps[index - 1].memorySnapshot.heap)
        expect(listed).toHaveLength(1)
        expect(steps[index].memorySnapshot.heap[(listed as number[])[0]]).toMatchObject({ type: 'array' })
    })

    it('says so when it does not know: for a heap the engine did not make, or two heaps far apart', () => {
        const steps = runEngine('const list = []\nfor (let i = 0; i < 40; i++) list.push(i)\n')
        const first = steps[0].memorySnapshot.heap
        const last = steps[steps.length - 1].memorySnapshot.heap
        expect(listHeapChanges({ ...last }, first)).toBeNull()
        expect(listHeapChanges(last, first)).toBeNull()
        expect(listHeapChanges(first, last)).toBeNull()
    })
})
