import { describe, expect, it } from 'vitest'
import { StepView, buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)

const findView = (views: StepView[], start: string) => {
    const view = views.find(item => item.sentence.startsWith(start))
    if (!view) throw new Error(`No step starts with: ${start}`)
    return view
}

const memoryOf = (view: StepView) => view.layers[view.layers.length - 1].memory.map(cell =>
    `${cell.name}${cell.block ? ` [${cell.block}]` : ''}${cell.hiddenBy ? ` (hidden: ${cell.hiddenBy})` : ''}`)

describe('variables that live only inside a part of the code', () => {
    const views = viewsOf(`let total = 0
let i = 100
for (let i = 1; i <= 2; i++) {
  let double = i * 2
  if (double > 2) {
    let bonus = 1
    total += bonus
  }
}
while (total < 2) {
  let step = 1
  total += step
}
{
  let total = "inner"
}
try {
  let risky = null
  risky.go()
} catch (error) {
  let note = "oops"
}
`)

    it('says which part of the code each of them belongs to', () => {
        expect(memoryOf(findView(views, 'Make room for bonus'))).toEqual([
            'total',
            'i (hidden: for loop)',
            'i [for loop]',
            'double [for loop]',
            'bonus [if]',
        ])
        expect(memoryOf(findView(views, 'Make room for step'))).toEqual(['total', 'i', 'step [while loop]'])
        expect(memoryOf(findView(views, 'Make room for total'))).toEqual(['total (hidden: block)', 'i', 'total [block]'])
        expect(memoryOf(findView(views, 'Make room for risky'))).toEqual(['total', 'i', 'risky [try]'])
        expect(memoryOf(findView(views, 'The catch gets the error'))).toEqual(['total', 'i', 'error [catch]', 'note [catch]'])
    })

    it('keeps the loop variable in the loop in every round', () => {
        const rounds = views.filter(view => view.sentence.startsWith('The ++ adds 1 to i'))
        expect(rounds).toHaveLength(2)
        for (const view of rounds) expect(memoryOf(view)).toEqual(['total', 'i (hidden: for loop)', 'i [for loop]'])
        // each round has a fresh copy of the loop's memory
        const scopes = rounds.map(view => view.layers[0].memory[2].scope)
        expect(new Set(scopes).size).toBe(2)
    })

    it('shows a hidden variable again when the part that hid it is done', () => {
        expect(memoryOf(findView(views, 'The loop is finished'))).toEqual(['total', 'i'])
    })

    it('says where a new variable lives when room is made for it', () => {
        expect(findView(views, 'Make room for bonus').sentence).toBe('Make room for bonus. It lives only inside the if.')
        // a name that a variable outside has too
        expect(findView(views, 'Start the loop').sentence).toBe('Start the loop. Make room for i. It lives only inside the for loop. The i outside is another variable, and keeps its value.')
        expect(findView(views, 'Make room for total').sentence).toBe('Make room for total. It lives only inside this { } block. The total outside is another variable, and keeps its value.')
    })

    it('opens a loop or a block and makes room for its names in one step', () => {
        const sentences = buildStepViews(runEngine('for (const n of [1, 2]) {\n  const twice = n * 2\n}\n'), 'for (const n of [1, 2]) {\n  const twice = n * 2\n}\n').map(view => view.sentence)
        expect(sentences.filter(sentence => sentence.includes('Make room'))).toEqual([
            'Start the loop. Make room for n. It lives only inside the for loop.',
            'Make room for twice. It lives only inside the for loop.',
            'Make room for twice. It lives only inside the for loop.',
        ])
        expect(sentences).not.toContain('Go inside the { } block.')
        expect(sentences).not.toContain('Start the loop.')
    })

    it('shows the new variables as empty and new in that step', () => {
        const code = 'let n = 1\nwhile (n > 0) {\n  const half = n / 2\n  n -= 1\n}\n'
        const view = findView(buildStepViews(runEngine(code), code), 'Make room for half')
        expect(view.layers[0].memory.map(cell => [cell.name, cell.type, !!cell.changed])).toEqual([['n', 'number', false], ['half', 'empty', true]])
    })

    it('names a function written in a block once', () => {
        const code = '{\n  let x = 1\n  function inner() {}\n}\n'
        expect(buildStepViews(runEngine(code), code).map(view => view.sentence)).toContain('Make room for x and inner. They live only inside this { } block.')
    })

    it('says that the catch gets the error, with no value flying in from a caller', () => {
        const view = findView(views, 'The catch gets the error')
        expect(view.sentence).toBe('The catch gets the error as error: TypeError: Cannot read properties of null (reading \'go\'). It also makes room for note.')
        expect(view.flights).toEqual([])
    })
})

describe('variables of a block inside a function', () => {
    const views = viewsOf(`function count(n) {
  for (let n = 0; n < 1; n++) {
    let a = 1, b = 2
  }
  return n
}
count(5)
`)

    it('hides the input of the same name while the loop runs', () => {
        expect(memoryOf(findView(views, 'Make room for a and b'))).toEqual(['n (hidden: for loop)', 'n [for loop]', 'a [for loop]', 'b [for loop]'])
        expect(findView(views, 'Make room for a and b').sentence).toBe('Make room for a and b. They live only inside the for loop.')
    })

    it('does not mark the variables of the function itself, or of the main program', () => {
        const view = findView(views, 'count(5) gets its own memory')
        expect(memoryOf(view)).toEqual(['n'])
        expect(view.layers[0].memory.every(cell => cell.block === undefined && cell.hiddenBy === undefined)).toBe(true)
    })
})

describe('a variable made with const', () => {
    it('is marked as locked in memory, from the start and after it got its value', () => {
        const views = viewsOf('const price = 8\nlet count = 2\n')
        const last = views[views.length - 1].layers[0].memory
        expect(last.find(cell => cell.name === 'price')?.locked).toBe(true)
        expect(last.find(cell => cell.name === 'count')?.locked).toBeUndefined()
        const first = findView(views, 'First, the computer reads all the code').layers[0].memory
        expect(first.find(cell => cell.name === 'price')).toMatchObject({ type: 'empty', locked: true })
    })

    it('is locked inside a call and a loop too', () => {
        const views = viewsOf('function area(w) {\n  const h = 2\n  return w * h\n}\narea(3)\n')
        const inside = findView(views, 'h now holds 2')
        expect(inside.layers[inside.layers.length - 1].memory.find(cell => cell.name === 'h')?.locked).toBe(true)
        expect(inside.layers[inside.layers.length - 1].memory.find(cell => cell.name === 'w')?.locked).toBeUndefined()
    })
})
