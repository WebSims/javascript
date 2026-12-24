import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// The variable a line puts its value in is marked in memory while the card is on that line:
// "Next: put 3 in apples." points at a box the learner can see.

// For each step: its sentence, and the marked variables of each card, as "card:name".
const targetsOf = (code: string) => buildStepViews(runEngine(code), code).map(view => ({
    sentence: view.sentence,
    targets: view.layers.flatMap((layer, depth) => layer.memory.filter(cell => cell.isTarget).map(cell => `${depth}:${cell.name}`)),
}))

const at = (views: ReturnType<typeof targetsOf>, start: string) => {
    const view = views.find(item => item.sentence.startsWith(start))
    if (!view) throw new Error(`No step starts with: ${start}`)
    return view.targets
}

describe('the variable a line puts its value in', () => {
    const views = targetsOf('let apples = 3\nlet total = 0\ntotal = total + apples\ntotal++\nconsole.log(total)\n')

    it('is marked from the start of its line to the start of the next one', () => {
        expect(at(views, 'First, the computer reads')).toEqual([])
        expect(at(views, 'Next: put 3 in apples')).toEqual(['0:apples'])
        expect(at(views, 'apples now holds 3')).toEqual(['0:apples'])
        expect(at(views, 'Next: put 0 in total')).toEqual(['0:total'])
    })

    it('is marked for an assignment and for a ++ on a line of its own', () => {
        expect(at(views, 'Next: total gets a new value')).toEqual(['0:total'])
        expect(at(views, 'The ++ adds 1')).toEqual(['0:total'])
    })

    it('is not marked for a line that writes no variable', () => {
        expect(at(views, 'Print 4')).toEqual([])
    })

    it('stays marked on the card that waits for a call', () => {
        const calls = targetsOf('function double(n) {\n  const twice = n * 2\n  return twice\n}\nconst jam = double(5)\n')
        expect(at(calls, 'Next: work out the right side of the =, then put the answer in twice')).toEqual(['0:jam', '1:twice'])
    })

    it('is every name a line takes out of an object or an array', () => {
        const views = targetsOf('const user = { name: "Ana", age: 9 }\nconst { name, age } = user\n')
        expect(at(views, 'name now holds')).toEqual(['0:name', '0:age'])
    })

    it('is the variable in front, when a block has one of the same name', () => {
        const views = targetsOf('let n = 1\n{\n  let n = 2\n  n = 3\n}\n')
        const marked = views.filter(view => view.sentence.startsWith('n now holds 3'))[0]
        expect(marked.targets).toEqual(['0:n'])
    })
})
