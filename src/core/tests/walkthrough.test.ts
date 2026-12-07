import { describe, expect, it } from 'vitest'
import { buildWalkthrough } from '@/core/walkthrough'
import { runEngine } from '@/core/tests/run'

const FIBONACCI = `function fib(n) {
  if (n <= 1) {
    return n
  }
  return fib(n - 1) + fib(n - 2)
}

let result = fib(4)
`

const walkOf = (code: string) => buildWalkthrough(runEngine(code), code)

describe('walkthrough of fib(4)', () => {
    const walk = walkOf(FIBONACCI)
    const sentences = walk.map(step => step.sentence)

    it('starts and ends with plain sentences', () => {
        expect(sentences[0]).toMatch(/one small step at a time/)
        expect(sentences[1]).toBe('First, the computer reads all the code. It saves the function fib so it can use it later. It makes room for result, empty for now.')
        expect(sentences[sentences.length - 1]).toBe('Done! result is 3.')
    })

    it('makes one call card per fib call, 9 in total', () => {
        const starts = sentences.filter(sentence => sentence.includes('A new call starts'))
        expect(starts).toHaveLength(9)
        expect(Math.max(...walk.map(step => step.frames.length))).toBe(5)
    })

    it('rewrites the line like an equation as parts get values', () => {
        const index = sentences.indexOf('Back in fib(4). Replace fib(3) with its answer, 2.')
        const fib4 = walk[index].frames.find(frame => frame.title === 'fib(4)')
        expect(fib4?.lines).toEqual([
            'return fib(n - 1) + fib(n - 2)',
            'return fib(4 - 1) + fib(n - 2)',
            'return fib(3) + fib(n - 2)',
            'return 2 + fib(n - 2)',
        ])
        expect(fib4?.status).toBe('running')
    })

    it('shows the waiting call on the caller card', () => {
        const index = sentences.indexOf('fib(4) pauses here and waits. A new call starts: fib(3), with n = 3.')
        const [main, fib4, fib3] = walk[index].frames
        expect(main.waitingFor).toBe('fib(4)')
        expect(fib4.waitingFor).toBe('fib(3)')
        expect(fib3.variables).toEqual([{ name: 'n', value: '3', isEmpty: false, isFunction: false, changed: true }])
    })

    it('says what each call gives back', () => {
        expect(sentences).toContain('fib(1) is done. It gives back 1.')
        expect(sentences).toContain('fib(0) is done. It gives back 0.')
        expect(sentences).toContain('fib(4) is done. It gives back 3.')
        expect(sentences).toContain('Put 3 in the variable result.')
    })

    it('explains each if check', () => {
        expect(sentences).toContain('Is 4 less than or equal to 1? No, so skip the code inside the if.')
        expect(sentences).toContain('Is 1 less than or equal to 1? Yes, so run the code inside the if.')
    })
})

describe('walkthrough of simple math', () => {
    it('looks up variables and works out each operation in order', () => {
        const sentences = walkOf('let x = 4\nlet y = x + 2 * 3').map(step => step.sentence)
        expect(sentences).toEqual(expect.arrayContaining([
            'Look up x: it is 4.',
            'Work out 2 * 3. The answer is 6.',
            'Work out 4 + 6. The answer is 10.',
            'Put 10 in the variable y.',
        ]))
    })
})
