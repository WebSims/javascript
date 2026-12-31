import { describe, expect, it } from 'vitest'
import { createStepViews, parseCode, runProgram } from '@/core'
import type { StepView } from '@/core/stepViews'
import { MAX_SCROLLS, numberOfMark, toMark } from '@/core/stepViews/scrolls'
import { readFileSync, readdirSync } from 'node:fs'

const run = (code: string) => {
    const views = createStepViews(runProgram(parseCode(code)), code)
    const all = Array.from({ length: views.length }, (_, index) => views.at(index) as StepView)
    return { views, all, last: all[all.length - 1] }
}

const marksOf = (view: StepView) => view.scrolls.map(scroll => scroll.mark)
const cellOf = (view: StepView, name: string) => view.layers[0].memory.find(cell => cell.name === name)

describe('the marks of functions', () => {
    it('gives no two functions the same mark', () => {
        const marks = Array.from({ length: 300 }, (_, index) => [toMark(index), toMark(index, true)]).flat()
        expect(new Set(marks).size).toBe(marks.length)
        expect(toMark(18)).toBe('Ω₂')
    })

    it('knows the number of a mark', () => {
        for (const number of [0, 5, 17, 18, 40, 299]) {
            expect(numberOfMark(toMark(number))).toEqual({ number, isMember: false })
            expect(numberOfMark(toMark(number, true))).toEqual({ number, isMember: true })
        }
    })

    it('marks each function, also two made from the same code', () => {
        const { last } = run('function make() { return () => 1 }\nconst a = make()\nconst b = make()')
        expect(new Set(marksOf(last)).size).toBe(3)
        expect(cellOf(last, 'a')?.mark).not.toBe(cellOf(last, 'b')?.mark)
    })

    it('shows one mark for two names of one function', () => {
        const { last } = run('const a = () => 1\nconst b = a')
        expect(last.scrolls).toHaveLength(1)
        expect(cellOf(last, 'a')?.mark).toBe(last.scrolls[0].mark)
        expect(cellOf(last, 'b')?.mark).toBe(last.scrolls[0].mark)
    })

    it('leaves the functions of JavaScript itself without a mark or a scroll', () => {
        const { last } = run('const top = Math.max\nconst say = console.log')
        expect(last.scrolls).toEqual([])
        expect(cellOf(last, 'top')).toMatchObject({ type: 'function' })
        expect(cellOf(last, 'top')?.mark).toBeUndefined()
    })
})

describe('the scrolls', () => {
    it('is only the scroll of the main program before the run starts', () => {
        const { views, all } = run('let a = 1')
        expect(all[0].layers[0].isScroll).toBe(true)
        // its card opens at the next step, with its scope
        expect([...views.tree.calls.values()][0].firstStep).toBe(1)
        expect(all[0].layers[0].memory).toEqual([])
        expect(all.slice(1).some(view => view.layers.some(layer => layer.isScroll))).toBe(false)
    })

    it('holds the code and the name of a function from the step that makes it', () => {
        const code = 'function double(n) {\n  return n * 2\n}\nconst half = n => n / 2'
        const { all, last } = run(code)
        expect(all[1].scrolls).toEqual([])
        expect(all[2].scrolls.map(scroll => scroll.name)).toEqual(['double'])
        expect(last.scrolls.map(scroll => [scroll.name, code.slice(...scroll.range)])).toEqual([
            ['double', 'function double(n) {\n  return n * 2\n}'],
            ['half', 'n => n / 2'],
        ])
    })

    it('names the function that a call step plays, one step before its card opens', () => {
        const { all, last } = run('function double(n) { return n * 2 }\ndouble(1)')
        const index = all.findIndex(view => view.calling)
        expect(all[index].calling).toEqual({ ref: last.scrolls[0].ref, mark: last.scrolls[0].mark, layerId: 0 })
        expect(all[index].layers).toHaveLength(1)
        expect(all[index + 1].layers[1].fn?.ref).toBe(last.scrolls[0].ref)
        expect(all[index + 1].calling).toBeNull()
    })

    it('brings the scroll of a method when a step calls it, before its card opens', () => {
        const { all } = run('class Dog { bark() { return "wuf" } }\nconst rex = new Dog()\nrex.bark()')
        const index = all.findIndex(view => view.calling && view.scrolls.some(scroll => scroll.name === 'bark'))
        expect(index).toBeGreaterThan(0)
        expect(all[index].scrolls.map(scroll => scroll.ref)).toContain(all[index].calling?.ref)
        expect(all[index + 1].layers[1].fn?.ref).toBe(all[index].calling?.ref)
    })

    it('says on the card of a call which scroll it runs', () => {
        const { all, last } = run('function double(n) { return n * 2 }\ndouble(1)\ndouble(2)')
        const calls = all.flatMap(view => view.layers.slice(1))
        expect(calls.length).toBeGreaterThan(0)
        expect(calls.every(layer => layer.fn?.mark === last.scrolls[0].mark)).toBe(true)
    })

    it('shows a class as one scroll, and a method once something links to it', () => {
        const { all, last } = run('class Dog { bark() { return "wuf" } }\nconst rex = new Dog()\nconst bark = rex.bark')
        expect(all[all.length - 3].scrolls.map(scroll => [scroll.type, scroll.name])).toEqual([['class', 'Dog']])
        expect(last.scrolls.map(scroll => scroll.name)).toEqual(['Dog', 'bark'])
        expect(cellOf(last, 'bark')?.mark).toBe(last.scrolls[1].mark)
    })

    it('counts the functions past the most it draws, and keeps the newest', () => {
        const { last } = run('const list = []\nfor (let i = 0; i < 9; i++) list.push(() => i)')
        expect(last.scrolls).toHaveLength(MAX_SCROLLS + 1)
        expect(last.scrolls[MAX_SCROLLS].more).toBe(9 - MAX_SCROLLS)
    })
})

describe('a function nothing links to', () => {
    it('fades for one step and is gone at the next', () => {
        const { all } = run('let greet = () => 1\ngreet = null\nlet x = 1')
        const index = all.findIndex(view => view.scrolls.some(scroll => scroll.isLoose))
        expect(all[index].scrolls[0].isCut).toBe(true)
        expect(all[index].sentence).toContain('Nothing links to this function any more')
        expect(all[index + 1].scrolls).toEqual([])
    })

    it('stays while a call of it runs', () => {
        const { all } = run('let go = () => {\n  go = null\n  return 1\n}\ngo()\nlet x = 1')
        const running = all.filter(view => view.layers.length > 1)
        expect(running.every(view => view.scrolls.length === 1 && !view.scrolls[0].isLoose)).toBe(true)
        expect(all[all.length - 1].scrolls).toEqual([])
    })
})

it('shows no mark without its scroll, in every example', { timeout: 60000 }, () => {
    const files = readdirSync('src/examples').flatMap(id => readdirSync(`src/examples/${id}`).filter(file => file.endsWith('.js')).map(file => `src/examples/${id}/${file}`))
    for (const file of files) {
        const { all } = run(readFileSync(file, 'utf8'))
        for (const view of all.slice(0, 400)) {
            if (view.scrolls.some(scroll => scroll.more)) continue
            const refs = new Set(view.scrolls.map(scroll => scroll.ref))
            const values = [...view.layers.flatMap(layer => [...layer.memory, ...layer.subs]), ...view.objects.flatMap(object => object.entries)]
            for (const value of values) if (value.mark) expect(refs.has(value.ref as number), `${file}, step ${view.index}`).toBe(true)
        }
    }
})
