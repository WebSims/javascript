import { describe, expect, it } from 'vitest'
import { createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const runOf = (code: string) => {
    const steps = runEngine(code)
    const run = createStepViews(steps, code)
    return { run, views: steps.map((_, index) => run.at(index)).flatMap(view => view ? [view] : []) }
}

describe('an arrow function without { }', () => {
    const code = 'const double = n => n * 2\nlet r = double(4)\n'

    it('says that the value of its expression is its answer', () => {
        const sentences = runOf(code).views.map(view => view.sentence)
        const at = sentences.indexOf('4 * 2 is 8. No { }, so the arrow function gives that back.')
        expect(at).toBeGreaterThan(0)
        expect(sentences.slice(at + 1, at + 4)).toEqual([
            'The double(4) card is finished. Its answer, 8, goes back to the main program.',
            'Back in the main program: double(4) is replaced by its answer, 8.',
            'r now holds 8.',
        ])
    })

    it('shows the answer on its card, as a return does', () => {
        const { run, views } = runOf(code)
        const call = [...run.tree.calls.values()].find(item => item.title === 'double(4)')
        const given = views.find(view => view.sentence.startsWith('4 * 2 is 8.'))
        const layer = given?.layers[given.layers.length - 1]
        expect(layer).toMatchObject({ status: 'returning', result: { text: '8', type: 'number' } })
        expect(given?.flights).toEqual([expect.objectContaining({ kind: 'answer', text: '8', to: { layerId: call?.id, place: 'result' } })])
        // the card keeps it once the call is over
        expect(call?.result).toEqual({ text: '8', type: 'number' })
        // and the answer flies back to the call in the caller's code
        const closed = views.find(view => view.sentence.startsWith('The double(4) card is finished.'))
        expect(closed?.flights).toEqual([expect.objectContaining({ kind: 'answer', text: '8', to: expect.objectContaining({ layerId: 0, place: 'code' }) })])
    })

    it('says it for a callback too', () => {
        const sentences = runOf('const more = [1, 2].map(n => n + 1)\n').views.map(view => view.sentence)
        expect(sentences).toContain('1 + 1 is 2. No { }, so the arrow function gives that back.')
        expect(sentences).toContain('The function(1) card is finished. map puts its answer, 2, in the new array.')
    })

    it('gives back a value that is only read', () => {
        const sentences = runOf('const same = n => n\nsame(3)\n').views.map(view => view.sentence)
        expect(sentences).toContain('n is 3. No { }, so the arrow function gives that back.')
    })

    it('gives back a value written as it is', () => {
        const { run, views } = runOf('const five = () => 5\nlet r = five()\n')
        const sentences = views.map(view => view.sentence)
        expect(sentences).toContain('The five() card is finished. Its answer, 5, goes back to the main program.')
        expect(sentences).toContain('r now holds 5.')
        expect([...run.tree.calls.values()].find(item => item.title === 'five()')?.result).toEqual({ text: '5', type: 'number' })
    })

    it('says nothing of an answer when there is none', () => {
        const sentences = runOf('const say = text => console.log(text)\nsay("hi")\n').views.map(view => view.sentence)
        expect(sentences.some(sentence => sentence.includes('gives that back'))).toBe(false)
        expect(sentences).toContain('The say("hi") card is finished.')
    })

    it('says nothing new for an arrow function with { } and a return', () => {
        const sentences = runOf('const double = n => {\n  return n * 2\n}\ndouble(4)\n').views.map(view => view.sentence)
        expect(sentences.some(sentence => sentence.includes('gives that back'))).toBe(false)
        expect(sentences).toContain('double(4) is done. It gives back 8.')
    })

    it('is not marked when an error ends it', () => {
        const { views } = runOf('const bad = x => x.name\ntry {\n  bad(null)\n} catch {}\n')
        expect(views.some(view => view.sentence.includes('gives that back'))).toBe(false)
    })
})
