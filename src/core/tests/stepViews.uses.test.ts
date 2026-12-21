import { describe, expect, it } from 'vitest'
import { createStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const CODE = `const cart = { items: 0 }
const prices = [4, 10]
const other = { kept: true }

function add(n) {
  cart.items = cart.items + n
}

function sum(list) {
  let total = 0
  for (const price of list) total += price
  return total
}

function make() {
  const fresh = { made: true }
  return fresh
}

function double(n) {
  return n * 2
}

add(2)
const all = sum(prices)
const made = make()
const twice = double(4)
`

const views = createStepViews(runEngine(CODE), CODE)
const callOf = (title: string) => {
    const call = [...views.tree.calls.values()].find(item => item.title.startsWith(title))
    if (!call) throw new Error(`No call starts with: ${title}`)
    return call
}
// the ref of the object a variable of the main program links to when the run is over
const refOf = (name: string) => views.at(views.length - 1)?.layers[0].memory.find(cell => cell.name === name)?.ref as number

describe('the objects a call uses', () => {
    it('are the ones it reads or changes', () => {
        expect([...callOf('add').objects ?? []]).toEqual([refOf('cart')])
    })

    it('are the ones its variables link to', () => {
        expect(callOf('sum').objects?.has(refOf('prices'))).toBe(true)
        expect(callOf('sum').objects?.has(refOf('cart'))).toBe(false)
    })

    it('are the ones it makes', () => {
        expect(callOf('make').objects?.has(refOf('made'))).toBe(true)
        expect(callOf('make').objects?.has(refOf('other'))).toBe(false)
    })

    it('are none for a call that works with plain values', () => {
        expect(callOf('double').objects).toBeUndefined()
    })
})
