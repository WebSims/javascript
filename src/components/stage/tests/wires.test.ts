import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'
import { getUsedObjects, getWireOpacity, isLinkUsed } from '@/components/stage/wires'

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)

describe('how strong a wire is that the step does not use', () => {
    it('stays as it was for one or two wires', () => {
        expect(getWireOpacity(1)).toBe(0.75)
        expect(getWireOpacity(2)).toBe(0.75)
    })

    it('steps back more the more wires there are, but never out of sight', () => {
        expect(getWireOpacity(4)).toBeLessThan(getWireOpacity(3))
        expect(getWireOpacity(8)).toBeLessThan(getWireOpacity(4))
        expect(getWireOpacity(100)).toBe(0.22)
    })
})

describe('the link a step uses', () => {
    const code = 'const ana = { age: 31 }\nconst ben = { age: 25 }\nconst pair = { first: ana }\nlet who = ben\nwho.age\npair.first = ben\n'
    const views = viewsOf(code)
    const find = (start: string) => {
        const view = views.find(item => item.sentence.startsWith(start))
        if (!view) throw new Error(`no step says "${start}"`)
        return view
    }
    const main = (name: string) => ({ layerId: 0, name, scope: views[views.length - 1].layers[0].memory.find(cell => cell.name === name)?.scope ?? -1 })

    it('is the variable the step reads', () => {
        const view = find('who is a link')
        expect(isLinkUsed(view, main('who'))).toBe(true)
        expect(isLinkUsed(view, main('ana'))).toBe(false)
        expect(isLinkUsed(view, main('ben'))).toBe(false)
    })

    it('is the variable the step gives a link to', () => {
        const view = find('who now holds')
        expect(isLinkUsed(view, main('who'))).toBe(true)
        expect(isLinkUsed(view, main('pair'))).toBe(false)
    })

    it('is the row of an object that the step changes', () => {
        const view = find('pair.first now holds')
        const pair = view.layers[0].memory.find(cell => cell.name === 'pair')?.ref as number
        expect(isLinkUsed(view, { ref: pair, key: 'first' })).toBe(true)
        expect(isLinkUsed(find('who now holds'), { ref: pair, key: 'first' })).toBe(false)
    })

    it('is no link of a call that is not there', () => {
        expect(isLinkUsed(find('who is a link'), { layerId: 7, name: 'who', scope: 0 })).toBe(false)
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
