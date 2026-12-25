import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseCode, runProgram } from '@/core'
import { countCrowd } from '@/core/stepViews/crowd'
import { createStepViews } from '@/core/stepViews'
import { ExecStep } from '@/core/types'
import { runEngine } from '@/core/tests/run'
import { readSnippets } from '@/core/tests/audit/snippets'

const viewsOf = (code: string) => createStepViews(runEngine(code), code)

// Every object that is `ends[ref]` steps in is loose from there on.
const looseFrom = (ends: Record<number, number>) => (index: number) =>
    new Set(Object.entries(ends).filter(([, end]) => index >= end).map(([ref]) => Number(ref)))

describe('how many objects a run has at once', () => {
    it('counts them all while none leaves', () => {
        expect(viewsOf('const a = {}\nconst b = [1]\nconst c = { a }\n').getCrowd().peak).toBe(3)
    })

    it('is nothing in a run without objects', () => {
        expect(viewsOf('let n = 1\n').getCrowd()).toEqual({ peak: 0, slots: new Map() })
    })

    it('is small for a run that makes one object after another', () => {
        const crowd = viewsOf('let last = null\nfor (let i = 0; i < 30; i++) {\n  last = { i }\n}\n').getCrowd()
        expect(crowd.slots.size).toBe(30)
        expect(crowd.peak).toBeLessThanOrEqual(4)
    })

    it('is still small when that run is long', () => {
        const crowd = viewsOf('let t = 0\nfor (let i = 0; i < 900; i++) {\n  const box = { i }\n  t += box.i\n}\n').getCrowd()
        expect(crowd.slots.size).toBe(900)
        expect(crowd.peak).toBeLessThanOrEqual(8)
    })

    it('is big for a run that keeps them', () => {
        expect(viewsOf('const list = []\nfor (let i = 0; i < 30; i++) {\n  list.push({ i })\n}\n').getCrowd().peak).toBe(31)
    })
})

describe('the number of an object', () => {
    it('comes back late: not while the objects made since then are few', () => {
        const births = Array.from({ length: 6 }, (_, ref) => ({ ref, step: ref * 10 }))
        const ends = Object.fromEntries(births.map(({ ref, step }) => [ref, step + 5]))
        const { slots, peak } = countCrowd(births, 100, looseFrom(ends), 4)
        expect(peak).toBe(1)
        expect([...slots.values()]).toEqual([0, 1, 2, 3, 0, 1])
    })

    it('is not given away while its object is there', () => {
        const births = Array.from({ length: 6 }, (_, ref) => ({ ref, step: ref * 10 }))
        const { slots } = countCrowd(births, 100, looseFrom({ 1: 12, 2: 22, 3: 32, 4: 42, 5: 52 }), 2)
        expect([...slots].filter(([, slot]) => slot === slots.get(0)).map(([ref]) => ref)).toEqual([0])
    })

    it('is never shared by two objects that are there together, in every program the project has', () => {
        const examples = readdirSync('src/examples').flatMap(name => readdirSync(`src/examples/${name}`).filter(file => file.endsWith('.js')).map(file => readFileSync(`src/examples/${name}/${file}`, 'utf8')))
        let crowded = 0
        for (const code of [...examples, ...readSnippets().map(item => item.code)]) {
            let steps: ExecStep[]
            try {
                steps = runProgram(parseCode(code))
            } catch {
                continue
            }
            if (steps.length > 3000) continue
            const views = createStepViews(steps, code)
            const { slots, peak } = views.getCrowd()
            if (slots.size < 9) continue
            crowded++
            for (let index = 0; index < views.length; index++) {
                const refs = views.at(index)?.objects.filter(object => object.more === undefined && object.ref >= 0).map(object => object.ref) ?? []
                expect(refs.filter(ref => !slots.has(ref)), code).toEqual([])
                expect(new Set(refs.map(ref => slots.get(ref))).size, `step ${index} of ${code}`).toBe(refs.length)
            }
            expect(peak).toBeLessThanOrEqual(slots.size)
        }
        expect(crowded).toBeGreaterThan(10)
    }, 60_000)
})
