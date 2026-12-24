import { describe, expect, it } from 'vitest'
import { createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const CODE = 'function makeCounter() {\n  let count = 0\n  return () => count + 1\n}\nconst counter = makeCounter()\ncounter()\n'

describe('the words of a level', () => {
    it('are beginner words when no level is asked for', () => {
        const views = createStepViews(runEngine(CODE), CODE)
        expect(views.level).toBe('beginner')
        expect(views.at(1)?.sentence).toBe('The main program gets the first card, with its own memory.')
    })

    it('change only the sentences: the stage shows the same', () => {
        const beginner = createStepViews(runEngine(CODE), CODE)
        const advanced = beginner.inLevel('advanced')
        expect(advanced.level).toBe('advanced')
        expect(advanced.length).toBe(beginner.length)
        for (let index = 0; index < beginner.length; index++) {
            const { sentence: plain, ...seen } = beginner.at(index)!
            const { sentence: exact, ...shown } = advanced.at(index)!
            expect(shown).toEqual(seen)
            expect(exact).not.toBe('')
            expect(plain).not.toBe('')
        }
        expect(advanced.at(1)?.sentence).toBe('The global execution context is pushed onto the call stack, with the global scope.')
    })

    it('can go back and forth without mixing', () => {
        const advanced = createStepViews(runEngine(CODE), CODE, 'advanced')
        const beginner = advanced.inLevel('beginner')
        expect(advanced.at(1)?.sentence).toContain('call stack')
        expect(beginner.at(1)?.sentence).toContain('card')
        expect(advanced.at(1)?.sentence).toContain('call stack')
    })
})
