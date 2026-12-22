import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { findJumps } from '@/core/stepViews/code'
import { parseCode } from '@/core'
import { runEngine } from '@/core/tests/run'

// `break` and `continue` say what they leave, and a loop over items says what each round takes.

const sentencesOf = (code: string) => buildStepViews(runEngine(code), code).map(view => view.sentence)

describe('a break', () => {
    it('names the loop it ends and the round it ends in', () => {
        const sentences = sentencesOf('let n = 10\nwhile (true) {\n  n = n - 4\n  if (n < 0) break\n}\n')
        expect(sentences).toContain('Next: break. It ends the while loop right away.')
        expect(sentences).toContain('The while loop stops here, in round 3.')
    })

    it('names a do-while loop', () => {
        const sentences = sentencesOf('let n = 0\ndo {\n  n++\n  if (n === 2) break\n} while (true)\n')
        expect(sentences).toContain('Next: break. It ends the do-while loop right away.')
        expect(sentences).toContain('The do-while loop stops here, in round 2.')
    })

    it('ends the loop around it, not the if it stands in', () => {
        const sentences = sentencesOf('for (const n of [1, 2, 3]) {\n  if (n === 2) {\n    break\n  }\n}\n')
        expect(sentences).toContain('Next: break. It ends the for loop right away.')
        expect(sentences).toContain('The for loop stops here, in round 2.')
    })

    it('says that the cases below a switch case do not run', () => {
        const sentences = sentencesOf('let day = 1\nlet name\nswitch (day) {\n  case 1:\n    name = "Mon"\n    break\n  default:\n    name = "?"\n}\n')
        expect(sentences).toContain('Next: break. It ends the switch, so the cases below do not run.')
        expect(sentences).toContain('The switch stops here.')
    })

    it('says only that the switch ends in its last case', () => {
        const sentences = sentencesOf('let day = 1\nlet name\nswitch (day) {\n  case 1:\n    name = "Mon"\n    break\n}\n')
        expect(sentences).toContain('Next: break. It ends the switch.')
    })

    it('ends the switch inside a loop, not the loop', () => {
        const sentences = sentencesOf('for (let i = 0; i < 2; i++) {\n  switch (i) {\n    case 0:\n      break\n  }\n}\n')
        expect(sentences).toContain('Next: break. It ends the switch.')
        expect(sentences.filter(sentence => sentence.includes('for loop stops'))).toEqual([])
    })

    it('names the loop its label names', () => {
        const sentences = sentencesOf('outer: for (const a of [1, 2]) {\n  for (const b of [1, 2]) {\n    if (b === 2) break outer\n  }\n}\n')
        expect(sentences).toContain('Next: break outer. It ends the loop named outer right away.')
        expect(sentences).toContain('The outer loop stops here, in round 1.')
    })
})

describe('a continue', () => {
    it('names the round it skips the rest of', () => {
        const sentences = sentencesOf('let count = 0\nfor (const letter of "aba") {\n  if (letter === "b") continue\n  count++\n}\n')
        expect(sentences).toContain('Next: continue. It skips the rest of round 2.')
        expect(sentences).toContain('The rest of round 2 is skipped.')
    })

    it('skips a round of the loop, not of a switch inside it', () => {
        const sentences = sentencesOf('for (let i = 0; i < 2; i++) {\n  switch (i) {\n    case 0:\n      continue\n  }\n}\n')
        expect(sentences).toContain('Next: continue. It skips the rest of round 1.')
    })

    it('names the loop its label names', () => {
        const sentences = sentencesOf('outer: for (const a of [1, 2]) {\n  for (const b of [1, 2]) {\n    if (b === 2) continue outer\n  }\n}\n')
        expect(sentences).toContain('Next: continue outer. It skips the rest of round 1 of the loop named outer.')
        expect(sentences).toContain('The rest of round 2 of the outer loop is skipped.')
    })
})

describe('what a break or a continue leaves', () => {
    it('is not a loop outside the function it is in', () => {
        const program = parseCode('for (const n of [1]) {\n  const stop = () => {\n    while (true) { break }\n  }\n}\n')
        const { jumps } = findJumps(program)
        expect([...jumps.values()].map(node => node.type)).toEqual(['WhileStatement'])
    })
})

describe('a loop over items', () => {
    it('says that an array has no more items when it ends', () => {
        const sentences = sentencesOf('const prices = [5, 12]\nfor (const price of prices) {\n  price\n}\n')
        expect(sentences).toContain('Next: go through each item of prices, one at a time.')
        expect(sentences).toContain('prices has no more items, so the loop is finished. price is gone from memory: it lived only inside the loop.')
    })

    it('speaks of the letters of a text', () => {
        const sentences = sentencesOf('const word = "hi"\nfor (const letter of word) {\n  letter\n}\n')
        expect(sentences).toContain('Next: go through each letter of word, one at a time.')
        expect(sentences).toContain('letter now holds "h", the first letter of word.')
        expect(sentences).toContain('word has no more letters, so the loop is finished. letter is gone from memory: it lived only inside the loop.')
    })

    it('speaks of the property names of an object', () => {
        const sentences = sentencesOf('const user = { name: "Ana" }\nfor (const key in user) {\n  key\n}\n')
        expect(sentences).toContain('key now holds "name", the first property name of user.')
        expect(sentences).toContain('user has no more property names, so the loop is finished. key is gone from memory: it lived only inside the loop.')
    })

    it('does not name what is not in a variable when the loop ends', () => {
        expect(sentencesOf('for (const n of [1, 2]) {\n  n\n}\n')).toContain('No more items are left, so the loop is finished. n is gone from memory: it lived only inside the loop.')
    })

    it('does not say that nothing is left when a break ended the loop', () => {
        const sentences = sentencesOf('const prices = [5, 12]\nfor (const price of prices) {\n  break\n}\n')
        expect(sentences).toContain('The loop is finished. price is gone from memory: it lived only inside the loop.')
    })
})

describe('a switch', () => {
    it('is named where the code goes inside it and leaves it', () => {
        const sentences = sentencesOf('let day = 3\nswitch (day) {\n  case 1:\n    day = 0\n    break\n  case 3:\n    day = 9\n}\n')
        expect(sentences).toContain('Go inside the switch.')
        expect(sentences).toContain('Look at case 1.')
        expect(sentences).toContain('Look at case 3.')
        expect(sentences).toContain('Leave the switch.')
    })
})
