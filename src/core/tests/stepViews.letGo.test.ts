import { readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parseCode, runProgram } from '@/core'
import { StepView, buildStepViews, createStepViews } from '@/core/stepViews'
import { findLoose, noteUses } from '@/core/stepViews/loose'
import { ExecStep } from '@/core/types'
import { runEngine } from '@/core/tests/run'
import { readSnippets } from '@/core/tests/audit/snippets'

// An object that nothing links to any more is of no use to the program: JavaScript throws it
// away. Its card fades at the step that takes the last link, and is gone at the next step.

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)

// What the objects column shows at the step whose sentence starts with `start`, and one step
// later: each object as its first value, with a * when nothing links to it any more.
const columnAt = (code: string, start: string) => {
    const views = viewsOf(code)
    const index = views.findIndex(view => view.sentence.startsWith(start))
    if (index < 0) throw new Error(`no step says "${start}"`)
    const show = (at: number) => views[at]?.objects.map(object => `${object.entries[0]?.text ?? object.type}${object.isLoose ? '*' : ''}`)
    return { now: show(index), next: show(index + 1), later: show(index + 2), sentence: views[index].sentence }
}

describe('an object that loses its last link', () => {
    const CODE = 'let cat = { name: "Tom" }\nlet other = cat\ncat = { name: "Kit" }\nother = null\nconst n = 1\n'

    it('stays while another name links to it', () => {
        const { now, next, sentence } = columnAt(CODE, 'cat now holds a link to { name: "Kit" }')
        expect(now).toEqual(['"Tom"', '"Kit"'])
        expect(next).toEqual(['"Tom"', '"Kit"'])
        expect(sentence).toBe('cat now holds a link to { name: "Kit" }.')
    })

    it('fades at the step that takes the last link, and the sentence says why', () => {
        const { now, sentence } = columnAt(CODE, 'other now holds null')
        expect(now).toEqual(['"Tom"*', '"Kit"'])
        expect(sentence).toBe('other now holds null. Nothing links to { name: "Tom" } any more: JavaScript throws it away.')
    })

    it('is gone at the next step', () => {
        expect(columnAt(CODE, 'other now holds null').next).toEqual(['"Kit"'])
        const views = viewsOf(CODE)
        expect(views[views.length - 1].objects.map(object => object.entries[0].text)).toEqual(['"Kit"'])
    })

    it('goes with a property that is given another value', () => {
        const { now, next, sentence } = columnAt('const cat = { toy: { name: "ball" } }\ncat.toy = null\nconst n = 1\n', 'cat.toy now holds null')
        expect(now).toEqual(['"ball"*', 'null'])
        expect(next).toEqual(['null'])
        expect(sentence).toBe('cat.toy now holds null. Nothing links to { name: "ball" } any more: JavaScript throws it away.')
    })

    it('takes along what only it linked to', () => {
        const { now, next } = columnAt('let list = [{ id: 1 }, { id: 2 }]\nlist = null\nconst n = 1\n', 'list now holds null')
        expect(now).toEqual(['1*', '2*', 'object*'])
        expect(next).toEqual([])
    })

    it('leaves an object that the gone one shared with a name', () => {
        const { next } = columnAt('const cat = { name: "Tom" }\nlet pets = [cat]\npets = null\nconst n = 1\n', 'pets now holds null')
        expect(next).toEqual(['"Tom"'])
    })

    it('does not name an object too long to say', () => {
        const { sentence } = columnAt('let user = { name: "Anastasia", city: "Lisbon", job: "teacher" }\nuser = null\n', 'user now holds null')
        expect(sentence).toBe('user now holds null. Nothing links to this object any more: JavaScript throws it away.')
    })
})

describe('an object that is no longer needed', () => {
    it('goes when the call that made it is over, without a word', () => {
        const code = 'function count() {\n  const temp = [1, 2]\n  return temp.length\n}\nconst size = count()\nconst n = 1\n'
        // The card that closes still shows temp with its link, so the array stays for that step.
        const { now, next, later, sentence } = columnAt(code, 'The count() card is finished')
        expect(now).toEqual(['1'])
        expect(next).toEqual(['1*'])
        expect(later).toEqual([])
        expect(sentence).toBe('The count() card is finished. Its answer, 2, goes back to the main program.')
    })

    it('stays when the call gives it back', () => {
        const code = 'function make() {\n  const temp = [1, 2]\n  return temp\n}\nconst list = make()\nconst n = 1\n'
        const views = viewsOf(code)
        expect(views.every(view => view.objects.every(object => !object.isLoose))).toBe(true)
        expect(views[views.length - 1].objects).toHaveLength(1)
    })

    it('goes when it was only written to be used once', () => {
        const code = 'console.log([3, 4].length)\nconst n = 1\n'
        // It stays while its line runs. When the next line starts, it goes.
        expect(columnAt(code, 'A new array is made').now).toEqual(['3'])
        expect(columnAt(code, 'Print 2').now).toEqual(['3'])
        expect(columnAt(code, 'Next: put 1 in n').now).toEqual(['3*'])
        expect(columnAt(code, 'Next: put 1 in n').next).toEqual([])
    })

    it('fades at the end when the last line was the only one to use it', () => {
        const { now, sentence } = columnAt('const n = 1\nconsole.log([3, 4].length)\n', 'Done!')
        expect(now).toEqual(['3*'])
        expect(sentence).not.toContain('Nothing links')
    })

    it('goes one step after pop gave it back and nothing kept it', () => {
        const code = 'const list = [{ id: 1 }, { id: 2 }]\nlist.pop()\nconst n = 1\n'
        const { now, next } = columnAt(code, 'list.pop() takes the last item')
        expect(now).toEqual(['1', '2', 'object'])
        expect(next).toEqual(['1', '2*', 'object'])
    })

    it('stays when a variable keeps what pop gave back', () => {
        const code = 'const list = [{ id: 1 }, { id: 2 }]\nconst last = list.pop()\nconst n = 1\n'
        const views = viewsOf(code)
        expect(views[views.length - 1].objects).toHaveLength(3)
    })
})

describe('an object the program still needs', () => {
    it('stays while a function that is kept can reach it', () => {
        const code = 'function makeCounter() {\n  const state = { count: 0 }\n  return () => ++state.count\n}\nconst next = makeCounter()\nnext()\nnext()\n'
        const views = viewsOf(code)
        expect(views.every(view => view.objects.every(object => !object.isLoose))).toBe(true)
        expect(views[views.length - 1].objects.map(object => object.entries[0].text)).toEqual(['2'])
    })

    it('stays on its way from a throw to the catch', () => {
        const code = 'try {\n  throw new Error("no")\n} catch (error) {\n  console.log(error.message)\n}\n'
        const views = viewsOf(code)
        const made = views.findIndex(view => view.sentence.startsWith('A new error object is made'))
        const printed = views.findIndex(view => view.sentence.startsWith('Print no'))
        for (const view of views.slice(made, printed + 1)) expect(view.objects.map(object => !!object.isLoose), `step ${view.index}`).toEqual([false])
    })

    it('stays while a loop goes through it', () => {
        const code = 'for (const n of [1, 2, 3]) {\n  console.log(n)\n}\nconst done = true\n'
        const views = viewsOf(code)
        const made = views.findIndex(view => view.sentence.startsWith('A new array is made'))
        const last = views.findIndex(view => view.sentence.startsWith('Print 3'))
        for (const view of views.slice(made, last + 1)) expect(view.objects.filter(object => !object.isLoose), `step ${view.index}`).toHaveLength(1)
        expect(views[views.length - 1].objects).toEqual([])
    })

    it('stays when it is a promise: its card shows how it ended', () => {
        const code = 'Promise.resolve(1).then(n => n + 1)\n'
        const views = viewsOf(code)
        expect(views[views.length - 1].objects.map(object => object.type)).toEqual(['promise', 'promise'])
    })
})

// The engine holds some objects itself for a while, where its memory does not show them. So
// every program the project has is run: an object that left the stage must never come back.
describe('every example and every program of the audit', () => {
    it('never uses an object again after it was let go', () => {
        const programs = readdirSync('src/examples').flatMap(name => readdirSync(`src/examples/${name}`).filter(file => file.endsWith('.js')).map(file => readFileSync(`src/examples/${name}/${file}`, 'utf8')))
        for (const { code } of readSnippets()) programs.push(code)
        const back: string[] = []
        let gone = 0
        for (const code of programs) {
            let steps: ExecStep[]
            try {
                steps = runProgram(parseCode(code))
            } catch {
                continue
            }
            if (steps.length > 20000) continue
            const uses = new Map<number, number>()
            for (const step of steps) noteUses(uses, step)
            const looseAt = new Map<number, number>()
            for (const step of steps) {
                const loose = findLoose(step, uses, new Map())
                // the objects the stage draws: a function has no card
                for (const ref of loose) if (!looseAt.has(ref) && step.memorySnapshot.heap[ref].type !== 'function') looseAt.set(ref, step.index)
                for (const [ref, since] of looseAt) {
                    if (!loose.has(ref) && step.memorySnapshot.heap[ref]) back.push(`object ${ref}, let go at step ${since}, is back at step ${step.index}: ${code.slice(0, 80)}`)
                }
                const change = step.memoryChange
                if ('ref' in change && change.type !== 'create_heap_object' && (looseAt.get(change.ref) ?? Infinity) < step.index) back.push(`object ${change.ref} is changed at step ${step.index} after it was let go: ${code.slice(0, 80)}`)
            }
            gone += looseAt.size
        }
        expect(back).toEqual([])
        expect(gone).toBeGreaterThan(500)
    }, 120000)
})

// What the stage shows a link to must stand on the stage: a variable, a part of the code, a row
// of an object, the answer of a call, a value that flies.
describe('every link on the stage', () => {
    const programs = () => {
        const list = readdirSync('src/examples').flatMap(name => readdirSync(`src/examples/${name}`).filter(file => file.endsWith('.js')).map(file => readFileSync(`src/examples/${name}/${file}`, 'utf8')))
        for (const { code } of readSnippets()) list.push(code)
        return list
    }

    const linksOf = (view: StepView): number[] => {
        const layers = [...view.layers, ...view.paused.values(), ...(view.leaving ? [view.leaving] : [])]
        const cells = [...layers.flatMap(layer => layer.memory), ...[...view.kept.values()].flatMap(memory => memory.cells)]
        return [
            ...cells.flatMap(cell => cell.ref === undefined ? [] : [cell.ref]),
            ...layers.flatMap(layer => [...layer.subs, ...(layer.result ? [layer.result] : [])]).flatMap(shown => shown.ref === undefined ? [] : [shown.ref]),
            ...view.objects.flatMap(object => object.entries).flatMap(entry => entry.ref === undefined ? [] : [entry.ref]),
            ...view.flights.flatMap(flight => [flight.from, flight.to]).flatMap(anchor => anchor.place === 'object' ? [anchor.ref] : []),
        ]
    }

    it('leads to an object that is there', () => {
        const missing: string[] = []
        let checked = 0
        for (const code of programs()) {
            let steps: ExecStep[]
            try {
                steps = runProgram(parseCode(code))
            } catch {
                continue
            }
            if (steps.length > 3000) continue
            const views = createStepViews(steps, code)
            for (let index = 0; index < steps.length; index++) {
                const view = views.at(index) as StepView
                // a column that is cut draws only some of its objects
                if (view.objects.some(object => object.more !== undefined)) continue
                const { heap } = steps[index].memorySnapshot
                const there = new Set(view.objects.map(object => object.ref))
                for (const ref of linksOf(view)) {
                    const object = heap[ref]
                    // only what has a card: no function, nothing of JavaScript's own
                    if (ref < 0 || !object || object.type === 'function' || object.builtin || object.made || there.has(ref)) continue
                    missing.push(`step ${index} links to object ${ref}, which is not on the stage: ${code.slice(0, 80)}`)
                }
                checked++
            }
        }
        expect([...new Set(missing)].slice(0, 20)).toEqual([])
        expect(checked).toBeGreaterThan(5000)
    }, 240000)
})
