import { describe, expect, it } from 'vitest'
import { StepView, createStepViews } from '@/core/stepViews'
import { findLayer, getCallAt, getStepOut, getStepOver } from '@/core/runTree'
import { runEngine } from '@/core/tests/run'

// A generator's call pauses at every yield and goes on later. It is one call and one card all
// along: off the stack while it is paused, back on it when it is woken up.

const COUNT = `function* count() {
  let n = 1
  while (n < 3) {
    yield n
    n++
  }
}
function take(it) {
  return it.next().value
}
const it = count()
const a = take(it)
for (const x of it) {
  console.log(x)
}
const never = count()
never.next()
`

const steps = runEngine(COUNT)
const run = createStepViews(steps, COUNT)
const views = steps.map((_, index) => run.at(index) as StepView)
const { tree } = run
const calls = [...tree.calls.values()]
const [first, never] = calls.filter(call => call.title === 'count()')
const taker = calls.find(call => call.title === 'take(generator)')
const findStep = (sentence: string, from = 0) => {
    const view = views.slice(from).find(item => item.sentence === sentence)
    if (!view) throw new Error(`No step says: ${sentence}`)
    return view
}

describe('the views of a call that pauses', () => {
    it('keeps one call for a generator, however often it is woken up', () => {
        expect(calls.map(call => call.title)).toEqual(['Main program', 'count()', 'take(generator)', 'count()'])
        expect(first.pauses).toHaveLength(3)
        expect(first.parentId).toBe(tree.rootId)
    })

    it('pauses the card before its first line when a generator function is called', () => {
        const view = views[(first.pauses as number[])[0]]
        expect(view.sentence).toBe('count() is a generator function, so its code does not run yet. Its card pauses before the first line, and the main program gets a generator to wake it with.')
        expect(view.layers.map(layer => layer.title)).toEqual(['Main program'])
        expect(view.paused.get(first.id)?.status).toBe('paused')
        expect(views[view.index + 2].sentence).toBe('it now holds a generator.')
    })

    it('puts the card back on the stack when next() wakes it up, above the call that woke it', () => {
        const view = findStep('it.next() starts count(): its code runs from the first line. take(generator) waits until it pauses or ends.')
        expect(view.layers.map(layer => `${layer.title} ${layer.status}`)).toEqual(['Main program waiting', 'take(generator) waiting', 'count() running'])
        expect(view.paused.has(first.id)).toBe(false)
        // It is as deep on the stack as it stands now, not as deep as where it was made.
        expect(findLayer(view, first.id)?.depth).toBe(2)
        expect(first.depth).toBe(1)
    })

    it('hands the value of a yield to the code that asked, and keeps the memory', () => {
        const view = findStep('count() pauses at this yield and hands 1 to take(generator). Its memory stays as it is.')
        const paused = view.paused.get(first.id)
        expect(paused?.memory.map(cell => `${cell.name} = ${cell.value}`)).toEqual(['n = 1'])
        expect(paused?.focus && COUNT.slice(...paused.focus)).toBe('yield n')
        expect(view.flights).toMatchObject([{ kind: 'answer', text: '1', from: { layerId: first.id, place: 'code' }, to: { layerId: taker?.id, place: 'code' } }])
        expect(views[view.index + 1].sentence).toBe('generator.next() is { value: 1, done: false }.')
    })

    it('marks the yield it goes on from when a loop wakes it up', () => {
        const view = findStep('The loop asks for the next item: count() wakes up and goes on right after its yield. The main program waits until it pauses again or ends.')
        const layer = findLayer(view, first.id)
        expect(layer?.focus && COUNT.slice(...layer.focus)).toBe('yield n')
        expect(layer?.depth).toBe(1)
        const handed = findStep('count() pauses at this yield and hands 2 to the loop. Its memory stays as it is.')
        expect(handed.flights).toMatchObject([{ kind: 'answer', text: '2', to: { layerId: tree.rootId } }])
    })

    it('shows the same paused card at every step until something changes on it', () => {
        const [, second, third] = first.pauses as number[]
        const paused = views[second].paused.get(first.id)
        // from the step after the hand-over: the value that flew is not new any more
        for (let index = second + 2; index < third; index++) {
            const at = views[index].paused.get(first.id)
            if (at) expect(at).toBe(views[second + 1].paused.get(first.id))
        }
        expect(paused && getCallAt(run, views[second], first.id)).toBe(paused)
    })

    it('finishes the card when the generator ends', () => {
        const view = findStep('The count() card is finished: this generator has nothing more to hand over.')
        expect(view.index).toBe(first.lastStep + 1)
        expect(view.paused.has(first.id)).toBe(false)
        expect(getCallAt(run, views[view.index + 1], first.id)?.status).toBe('done')
    })

    it('keeps a generator that is never finished paused to the end', () => {
        const last = views[views.length - 1]
        expect(last.paused.get(never.id)?.status).toBe('paused')
        expect(never.lastStep).toBe(views.length - 1)
        expect(getCallAt(run, last, never.id)).toBe(last.paused.get(never.id))
        expect(run.lastOf(never.id)?.status).toBe('paused')
        expect(last.sentence).toBe('Done! it is a generator, a is 1, never is a generator.')
    })

    it('skips a woken call up to its next pause', () => {
        const wake = findStep('it.next() starts count(): its code runs from the first line. take(generator) waits until it pauses or ends.')
        const pause = (first.pauses as number[])[1]
        expect(getStepOver(run, wake.index - 1)).toBe(pause)
        expect(getStepOut(run, wake.index + 3)).toBe(pause)
        // the last time it is woken up it ends
        const lastWake = views.filter(view => view.sentence.startsWith('The loop asks for the next item')).pop()
        expect(lastWake && getStepOut(run, lastWake.index)).toBe(first.lastStep + 1)
    })
})

describe('the sentences of a generator', () => {
    const sentencesOf = (code: string) => {
        const engineSteps = runEngine(code)
        const made = createStepViews(engineSteps, code)
        return engineSteps.map((_, index) => (made.at(index) as StepView).sentence)
    }

    it('says what a value sent in with next() becomes', () => {
        const sentences = sentencesOf('function* ask() {\n  const name = yield "who?"\n  return name\n}\nconst it = ask()\nit.next()\nconst last = it.next("Ana")\n')
        expect(sentences).toContain('it.next("Ana") wakes ask() up: it goes on right after its yield. The main program waits until it pauses again or ends.')
        expect(sentences).toContain('The yield becomes "Ana": the value that next() sent in.')
    })

    it('says when return() and throw() wake it up', () => {
        const sentences = sentencesOf('function* numbers() {\n  try {\n    yield 1\n    yield 2\n  } catch (error) {\n    yield 3\n  }\n}\nconst a = numbers()\na.next()\na.throw(new Error("stop"))\na.return(7)\n')
        expect(sentences.some(sentence => sentence.includes('wakes numbers() up with an error, thrown at the place where it paused.'))).toBe(true)
        expect(sentences).toContain('a.return(7) tells numbers() to stop: it wakes up only to return from where it paused.')
        expect(sentences).toContain('numbers() was told to stop, so it returns from this yield with 7.')
    })

    it('says how yield* hands the items of another generator on', () => {
        const sentences = sentencesOf('function* inner() {\n  yield 1\n  return "end"\n}\nfunction* outer() {\n  const got = yield* inner()\n  yield got\n}\nconst list = [...outer()]\n')
        expect(sentences).toContain('The yield* in outer() asks for the next item: inner() starts running from its first line. outer() waits until it pauses or ends.')
        expect(sentences).toContain('inner() pauses at this yield and hands 1 to the yield* in outer(). Its memory stays as it is.')
        expect(sentences).toContain('outer() pauses at this yield and hands the item 1 to the spread. Its memory stays as it is.')
        expect(sentences).toContain('inner() has no more items. What it returned, "end", becomes the value of the yield*.')
        expect(sentences.every(sentence => sentence.length > 0)).toBe(true)
    })
})
