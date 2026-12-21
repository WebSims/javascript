import { describe, expect, it } from 'vitest'
import { createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const widestOf = (code: string) => createStepViews(runEngine(code), code).widestCell

describe('the widest variable of a run', () => {
    it('counts the name and the text of the value together', () => {
        expect(widestOf('let x = 1\n')).toBe(2)
        expect(widestOf('let temperature = 12\nlet x = 1\n')).toBe(13)
    })

    it('counts a text with its quotes', () => {
        expect(widestOf('let clothes = "t-shirt"\n')).toBe('clothes'.length + '"t-shirt"'.length)
    })

    it('counts the longest value a variable ever holds', () => {
        expect(widestOf('let n = 1\nn = 1000000\nn = 2\n')).toBe(1 + 7)
    })

    it('counts a link as the word on it, with its badge', () => {
        expect(widestOf('let list = [1, 2, 3]\n')).toBe('list'.length + 'array'.length + 2)
        expect(widestOf('function go() {}\n')).toBe('go'.length + 'function'.length + 2)
    })

    it('counts the lock beside the name of a const', () => {
        expect(widestOf('const list = [1, 2, 3]\n')).toBe('list'.length + 2 + 'array'.length + 2)
        expect(widestOf('const n = 5\n')).toBe(1 + 2 + 1)
    })

    it('counts the variables of calls and blocks too', () => {
        expect(widestOf('function f(aLongParameter) {\n  return 1\n}\nf(5)\n')).toBe('aLongParameter'.length + 1)
        expect(widestOf('if (true) {\n  let insideTheBlock = 1\n}\n')).toBe('insideTheBlock'.length + 1)
    })

    it('is 0 for a program without variables', () => {
        expect(widestOf('1 + 2\n')).toBe(0)
    })
})
