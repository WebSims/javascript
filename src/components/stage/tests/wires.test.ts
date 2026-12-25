import { describe, expect, it } from 'vitest'
import { StepView, buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import { findPath, getUsedObjects } from '@/components/stage/wires'

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)

describe('the way to an object', () => {
    const lastOf = (code: string) => {
        const views = viewsOf(code)
        return views[views.length - 1]
    }
    // the way as the code would write it, like `list 0 father`
    const wayTo = (view: StepView, type: 'object' | 'array', first: string) => {
        const target = view.objects.find(item => item.type === type && item.entries[0]?.text === first)
        const path = target && findPath(view, target.ref)
        return path && path.map(source => 'name' in source ? source.name : source.key).join(' ')
    }

    it('starts at the variable that links to it', () => {
        expect(wayTo(lastOf('const ana = { age: 31 }\n'), 'object', '31')).toBe('ana')
    })

    it('goes row by row through the objects between', () => {
        const view = lastOf('const list = [{ name: "Cain", father: { name: "Adam" } }]\n')
        expect(wayTo(view, 'object', '"Cain"')).toBe('list 0')
        expect(wayTo(view, 'object', '"Adam"')).toBe('list 0 father')
    })

    it('is the shortest one', () => {
        expect(wayTo(lastOf('const adam = { name: "Adam" }\nconst list = [{ father: adam }]\n'), 'object', '"Adam"')).toBe('adam')
    })

    it('comes to an end where objects link to each other', () => {
        const view = lastOf('const a = { n: 1 }\nconst b = { n: 2, a }\na.b = b\nconst c = { n: 3 }\nb.c = [c]\n')
        expect(wayTo(view, 'array', 'object')).toBe('b c')
    })

    it('starts at the call that runs, not at the one that waits', () => {
        const views = viewsOf('const rex = { name: "Rex" }\nfunction show(pet) {\n  return pet.name\n}\nshow(rex)\n')
        const inside = views.filter(view => view.layers.length === 2 && view.layers[1].memory.some(cell => cell.ref !== undefined))
        expect(inside.length).toBeGreaterThan(0)
        expect(inside.map(view => wayTo(view, 'object', '"Rex"'))).toEqual(inside.map(() => 'pet'))
    })

    it('is none for an object no variable leads to', () => {
        expect(findPath(lastOf('const a = {}\n'), 9999)).toBeNull()
    })
})

describe('the objects a step uses', () => {
    const code = 'const ana = { age: 31 }\nconst ben = { age: 25 }\nlet who = ben\nwho.age = 26\nlet n = 1\n'
    const views = viewsOf(code)
    const refOf = (name: string) => views[views.length - 1].layers[0].memory.find(cell => cell.name === name)?.ref
    const usedAt = (start: string) => {
        const view = views.find(item => item.sentence.startsWith(start))
        if (!view) throw new Error(`no step says "${start}"`)
        return [...getUsedObjects(view)]
    }

    it('is the object behind a link the step reads', () => {
        expect(usedAt('ben is a link')).toEqual([refOf('ben')])
    })

    it('is the object a value flies to', () => {
        expect(usedAt('who.age now holds 26')).toContain(refOf('ben'))
        expect(usedAt('who.age now holds 26')).not.toContain(refOf('ana'))
    })

    it('is none when the step has nothing to do with objects', () => {
        expect(usedAt('n now holds 1')).toEqual([])
    })
})
