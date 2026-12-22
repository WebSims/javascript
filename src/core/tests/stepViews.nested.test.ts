import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { findJumps } from '@/core/stepViews/code'
import { parseCode } from '@/core'
import { runEngine } from '@/core/tests/run'

// Loops written inside each other say which loop a sentence is about, a return inside a loop
// says that it ends the loop, and a `?.` says where it stopped and why.

const sentencesOf = (code: string) => buildStepViews(runEngine(code), code).map(view => view.sentence)

const GRID = 'let sum = 0\nfor (let row = 0; row < 2; row++) {\n  for (let col = 0; col < 2; col++) {\n    sum += col\n  }\n}\n'

describe('a loop inside a loop', () => {
    it('finds the outer, the middle and the inner loop of a function', () => {
        const program = parseCode('while (a) {\n  for (;;) {\n    do {} while (b)\n  }\n  const run = () => {\n    for (const n of list) {}\n  }\n}\nfor (const n of list) {}\n')
        const { nests } = findJumps(program)
        expect([...nests].map(([loop, place]) => `${loop.type} ${place}`)).toEqual(['WhileStatement outer', 'ForStatement middle', 'DoWhileStatement inner'])
    })

    it('says which loop starts a round', () => {
        const sentences = sentencesOf(GRID)
        expect(sentences).toContain('Is 0 less than 2? Yes, so it is true. Round 1 of the outer loop starts.')
        expect(sentences).toContain('Is 1 less than 2? Yes, so it is true. Round 2 of the inner loop starts.')
    })

    it('says which loop a round is over in', () => {
        const sentences = sentencesOf(GRID)
        expect(sentences).toContain('Round 1 of the inner loop is over. The for loop runs its last part, col++.')
        expect(sentences).toContain('Round 2 of the outer loop is over. The for loop runs its last part, row++.')
    })

    it('says which loop starts and which one ends', () => {
        const sentences = sentencesOf(GRID)
        expect(sentences).toContain('Start the outer loop. Make room for row. It lives only inside the for loop.')
        expect(sentences).toContain('Start the inner loop. Make room for col. It lives only inside the for loop.')
        expect(sentences).toContain('Is 2 less than 2? No, so it is false. The inner loop ends after 2 rounds.')
        expect(sentences).toContain('The inner loop is finished. col is gone from memory: it lived only inside the loop.')
        expect(sentences).toContain('Is 2 less than 2? No, so it is false. The outer loop ends after 2 rounds.')
        expect(sentences).toContain('The outer loop is finished. row is gone from memory: it lived only inside the loop.')
    })

    it('says that a break ends only the inner loop', () => {
        const sentences = sentencesOf('for (let i = 0; i < 2; i++) {\n  for (const t of [1, 2, 3]) {\n    if (t === 2) break\n  }\n}\n')
        expect(sentences).toContain('Next: break. It ends the inner loop right away. The outer loop goes on.')
        expect(sentences).toContain('The inner loop stops here, in round 2.')
    })

    it('says which round a continue skips', () => {
        const sentences = sentencesOf('for (let i = 0; i < 1; i++) {\n  for (const t of [1, 2]) {\n    if (t === 1) continue\n  }\n}\n')
        expect(sentences).toContain('Next: continue. It skips the rest of round 1 of the inner loop.')
        expect(sentences).toContain('The rest of round 1 of the inner loop is skipped.')
    })

    it('says which loop has no more items', () => {
        const sentences = sentencesOf('const grid = [[1], [2]]\nfor (const row of grid) {\n  for (const cell of row) {\n    cell\n  }\n}\n')
        expect(sentences).toContain('row has no more items, so the inner loop is finished. cell is gone from memory: it lived only inside the loop.')
        expect(sentences).toContain('grid has no more items, so the outer loop is finished. row is gone from memory: it lived only inside the loop.')
    })

    it('keeps the plain words for a loop on its own', () => {
        const sentences = sentencesOf('for (let i = 0; i < 2; i++) {\n  i\n}\nconst twice = n => {\n  for (const t of [n]) {\n    t\n  }\n}\nfor (const n of [1]) {\n  twice(n)\n}\n')
        expect(sentences.filter(sentence => /\b(inner|outer) loop\b/.test(sentence))).toEqual([])
        expect(sentences).toContain('Is 0 less than 2? Yes, so it is true. Round 1 starts.')
        expect(sentences).toContain('Is 2 less than 2? No, so it is false. The loop ends after 2 rounds.')
        expect(sentences).toContain('The loop is finished. i is gone from memory: it lived only inside the loop.')
    })
})

describe('a return inside a loop', () => {
    const code = 'function findEven(list) {\n  for (const n of list) {\n    if (n % 2 === 0) return n\n  }\n  return null\n}\nfindEven([3, 6, 7])\n'

    it('says that the return ends the loop', () => {
        const sentences = sentencesOf(code)
        expect(sentences).toContain('The return ends the loop too. n is gone from memory: it lived only inside the loop.')
        expect(sentences).not.toContain('The loop is finished. n is gone from memory: it lived only inside the loop.')
    })

    it('says so for each loop the return leaves', () => {
        const sentences = sentencesOf('function find(grid) {\n  for (const row of grid) {\n    for (const cell of row) {\n      if (cell > 2) return cell\n    }\n  }\n}\nfind([[1, 2], [3]])\n')
        expect(sentences).toContain('The return ends the inner loop too. cell is gone from memory: it lived only inside the loop.')
        expect(sentences).toContain('The return ends the outer loop too. row is gone from memory: it lived only inside the loop.')
    })

    it('says that an error ends the loop', () => {
        const sentences = sentencesOf('try {\n  for (const n of [1]) {\n    n.go()\n  }\n} catch (error) {}\n')
        expect(sentences).toContain('The error ends the loop too. n is gone from memory: it lived only inside the loop.')
    })
})

describe('a ?. that finds no value', () => {
    const USER = 'const user = { name: "Ana", pet: null, tags: ["a"] }\n'

    it('says where it stopped and what it did not look for, in one step', () => {
        const sentences = sentencesOf(`${USER}const name = user.pet?.name\n`)
        expect(sentences).toContain('user.pet is null, so the ?. does not look for name: user.pet?.name is undefined, not an error.')
        expect(sentences.filter(sentence => sentence.includes('user.pet?.name is undefined'))).toHaveLength(1)
        expect(sentences.some(sentence => sentence.startsWith('null?.'))).toBe(false)
    })

    it('says so for a variable that holds undefined', () => {
        const sentences = sentencesOf('let nick\nconst size = nick?.length\n')
        expect(sentences).toContain('nick is undefined, so the ?. does not look for length: nick?.length is undefined, not an error.')
    })

    it('says that a ?.() calls nothing', () => {
        const sentences = sentencesOf(`${USER}const said = user.speak?.()\n`)
        expect(sentences).toContain('user.speak is undefined, so the ?. calls nothing: user.speak?.() is undefined, not an error.')
        expect(sentences.some(sentence => sentence.includes('undefined?.()'))).toBe(false)
    })

    it('says that a ?.[ ] does not look inside', () => {
        const sentences = sentencesOf(`${USER}const first = user.list?.[0]\n`)
        expect(sentences).toContain('user.list is undefined, so the ?. does not look inside: user.list?.[0] is undefined, not an error.')
    })

    it('says that the rest of a longer chain is skipped', () => {
        const sentences = sentencesOf(`${USER}const first = user.pet?.name.first\nconst size = user.pet?.name?.length\n`)
        expect(sentences).toContain('user.pet is null, so the ?. skips the rest: user.pet?.name.first is undefined, not an error.')
        expect(sentences).toContain('user.pet is null, so the ?. skips the rest: user.pet?.name?.length is undefined, not an error.')
    })

    it('names the second ?. when the first one found a value', () => {
        const sentences = sentencesOf('const user = { pet: { name: null } }\nconst size = user.pet?.name?.length\n')
        expect(sentences).toContain('user.pet?.name is null, so the ?. does not look for length: user.pet?.name?.length is undefined, not an error.')
    })

    it('stays short before a ??, which says what comes of the undefined', () => {
        const sentences = sentencesOf(`${USER}const age = user.pet?.age ?? 1\n`)
        expect(sentences).toContain('user.pet is null, so the ?. does not look for age: user.pet?.age is undefined. That is no value, so the ?? goes on to the right side.')
        expect(sentences).toContain('undefined ?? 1 is 1.')
    })

    it('says why a ?? after a chain that went through skips its right side', () => {
        const sentences = sentencesOf(`${USER}const count = user.tags?.length ?? 0\n`)
        expect(sentences).toContain('user.tags?.length is 1: the array has 1 item. That is a value, so the ?? skips the right side.')
    })

    it('reads a chain that goes through like any other read', () => {
        const sentences = sentencesOf(`${USER}const size = user.name?.length\nconst tag = user.tags?.[0]\n`)
        expect(sentences).toContain('user.name?.length is 3: the text has 3 characters.')
        expect(sentences.filter(sentence => sentence.includes('so the ?.'))).toEqual([])
    })
})
