import { describe, expect, it } from 'vitest'
import { createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const widestOf = (code: string) => createStepViews(runEngine(code), code).widestCell

describe('the widest variable of a run', () => {
    it('counts the name or the text of the value, whichever is longer', () => {
        expect(widestOf('let x = 1\n')).toBe(1)
        expect(widestOf('let temperature = 12\nlet x = 1\n')).toBe('temperature'.length)
    })

    it('counts a text with its quotes', () => {
        expect(widestOf('let clothes = "t-shirt"\n')).toBe('"t-shirt"'.length)
    })

    it('counts the longest value a variable ever holds', () => {
        expect(widestOf('let n = 1\nn = 1000000\nn = 2\n')).toBe(7)
    })

    it('counts a link as the word on it, with its badge', () => {
        expect(widestOf('let list = [1, 2, 3]\n')).toBe('array'.length + 2)
        expect(widestOf('function go() {}\n')).toBe('function'.length + 2)
    })

    it('counts the lock beside the name of a const', () => {
        expect(widestOf('const temperature = 5\n')).toBe('temperature'.length + 2)
        expect(widestOf('const n = 5\n')).toBe(1 + 2)
    })

    it('counts the variables of calls and blocks too', () => {
        expect(widestOf('function f(aLongParameter) {\n  return 1\n}\nf(5)\n')).toBe('aLongParameter'.length)
        expect(widestOf('if (true) {\n  let insideTheBlock = 1\n}\n')).toBe('insideTheBlock'.length)
    })

    it('is 0 for a program without variables', () => {
        expect(widestOf('1 + 2\n')).toBe(0)
    })
})
