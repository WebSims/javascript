import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// what the card on top passes over at each step, as code, with the sentence of the step
const skipsOf = (code: string) => buildStepViews(runEngine(code), code).map(view => ({
    sentence: view.sentence,
    skipped: (view.layers[view.layers.length - 1]?.skipped ?? []).map(range => code.slice(...range)),
}))
const sentencesOf = (code: string, part: string) => skipsOf(code).map(step => step.sentence).filter(sentence => sentence.includes(part))

const DAYS = 'switch (d) {\n  case "mon":\n    p = "work"\n    break\n  case "sat":\n  case "sun":\n    p = "rest"\n    break\n  default:\n    p = "?"\n}\np\n'

describe('the cases of a switch', () => {
    it('says for each case whether it matches', () => {
        const code = `let d = "sat"\nlet p = ""\n${DAYS}`
        expect(sentencesOf(code, 'case')).toEqual([
            'Next: find the case that matches d.',
            'Look at case "mon".',
            '"sat" is not "mon". Try the next case.',
            'Look at case "sat".',
            '"sat" is "sat": this case matches. The code runs from here.',
            'Next: break. It ends the switch, so the cases below do not run.',
        ])
    })

    it('fades a case that does not match until the switch is finished', () => {
        const code = `let d = "sat"\nlet p = ""\n${DAYS}`
        const steps = skipsOf(code)
        const miss = steps.findIndex(step => step.sentence.endsWith('Try the next case.'))
        const end = steps.findIndex(step => step.sentence.startsWith('The switch is finished'))
        expect(steps[miss - 1].skipped).toEqual([])
        for (const step of steps.slice(miss, end + 1)) expect(step.skipped).toEqual(['case "mon":\n    p = "work"\n    break'])
        expect(steps[end + 1].skipped).toEqual([])
    })

    it('says that default runs when no case matches', () => {
        const code = `let d = "fri"\nlet p = ""\n${DAYS}`
        const steps = skipsOf(code)
        const last = steps.find(step => step.sentence.includes('No case matches'))
        expect(last?.sentence).toBe('"fri" is not "sun". No case matches, so default runs.')
        expect(last?.skipped).toEqual(['case "mon":\n    p = "work"\n    break', 'case "sat":', 'case "sun":\n    p = "rest"\n    break'])
    })

    it('says that a switch without default does nothing when no case matches', () => {
        const code = 'let d = 3\nswitch (d) {\n  case 1:\n    d = 0\n}\nd\n'
        expect(sentencesOf(code, 'No case')).toEqual(['3 is not 1. No case matches, so the switch does nothing.'])
    })

    it('keeps the value of a case as it is written', () => {
        const code = 'let d = 2\nlet one = 1\nswitch (d) {\n  case one:\n    d = 0\n    break\n  case one + 1:\n    d = 9\n}\n'
        expect(sentencesOf(code, 'case')).toEqual([
            'Next: find the case that matches d.',
            '2 is not 1. Try the next case.',
            '2 is 2: this case matches. The code runs from here.',
        ])
    })

    it('starts fresh in every round of a loop, also after a continue', () => {
        const code = 'for (let i = 1; i < 4; i++) {\n  switch (i) {\n    case 1:\n      continue\n    case 2:\n      "two"\n      break\n    default:\n      "more"\n  }\n}\n'
        const steps = skipsOf(code)
        const starts = steps.filter(step => step.sentence.startsWith('Next: find the case'))
        expect(starts).toHaveLength(3)
        for (const step of starts) expect(step.skipped).toEqual([])
        expect(steps[steps.length - 1].skipped).toEqual([])
    })

    it('fades the cases of the call that ran them only', () => {
        const code = 'function f(k) {\n  switch (k) {\n    case 1:\n      return "one"\n    case 2:\n      return "two"\n  }\n  return "many"\n}\nf(2)\nf(7)\n'
        const steps = skipsOf(code)
        const none = steps.find(step => step.sentence.includes('No case matches'))
        expect(none?.skipped).toEqual(['case 1:\n      return "one"', 'case 2:\n      return "two"'])
        const after = steps.find(step => step.sentence.startsWith('Next: give back "many"'))
        expect(after?.skipped).toEqual([])
    })
})

describe('the right side of && || and ??', () => {
    it('is skipped by && when the left side counts as false', () => {
        const code = 'let u = null\nlet n = u && u.name\nn\n'
        const steps = skipsOf(code)
        const left = steps.findIndex(step => step.sentence.startsWith('u is null.'))
        expect(steps[left].sentence).toBe('u is null. That counts as false, so the && skips the right side.')
        expect(steps[left].skipped).toEqual(['u.name'])
        // until the && has its answer
        expect(steps[left + 1].sentence).toBe('The && gives null, from its left side.')
        expect(steps[left + 1].skipped).toEqual([])
    })

    it('is run by && when the left side is true', () => {
        const code = 'let a = true\nlet b = a && 5\nb\n'
        const steps = skipsOf(code)
        expect(steps.map(step => step.sentence)).toContain('a is true. So the && goes on to the right side.')
        expect(steps.every(step => step.skipped.length === 0)).toBe(true)
    })

    it('is skipped by || when the left side counts as true', () => {
        const code = 'let n = "Ada"\nlet s = n || "guest"\ns\n'
        const [left] = skipsOf(code).filter(step => step.sentence.startsWith('n is "Ada".'))
        expect(left.sentence).toBe('n is "Ada". That counts as true, so the || skips the right side.')
        expect(left.skipped).toEqual(['"guest"'])
    })

    it('is run by || when the left side counts as false', () => {
        const code = 'let n = ""\nlet s = n || "guest"\ns\n'
        expect(sentencesOf(code, '||')).toContain('n is "". That counts as false, so the || goes on to the right side.')
    })

    it('is skipped by ?? only when the left side is a value', () => {
        const code = 'let zero = 0\nlet none = null\nlet a = zero ?? 5\nlet b = none ?? 5\n'
        expect(sentencesOf(code, 'the ??')).toEqual([
            'zero is 0. That is a value, so the ?? skips the right side.',
            'none is null. That is no value, so the ?? goes on to the right side.',
        ])
    })

    it('does not say "so" twice after a comparison', () => {
        const code = 'let x = 2\nif (x > 1 && x < 5) {\n  x = 0\n}\n'
        expect(sentencesOf(code, 'the &&')).toEqual(['Is 2 greater than 1? Yes, so it is true. Then the && goes on to the right side.'])
    })

    it('fades the right side inside the test of an if, and the if still picks its side', () => {
        const code = 'let x = 9\nif (x > 1 && x < 5) {\n  x = 0\n} else {\n  x = 1\n}\n'
        const steps = skipsOf(code)
        expect(steps.map(step => step.sentence)).toContain('Is 9 less than 5? No, so it is false.')
        const picked = steps.find(step => step.sentence.endsWith('Skip to the else.'))
        expect(picked?.skipped).toEqual(['{\n  x = 0\n}'])
    })

    it('handles a chain: the answer of the first && is the left side of the second', () => {
        const code = 'let a = 1\nlet b = 0\nlet c = a && b && a\n'
        const steps = skipsOf(code).filter(step => step.sentence.includes('the &&'))
        expect(steps.map(step => step.sentence)).toEqual([
            'a is 1. That counts as true, so the && goes on to the right side.',
            '1 && 0 is 0. That counts as false, so the && skips the right side.',
        ])
    })
})
