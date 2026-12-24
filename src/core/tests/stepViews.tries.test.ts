import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// each step: its sentence, what the card on top passes over (as code), and the cards an error ended
const stepsOf = (code: string) => buildStepViews(runEngine(code), code).map(view => ({
    sentence: view.sentence,
    skipped: (view.layers[view.layers.length - 1]?.skipped ?? []).map(range => code.slice(...range).trim()),
    failed: view.layers.filter(layer => layer.failed).map(layer => layer.title),
    leaving: view.leaving,
}))
const sentencesOf = (code: string) => stepsOf(code).map(step => step.sentence)

const HALF = 'function half(n) {\n  if (n % 2 !== 0) {\n    throw new Error("odd")\n  }\n  return n / 2\n}\n'

describe('an error on its way to a catch', () => {
    const code = `${HALF}let r = 0\ntry {\n  r = half(3)\n  r = 99\n} catch (problem) {\n  r = -1\n}\nr\n`

    it('says where the error goes, step by step', () => {
        const sentences = sentencesOf(code)
        const thrown = sentences.indexOf('The error is thrown. The code stops here and looks for a catch.')
        expect(sentences.slice(thrown, thrown + 5)).toEqual([
            'The error is thrown. The code stops here and looks for a catch.',
            'The error ends half(3) and goes back to the main program.',
            'The error arrives here, inside a try. Its catch is next.',
            'Jump to the catch block. The rest of the try is skipped.',
            'The catch gets the error as problem: Error: odd.',
        ])
    })

    it('fades the rest of the try while the catch runs', () => {
        const steps = stepsOf(code)
        const jump = steps.findIndex(step => step.sentence.startsWith('Jump to the catch block.'))
        const end = steps.findIndex(step => step.sentence === 'The try is finished. Go to the next line.')
        expect(steps[jump - 1].skipped).toEqual([])
        for (const step of steps.slice(jump, end + 1)) expect(step.skipped).toEqual(['r = 99'])
        expect(steps[end + 1].skipped).toEqual([])
    })

    it('marks the call the error ended, and the main program only until the catch takes the error', () => {
        const steps = stepsOf(code)
        const left = steps.findIndex(step => step.sentence.startsWith('The error ends half(3)'))
        expect(steps[left].leaving?.failed).toBe(true)
        expect(steps[left + 1].failed).toEqual(['Main program'])
        expect(steps[left + 2].failed).toEqual([])
        expect(steps[steps.length - 1].failed).toEqual([])
    })

    it('says nothing is skipped when the error comes from the last line of the try', () => {
        const short = 'let r = 0\ntry {\n  null.x\n} catch {\n  r = 1\n}\n'
        const steps = stepsOf(short)
        const jump = steps.find(step => step.sentence.startsWith('Jump to the catch block'))
        expect(jump?.sentence).toBe('Jump to the catch block.')
        expect(jump?.skipped).toEqual([])
    })

    it('fades the rest of the line and of the blocks around it', () => {
        const nested = `${HALF}let r = 0\ntry {\n  if (r === 0) {\n    r = half(1) + 1\n    r = 5\n  }\n  r = 6\n} catch {\n  r = 7\n}\n`
        const jump = stepsOf(nested).find(step => step.sentence.startsWith('Jump to the catch block'))
        expect(jump?.skipped).toEqual(['r = 5\n  }\n  r = 6'])
    })
})

describe('an error with no try around it', () => {
    it('says so in every call it passes through', () => {
        const code = 'function g() {\n  null.x\n}\nfunction f() {\n  g()\n  return 1\n}\nf()\n'
        const sentences = sentencesOf(code)
        expect(sentences).toContain('The error ends g() and goes back to f().')
        expect(sentences.filter(sentence => sentence === 'The error arrives here. No try is around, so this code stops too.')).toHaveLength(2)
        const steps = stepsOf(code)
        expect(steps[steps.length - 1].failed).toEqual(['Main program'])
    })

    it('does not count a try around the function, or a try whose catch is already running', () => {
        const code = 'function f() {\n  null.x\n}\nfunction run() {\n  f()\n}\ntry {\n  run()\n} catch {\n  f()\n}\n'
        const arrivals = sentencesOf(code).filter(sentence => /^The error (arrives|leaves)/.test(sentence))
        expect(arrivals).toEqual([
            // in run(): the try is in the main program, not here
            'The error arrives here. No try is around, so this code stops too.',
            'The error arrives here, inside a try. Its catch is next.',
            // inside the catch: the try has used its catch
            'The error arrives here. No try is around, so this code stops too.',
            'The error leaves this try. No try is around, so this code stops too.',
        ])
    })

    it('goes on to the next try around it', () => {
        const code = 'let r = 0\ntry {\n  try {\n    null.x\n  } finally {\n    r = 1\n  }\n} catch {\n  r = 2\n}\n'
        expect(sentencesOf(code)).toContain('The error leaves this try, into another try. Its catch is next.')
    })
})

describe('a try without an error', () => {
    it('passes over its catch', () => {
        const code = 'let r = 0\ntry {\n  r = 8\n} catch (e) {\n  r = 9\n}\nr\n'
        const steps = stepsOf(code)
        const end = steps.findIndex(step => step.sentence === 'No error, so the catch is skipped. The try is finished.')
        expect(end).toBeGreaterThan(0)
        expect(steps[end - 1].skipped).toEqual([])
        expect(steps[end].skipped).toEqual(['catch (e) {\n  r = 9\n}'])
        expect(steps[end + 1].skipped).toEqual([])
    })

    it('starts fresh in every round of a loop', () => {
        const code = 'let r = 0\nfor (let i = 0; i < 2; i++) {\n  try {\n    if (i === 0) null.x\n    r = 1\n  } catch {\n    r = 2\n  }\n}\n'
        const steps = stepsOf(code)
        const starts = steps.filter(step => step.sentence === 'Next: try the code inside try.')
        expect(starts).toHaveLength(2)
        for (const step of starts) expect(step.skipped).toEqual([])
        expect(steps.map(step => step.sentence)).toContain('No error, so the catch is skipped. The try is finished.')
    })
})

describe('a finally block', () => {
    it('runs after a try without an error, and the catch is passed over', () => {
        const code = 'let r = 0\ntry {\n  r = 1\n} catch {\n  r = 2\n} finally {\n  r = 3\n}\n'
        const steps = stepsOf(code)
        const start = steps.findIndex(step => step.sentence === 'No error, so the catch is skipped. The finally block always runs.')
        expect(start).toBeGreaterThan(0)
        expect(steps[start].skipped).toEqual(['catch {\n  r = 2\n}'])
        expect(steps[steps.length - 2].sentence).toBe('The try is finished. Go to the next line.')
    })

    it('runs after the catch', () => {
        const code = 'let r = 0\ntry {\n  null.x\n} catch {\n  r = 2\n} finally {\n  r = 3\n}\n'
        expect(sentencesOf(code)).toContain('The finally block always runs. Next: put 3 in r.')
    })

    it('runs after a return, and the call is not marked as ended by an error', () => {
        const code = 'let r = 0\nfunction h() {\n  try {\n    return 1\n  } finally {\n    r = 3\n  }\n}\nh()\n'
        const steps = stepsOf(code)
        expect(steps.map(step => step.sentence)).toContain('The finally block always runs. Next: put 3 in r.')
        expect(steps.every(step => step.failed.length === 0)).toBe(true)
    })

    it('runs before an error goes on, when the try has no catch', () => {
        const code = 'let r = 0\nfunction h() {\n  try {\n    null.x\n  } finally {\n    r = 3\n  }\n}\ntry {\n  h()\n} catch {\n  r = 4\n}\n'
        const sentences = sentencesOf(code)
        const last = sentences.indexOf('The finally block always runs. Next: put 3 in r.')
        expect(last).toBeGreaterThan(0)
        expect(sentences.slice(last)).toContain('The error ends h() and goes back to the main program.')
    })
})
