import { describe, expect, it } from 'vitest'
import { buildStepViews, createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// the rounds of the loops of the card on top at each step, the outer loop first, with the sentence
const roundsOf = (code: string) => buildStepViews(runEngine(code), code).map(view => ({
    sentence: view.sentence,
    rounds: (view.layers[view.layers.length - 1]?.loops ?? []).map(loop => loop.round),
    at: (view.layers[view.layers.length - 1]?.loops ?? []).map(loop => code.slice(loop.at, loop.at + 5)),
}))
const tests = (code: string) => roundsOf(code).filter(step => /^Is .*\?/.test(step.sentence))

describe('the round a loop is in', () => {
    it('is counted each time the test of a for loop is true', () => {
        const code = 'let t = 0\nfor (let i = 0; i < 2; i++) {\n  t += i\n}\nt\n'
        expect(tests(code).map(step => step.sentence)).toEqual([
            'Is 0 less than 2? Yes, so it is true. Round 1 starts.',
            'Is 1 less than 2? Yes, so it is true. Round 2 starts.',
            'Is 2 less than 2? No, so it is false. The loop ends after 2 rounds.',
        ])
        expect(tests(code).map(step => step.rounds)).toEqual([[1], [2], [2]])
        expect(tests(code)[0].at).toEqual(['for ('])
    })

    it('is not shown before the first round, nor after the loop', () => {
        const code = 'let t = 0\nfor (let i = 0; i < 1; i++) {\n  t += i\n}\nt = 5\n'
        const steps = roundsOf(code)
        const first = steps.findIndex(step => step.sentence.endsWith('Round 1 starts.'))
        expect(steps.slice(0, first).every(step => step.rounds.length === 0)).toBe(true)
        const after = steps.findIndex(step => step.sentence.startsWith('Next: run t = 5'))
        expect(steps[after].rounds).toEqual([])
    })

    it('says so when a loop never runs, and when it runs once', () => {
        expect(tests('let n = 0\nwhile (n > 0) {\n  n--\n}\n').map(step => step.sentence)).toEqual([
            'Is 0 greater than 0? No, so it is false. The loop never runs.',
        ])
        expect(tests('let n = 1\nwhile (n > 0) {\n  n--\n}\n').map(step => step.sentence)[1])
            .toBe('Is 0 greater than 0? No, so it is false. The loop ends after 1 round.')
    })

    it('starts at 1 for a do-while loop, which runs before it tests', () => {
        const code = 'let n = 0\ndo {\n  n++\n} while (n < 2)\n'
        const steps = roundsOf(code)
        const inside = steps.find(step => step.sentence.startsWith('Next: run n++'))
        expect(inside?.rounds).toEqual([1])
        expect(tests(code).map(step => step.sentence)).toEqual([
            'Is 1 less than 2? Yes, so it is true. Round 2 starts.',
            'Is 2 less than 2? No, so it is false. The loop ends after 2 rounds.',
        ])
    })

    it('is counted for each item of a for...of loop', () => {
        const code = 'const list = [4, 6]\nfor (const item of list) {\n  item\n}\n'
        const rounds = roundsOf(code).filter(step => step.sentence.startsWith('item now holds')).map(step => step.rounds)
        expect(rounds).toEqual([[1], [2]])
    })

    it('starts again for a loop inside a loop', () => {
        const code = 'for (let i = 0; i < 2; i++) {\n  for (let j = 0; j < 2; j++) {\n    j\n  }\n}\n'
        const inner = roundsOf(code).filter(step => step.rounds.length === 2 && /Round \d+ of the inner loop starts/.test(step.sentence)).map(step => step.rounds)
        expect(inner).toEqual([[1, 1], [1, 2], [2, 1], [2, 2]])
    })

    it('says when a for loop checks its test and runs its last part', () => {
        const code = 'let t = 0\nfor (let i = 0; i < 2; i++) {\n  t += i\n}\n'
        const said = roundsOf(code).map(step => step.sentence).filter(sentence => /checks its test|last part/.test(sentence))
        expect(said).toEqual([
            'Before each round, the loop checks its test. Is i < 2?',
            'Round 1 is over. The for loop runs its last part, i++.',
            'Then the loop checks its test again. Is i < 2?',
            'Round 2 is over. The for loop runs its last part, i++.',
            'Then the loop checks its test again. Is i < 2?',
        ])
    })

    it('says when a while and a do-while loop check their test', () => {
        const code = 'let n = 2\nwhile (n > 0) {\n  n--\n}\ndo {\n  n++\n} while (n < 2)\n'
        const said = roundsOf(code).map(step => step.sentence).filter(sentence => sentence.includes('checks its test'))
        expect(said).toEqual([
            'Before each round, the loop checks its test. Is n > 0?',
            'Round 1 is over. The loop checks its test again. Is n > 0?',
            'Round 2 is over. The loop checks its test again. Is n > 0?',
            'After each round, the loop checks its test. Is n < 2?',
            'Round 2 is over. The loop checks its test again. Is n < 2?',
        ])
    })

    it('says what a test that is not true or false counts as', () => {
        const code = 'let n = 1\nwhile (n) {\n  n--\n}\n'
        const said = roundsOf(code).filter(step => step.sentence.startsWith('n is')).map(step => step.sentence)
        expect(said).toEqual(['n is 1. That counts as true. Round 1 starts.', 'n is 0. That counts as false. The loop ends after 1 round.'])
    })

    it('ends with a break', () => {
        const code = 'let n = 0\nwhile (true) {\n  n++\n  if (n === 2) break\n}\nn = 9\n'
        const steps = roundsOf(code)
        expect(steps.find(step => step.sentence.startsWith('Next: run n = 9'))?.rounds).toEqual([])
    })

    it('stays on the card of a call that gave its answer from inside a loop', () => {
        const code = 'function find(list) {\n  for (const item of list) {\n    if (item > 4) return item\n  }\n}\nfind([3, 5, 7])\n'
        const views = createStepViews(runEngine(code), code)
        const call = [...views.tree.calls.values()].find(item => item.depth === 1)
        expect(call && views.lastOf(call.id)?.loops?.map(loop => loop.round)).toEqual([2])
    })
})
