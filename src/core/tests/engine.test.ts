import { describe, expect, it } from 'vitest'
import { engineGlobals, nodeGlobals } from '@/core/tests/run'

const FIBONACCI = `function fib(n) {
  if (n <= 1) {
    return n
  }
  return fib(n - 1) + fib(n - 2)
}
`

const expectSameAsNode = (code: string, names: string[]) => {
    expect(engineGlobals(code, names)).toEqual(nodeGlobals(code, names))
}

describe('engine matches real JavaScript', () => {
    it.each([0, 1, 2, 3, 4, 5, 7])('fib(%i)', (n) => {
        expectSameAsNode(`${FIBONACCI}let result = fib(${n})`, ['result'])
    })

    it('runs only the matching branch of if / else if / else', () => {
        const code = `
const pick = (age) => {
  let label = "none"
  if (age >= 18) {
    label = "adult"
  } else if (age > 12) {
    label = "teen"
  } else {
    label = "child"
  }
  return label
}
let a = pick(30)
let b = pick(15)
let c = pick(5)
`
        expectSameAsNode(code, ['a', 'b', 'c'])
    })

    it('adds numbers in a for loop', () => {
        expectSameAsNode('let sum = 0\nfor (let i = 1; i <= 5; i++) { sum = sum + i }', ['sum'])
    })

    it('works out math in the right order', () => {
        expectSameAsNode('let x = 4\nlet y = x + 2 * 3\nlet z = (x + 2) * 3', ['x', 'y', 'z'])
    })
})
