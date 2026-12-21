import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { StepView, createStepViews } from '@/core/stepViews'
import { getCallAt } from '@/core/runTree'
import { runEngine } from '@/core/tests/run'

// Code that runs later, as the run view shows it: promises among the objects, the queues of
// the event loop, an async call that leaves the stack at an await, and a sentence for each step.

const read = (code: string) => {
    const steps = runEngine(code)
    const run = createStepViews(steps, code)
    const views = steps.map((_, index) => run.at(index) as StepView)
    const findStep = (start: string, from = 0) => {
        const view = views.slice(from).find(item => item.sentence.startsWith(start))
        if (!view) throw new Error(`No step says: ${start}`)
        return view
    }
    return { steps, run, views, findStep }
}

const GREET = `const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
async function greet(name) {
  console.log('Hello')
  await sleep(1000)
  return 'Bye ' + name
}
greet('Ana').then(text => console.log(text))
console.log('end')
`

describe('the views of an async function', () => {
    const { run, views, findStep } = read(GREET)
    const greet = [...run.tree.calls.values()].find(call => call.title === 'greet("Ana")')
    if (!greet) throw new Error('No call of greet')

    it('takes the card off the stack at the await, and gives the caller a promise', () => {
        const view = findStep('greet("Ana") pauses at this await.')
        expect(view.sentence).toBe('greet("Ana") pauses at this await. The promise it waits for is still pending. The main program gets a promise for its answer and goes on.')
        expect(view.layers.map(layer => layer.title)).toEqual(['Main program'])
        expect(view.paused.get(greet.id)?.status).toBe('paused')
        expect(view.layers[0].subs.map(sub => sub.type)).toEqual(['promise'])
        expect(greet.pauses).toEqual([view.index])
    })

    it('lists the timer while it waits, with the time it is due at', () => {
        const view = findStep('A timer is set: resolve runs after 1000 ms.')
        expect(view.queues).toEqual({
            jobs: [],
            timers: [{ id: 1, label: 'setTimeout: resolve', time: 1000, isNew: true }],
            clock: 0,
            running: 'main',
        })
        expect(views[view.index + 1].queues?.timers[0].isNew).toBe(false)
    })

    it('says when the event loop takes over, and moves the clock to the timer', () => {
        const view = findStep('The main program is done.')
        expect(view.sentence).toBe('The main program is done. Now the event loop runs what waits, one at a time. The microtask queue is empty, so the clock jumps to 1000 ms. A timer is due: it calls resolve().')
        expect(view.queues?.clock).toBe(1000)
        expect(view.queues?.running).toMatchObject({ label: 'setTimeout: resolve' })
        expect(view.queues?.timers).toEqual([])
    })

    it('puts the rest of the function in the microtask queue when its promise is fulfilled', () => {
        const view = findStep('The promise made by new Promise is fulfilled with undefined.')
        expect(view.sentence).toBe('The promise made by new Promise is fulfilled with undefined. The rest of greet("Ana") waited for it and goes to the microtask queue.')
        expect(view.queues?.jobs.map(job => [job.label, job.isNew])).toEqual([['rest of greet("Ana")', true]])
        expect(view.objects.map(object => [object.type, object.from, object.status])).toEqual([
            ['promise', 'greet()', 'pending'],
            ['promise', 'new Promise', 'fulfilled'],
            ['promise', 'then()', 'pending'],
        ])
        expect(view.objects[1].entries).toMatchObject([{ key: 'value', text: 'undefined', changed: true }])
    })

    it('brings the card back when its turn comes, and the await gets the value', () => {
        const view = findStep('Next from the microtask queue: the rest of greet("Ana").')
        expect(view.sentence).toBe('Next from the microtask queue: the rest of greet("Ana"). The promise it waited for is fulfilled: it goes on right after its await.')
        expect(view.layers.map(layer => `${layer.title} ${layer.status}`)).toEqual(['Main program waiting', 'greet("Ana") running'])
        expect(view.paused.size).toBe(0)
        expect(views[view.index + 1].sentence).toBe('The await becomes undefined: the value the promise was fulfilled with.')
    })

    it('sends the answer of the function into its promise, and the callback of then to the queue', () => {
        const closed = findStep('The greet("Ana") card is finished.')
        expect(closed.sentence).toBe('The greet("Ana") card is finished. Its answer, "Bye Ana", goes into the promise of greet("Ana").')
        expect(closed.flights).toEqual([])
        expect(views[closed.index + 1].sentence).toBe('The promise of greet("Ana") is fulfilled with "Bye Ana". The function given to then waited for it and goes to the microtask queue.')
        expect(views[closed.index + 2].sentence).toBe('Next from the microtask queue: the function given to then. It gets "Bye Ana", the value of the promise it waited for.')
        expect(views[closed.index + 3].sentence).toBe('The event loop calls function("Bye Ana").')
        expect(getCallAt(run, views[closed.index + 3], greet.id)?.status).toBe('done')
    })

    it('ends with nothing left to run', () => {
        const last = views[views.length - 1]
        expect(last.queues).toEqual({ jobs: [], timers: [], clock: 1000, running: null })
        expect(last.output).toEqual(['Hello', 'end', 'Bye Ana'])
        expect(run.types.has('promise')).toBe(true)
        expect(run.usesQueues).toBe(true)
    })
})

describe('the views of promises', () => {
    it('shows no queues for a program in which nothing waits', () => {
        const { run, views } = read('const a = 1\nconsole.log(a)\n')
        expect(run.usesQueues).toBe(false)
        expect(views.every(view => view.queues === null)).toBe(true)
    })

    it('says what then, catch and finally do with a promise that is rejected', () => {
        const { views, findStep } = read(`const p = new Promise((resolve, reject) => {
  reject(new Error('no luck'))
  resolve(1)
})
p.then(value => value * 2)
  .catch(error => 'saved: ' + error.message)
  .finally(() => console.log('done'))
`)
        findStep('The promise made by new Promise is rejected with Error: no luck. Nothing waits for it yet: a catch can still take the error.')
        findStep('This promise was settled before, so resolve changes nothing.')
        findStep('p now holds a promise rejected with Error: no luck.')
        findStep('The promise is rejected already, and this then has no function for that. then gives back a new promise: the error will pass on to it.')
        findStep('catch keeps the function for later: it runs only if the promise is rejected.')
        findStep('finally keeps the function for later: it runs when the promise is done, fulfilled or rejected.')
        findStep('The promise that then gave back is rejected with Error: no luck. The function given to catch waited for it and goes to the microtask queue.')
        findStep('Next from the microtask queue: the function given to catch. It gets the error of the promise it waited for, Error: no luck.')
        findStep('The function(object) card is finished. Its answer, "saved: no luck", goes into the promise that catch gave back.')
        findStep('The function() card is finished. finally does not use its answer: it passes on what the promise had.')
        findStep('The promise that finally gave back is fulfilled with "saved: no luck". Nothing waits for it.')
        // JavaScript's own promises, which finally makes on the way, are not among the objects.
        const promises = views[views.length - 1].objects.filter(object => object.type === 'promise')
        expect(promises.map(object => object.from)).toEqual(['new Promise', 'then()', 'catch()', 'finally()'])
        const rejected = promises[0]
        expect(rejected.status).toBe('rejected')
        expect(rejected.entries).toMatchObject([{ key: 'error', type: 'object' }])
    })

    it('says that an await waits a turn, and where its error goes', () => {
        const { findStep } = read(`async function load(id) {
  if (id < 0) throw new Error('bad id')
  const a = await 5
  return a + id
}
async function main() {
  try {
    await load(-1)
  } catch (error) {
    console.log(error.message)
  }
  await load(1)
}
main()
`)
        findStep('A new card opens for main(). It is an async function: it runs like any other call until its first await.')
        findStep('An error ends load(-1). It goes into the promise of load(-1), not to the code that called it.')
        findStep('The promise of load(-1) is rejected with Error: bad id. Nothing waits for it yet: a catch can still take the error.')
        findStep('main() pauses at this await. The promise is done already, but an await always waits a turn. ')
        findStep('The main program is done. Now the event loop runs what waits, one at a time. Next from the microtask queue: the rest of main(). The promise it waited for was rejected: its await throws the error.')
        findStep('The promise was rejected, so the await throws its error here.')
        findStep('load(1) pauses at this await. An await always waits a turn, even for a ready value: the rest of load(1) goes to the microtask queue.')
        findStep('main() pauses at this await again. The promise it waits for is still pending. The event loop goes on with what waits next.')
        findStep('The await becomes 5.')
    })

    it('says what timers do, in the order of the clock', () => {
        const { views, findStep } = read(`let count = 0
const id = setInterval(function tick() {
  count++
  if (count === 2) clearInterval(id)
}, 100)
setTimeout(console.log, 150, 'between')
queueMicrotask(() => console.log('micro'))
`)
        const set = findStep('A timer is set: tick runs every 100 ms, until clearInterval stops it.')
        expect(views[set.index].queues?.timers.map(timer => timer.label)).toEqual(['setInterval: tick'])
        findStep('The function goes to the microtask queue. It runs right after this code, before any timer.')
        findStep('The main program is done. Now the event loop runs what waits, one at a time. Next from the microtask queue: the function given to queueMicrotask')
        findStep('The microtask queue is empty, so the clock jumps to 100 ms. A timer is due: tick runs now.')
        findStep('The event loop calls tick().')
        findStep('The tick() card is finished. Nothing uses its answer.')
        findStep('The microtask queue is empty, so the clock jumps to 150 ms. A timer is due: it calls console.log("between"). It prints between.')
        findStep('The timer is stopped: its function will not run again.')
        expect(views[views.length - 1].output).toEqual(['micro', 'between'])
    })

    it('says what stops the program when nothing catches a rejected promise', () => {
        const { views } = read("Promise.reject(new Error('lost'))\nconsole.log('still runs')\n")
        expect(views[views.length - 1].sentence).toBe('The program stopped: a promise was rejected with Error: lost, and nothing caught it.')
    })

    it('prints a promise the way Node does', () => {
        const { views } = read(`const waiting = new Promise(() => {})
console.log(Promise.resolve(1), waiting)
const failed = Promise.reject('no')
failed.catch(() => {})
console.log(failed)
`)
        expect(views[views.length - 1].output).toEqual(['Promise { 1 } Promise { <pending> }', 'Promise { <rejected> "no" }'])
    })
})

// Every step of every program with code that runs later says something, in words of its own.
describe('the sentences of the async examples', () => {
    const EXAMPLES_DIR = path.resolve(__dirname, '../../examples')
    it.each(['event-loop', 'promise', 'async-await'])('%s', name => {
        const { views } = read(fs.readFileSync(path.join(EXAMPLES_DIR, name, 'main.js'), 'utf8'))
        for (const view of views) {
            expect(view.sentence).not.toBe('')
            expect(view.sentence).not.toMatch(/\{\}|\bobject\.then\b|generator|yield/)
        }
    })
})

describe('the main program at an await of its own', () => {
    const TEA = `const wait = ms => new Promise(done => setTimeout(done, ms))
setTimeout(() => console.log('phone'), 50)
await wait(100)
const cups = 1 + await 1
console.log(cups)
`

    it('pauses on its card while the event loop runs what waits', () => {
        const { views, findStep } = read(TEA)
        const pause = findStep('The main program pauses at this await.')
        expect(pause.sentence).toBe('The main program pauses at this await. The promise it waits for is still pending. Meanwhile the event loop runs what waits.')
        expect(pause.layers.map(layer => [layer.id, layer.status])).toEqual([[0, 'paused']])
        expect(pause.queues?.running).toBe('waits')
        // The timer's function opens on top of the main program, which keeps waiting.
        const job = findStep('The microtask queue is empty, so the clock jumps to 50 ms', pause.index)
        expect(job.sentence).not.toContain('The main program has no more lines')
        const closed = findStep('The function() card is finished.', job.index)
        expect(closed.layers.map(layer => [layer.id, layer.status])).toEqual([[0, 'paused']])
        expect(views[closed.index].queues?.timers.map(timer => timer.label)).toEqual(['setTimeout: resolve'])
    })

    it('goes on from the microtask queue, and waits a turn also for a plain value', () => {
        const { findStep } = read(TEA)
        const settle = findStep('The promise made by new Promise is fulfilled with undefined.')
        expect(settle.sentence).toBe('The promise made by new Promise is fulfilled with undefined. The rest of the main program waited for it and goes to the microtask queue.')
        const resume = findStep('Next from the microtask queue: the rest of the main program.', settle.index)
        expect(resume.sentence).toBe('Next from the microtask queue: the rest of the main program. The promise it waited for is fulfilled: it goes on right after its await.')
        expect(resume.layers.map(layer => layer.status)).toEqual(['running'])
        expect(resume.queues?.running).toMatchObject({ label: 'rest of the main program' })
        const again = findStep('The main program pauses at this await again.', resume.index)
        expect(again.sentence).toBe('The main program pauses at this await again. An await always waits a turn, even for a ready value: the rest of the main program goes to the microtask queue.')
        expect(findStep('The await becomes 1.', again.index).index).toBe(again.index + 2)
        expect(findStep('Done!').sentence).toBe('Done! cups is 2.')
    })

    it('says so when nothing is left to wake it', () => {
        const { views } = read('const never = new Promise(() => {})\nawait never\nconsole.log("unreached")')
        expect(views[views.length - 1].sentence).toBe('The program ends here: the main program still waits at its await, but nothing is left that could give the promise a value.')
        expect(views[views.length - 1].output).toEqual([])
    })

    it('throws the error of a rejected promise at the await', () => {
        const { findStep, views } = read('try {\n  await Promise.reject(new Error("no"))\n} catch (error) {\n  console.log(error.message)\n}')
        expect(findStep('Next from the microtask queue: the rest of the main program.').sentence).toBe('Next from the microtask queue: the rest of the main program. The promise it waited for was rejected: its await throws the error.')
        expect(views[views.length - 1].output).toEqual(['no'])
    })
})

const ORDERS = `const orders = [Promise.resolve('tea'), 'cake']
async function show() {
  for await (const order of orders) {
    console.log(order)
  }
}
show()
`

describe('the views of a for await loop', () => {
    it('says that the loop waits for each item, also one that is ready', () => {
        const { findStep } = read(ORDERS)
        expect(findStep('Next: go through').sentence).toBe('Next: go through each item of orders, and wait for each one.')
        const pause = findStep('show() pauses at this for await.')
        expect(pause.sentence).toBe('show() pauses at this for await. The loop waits a turn for each item, even a ready one, in the microtask queue. The main program gets a promise for its answer and goes on.')
        expect(pause.queues?.jobs.map(job => [job.label, job.value?.text, job.isNew])).toEqual([['for await: an item', '"tea"', true]])
        const job = findStep('The main program is done.', pause.index)
        expect(job.sentence).toContain('Next from the microtask queue: a job of for await itself. It brings "tea" one turn closer to the loop.')
        expect(job.queues?.running).toMatchObject({ label: 'for await: an item' })
        const resume = findStep('Next from the microtask queue: the rest of show().', job.index)
        expect(resume.sentence).toBe('Next from the microtask queue: the rest of show(). It goes on with its for await loop.')
    })

    it('says where the item of each round comes from', () => {
        const { findStep, views } = read(ORDERS)
        const first = findStep('order now holds "tea"')
        expect(first.sentence).toBe('order now holds "tea", the value of the first item of orders, a promise.')
        expect(first.flights.map(flight => [flight.kind, flight.from.place, flight.to.place])).toEqual([['write', 'object', 'memory']])
        expect(findStep('order now holds "cake"').sentence).toBe('order now holds "cake", the next item of orders.')
        expect(views[views.length - 1].output).toEqual(['tea', 'cake'])
    })

    it('says that the loop learns one turn later that the list is over', () => {
        const { findStep } = read(ORDERS)
        const pause = findStep('show() pauses at this for await again. The list has no more items.')
        expect(pause.sentence).toBe('show() pauses at this for await again. The list has no more items. The loop learns that one turn later. The event loop goes on with what waits next.')
        expect(pause.queues?.jobs).toEqual([{ id: pause.queues?.jobs[0].id, label: 'for await: no more items', isNew: true }])
        const job = findStep('Next from the microtask queue: a job of for await itself', pause.index)
        expect(job.sentence).toBe('Next from the microtask queue: a job of for await itself. It tells the loop, one turn later, that the list has no more items.')
        expect(findStep('The loop is finished.', job.index).index).toBe(job.index + 2)
    })

    it('says that a loop left early waits a turn', () => {
        const { findStep, views } = read('function* count() { try { yield 1; yield 2 } finally { console.log("closed") } }\nasync function first() {\n  for await (const n of count()) break\n  return "out"\n}\nfirst()')
        expect(findStep('The for await loop asks for the next item').sentence).toBe('The for await loop asks for the next item: count() starts running from its first line. first() waits until it pauses or ends.')
        expect(findStep('The for await loop needs no more items').sentence).toBe('The for await loop needs no more items, so it tells count() to stop: it wakes up only to return from where it paused.')
        const pause = findStep('first() pauses at this for await again.')
        expect(pause.sentence).toBe('first() pauses at this for await again. The loop was left early: a for await loop then waits one more turn. The event loop goes on with what waits next.')
        expect(pause.queues?.jobs.map(job => job.label)).toEqual(['for await: the loop ends'])
        expect(findStep('Next from the microtask queue: a job of for await itself', pause.index).sentence).toContain('It brings the end of the loop one turn closer.')
        expect(views[views.length - 1].output).toEqual(['closed'])
    })

    it('waits for a promise that is still pending, and throws the error of a rejected one', () => {
        const { findStep, views } = read('const later = new Promise(done => setTimeout(done, 50, "tea"))\nconst never = new Promise((done, fail) => setTimeout(fail, 80, new Error("sold out")))\ntry {\n  for await (const order of [later, never]) console.log(order)\n} catch (error) {\n  console.log(error.message)\n}')
        expect(findStep('The main program pauses at this for await.').sentence).toBe('The main program pauses at this for await. The loop waits for its next item: its promise is still pending. Meanwhile the event loop runs what waits.')
        expect(findStep('The promise in later is fulfilled with "tea".').sentence).toBe('The promise in later is fulfilled with "tea". A job of the for await loop waited for it and goes to the microtask queue.')
        expect(findStep('Next from the microtask queue: the rest of the main program. The promise').sentence).toBe('Next from the microtask queue: the rest of the main program. The promise it waited for was rejected: its for await throws the error.')
        expect(views[views.length - 1].output).toEqual(['tea', 'sold out'])
    })

    it('names the calls of an object with Symbol.asyncIterator', () => {
        const { findStep, views } = read('const feed = {\n  [Symbol.asyncIterator]() {\n    let n = 0\n    return { next: async () => ({ done: n++ > 0, value: n }) }\n  }\n}\nfor await (const n of feed) console.log(n)')
        expect(findStep('The for await loop asks for an iterator').sentence).toBe('The for await loop asks for an iterator: it calls [Symbol.asyncIterator](). The main program waits for the answer.')
        expect(findStep('The for await loop asks for the next item').sentence).toBe('The for await loop asks for the next item: it calls next(). The main program waits for the answer.')
        expect(views[views.length - 1].output).toEqual(['1'])
    })

    it('says so when nothing is left to give the loop its item', () => {
        const { views } = read('for await (const order of [new Promise(() => {})]) console.log(order)')
        expect(views[views.length - 1].sentence).toBe('The program ends here: the main program still waits at its for await, but nothing is left that could give the promise a value.')
    })
})

const COUNT = `async function* count() {
  yield 1
  yield 2
}
for await (const n of count()) {
  console.log(n)
}
`

describe('the views of an async generator', () => {
    it('opens its card like a generator: no code runs yet', () => {
        const { findStep } = read(COUNT)
        expect(findStep('A new card opens for count()').sentence).toBe('A new card opens for count(). The main program waits for its answer.')
        expect(findStep('count() is an async generator function').sentence).toBe('count() is an async generator function: its code does not run yet. The main program gets a generator to wake it with.')
    })

    it('says that a yield hands its item over one turn later', () => {
        const { findStep } = read(COUNT)
        const start = findStep('The for await loop asks for the next item')
        expect(start.sentence).toBe('The for await loop asks for the next item: count() starts running from its first line. The main program waits until it pauses or ends.')
        const pause = findStep('count() pauses at this yield.', start.index)
        expect(pause.sentence).toBe('count() pauses at this yield. Its item, 1, comes one turn later: the for await loop gets a promise for it.')
        expect(pause.flights).toEqual([])
        expect(pause.layers.map(layer => layer.status)).toEqual(['running'])
        expect(pause.queues?.jobs.map(job => [job.label, job.value?.text])).toEqual([['item from count()', '1']])
        const waits = views(pause.index + 1)
        expect(waits.sentence).toBe('The main program pauses at this for await. The loop waits for its next item: its promise is still pending. Meanwhile the event loop runs what waits.')
        const job = views(pause.index + 2)
        expect(job.sentence).toBe('Next from the microtask queue: count() hands over its item, 1.')
        expect(job.queues?.running).toMatchObject({ label: 'item from count()' })
        expect(views(pause.index + 3).sentence).toBe('Next from the microtask queue: the rest of the main program. It goes on with its for await loop.')
        // JavaScript's own promise and its { value, done } are not drawn.
        expect(job.objects).toEqual([])
    })

    it('ends like a generator', () => {
        const { findStep, views: all } = read(COUNT)
        expect(findStep('The count() card is finished').sentence).toBe('The count() card is finished: this generator has nothing more to hand over.')
        expect(all[all.length - 1].output).toEqual(['1', '2'])
    })

    const views = (index: number) => read(COUNT).views[index]

    it('says what next() and return() give when the code calls them', () => {
        const { findStep } = read('async function* count() {\n  yield 1\n  return "done"\n}\nconst gen = count()\nconst first = await gen.next()\nconst last = await gen.next()\ngen.return("x")')
        expect(findStep('gen.next() starts count()').sentence).toBe('gen.next() starts count(): its code runs from the first line. The main program waits until it pauses or ends.')
        expect(findStep('count() pauses at this yield.').sentence).toBe('count() pauses at this yield. Its item, 1, comes one turn later: the main program gets a promise for it.')
        expect(findStep('next() gives a promise').sentence).toBe('next() gives a promise for the next item. It is still pending.')
        expect(findStep('The promise of gen.next() is fulfilled').sentence).toBe('The promise of gen.next() is fulfilled with { value: 1, done: false }. The rest of the main program waited for it and goes to the microtask queue.')
        expect(findStep('first now holds').sentence).toBe('first now holds a link to { value: 1, done: false }.')
        expect(findStep('count() pauses at this return.').sentence).toBe('count() pauses at this return. An async generator waits a turn for the value it returns. The main program gets a promise for the next item and goes on.')
        expect(findStep('Next from the microtask queue: the rest of count().').sentence).toBe('Next from the microtask queue: the rest of count(). It goes on with its return.')
        expect(findStep('The count() card is finished').sentence).toBe('The count() card is finished: this generator has nothing more to hand over. Its last answer is "done".')
        expect(findStep('return() tells the generator to stop.').sentence).toBe('return() tells the generator to stop. It gives a promise for the last answer. It is still pending.')
        expect(findStep('Next from the microtask queue: count() was told to stop.').sentence).toBe('Next from the microtask queue: count() was told to stop. None of its code runs: it only says that it is done.')
        expect(findStep('The promise of gen.return() is fulfilled').sentence).toBe('The promise of gen.return() is fulfilled with { value: "x", done: true }. Nothing waits for it.')
    })

    it('goes on from a yield when a request waits already, or when its promise was rejected', () => {
        const { findStep, views: all } = read('async function* feed() {\n  try {\n    yield Promise.reject(new Error("lost"))\n  } catch (error) {\n    yield "retry"\n  }\n  yield "more"\n}\nconst gen = feed()\ngen.next().then(console.log)\ngen.next().then(console.log)\ngen.return("stop").then(console.log)')
        const rejected = findStep('The main program is done.')
        expect(rejected.sentence).toContain('Next from the microtask queue: the promise feed() yielded was rejected with Error: lost.')
        expect(all[rejected.index + 1].sentence).toBe('So feed() comes back on the stack, and its yield throws the error.')
        expect(findStep('feed() pauses at this yield. Its item, "retry"').sentence).toBe('feed() pauses at this yield. Its item, "retry", is handed over one turn later.')
        expect(findStep('Another request waits already').sentence).toBe('Another request waits already: feed() comes back and goes on after its yield.')
        expect(findStep('Next from the microtask queue: the rest of feed().').sentence).toBe('Next from the microtask queue: the rest of feed(). It was told to stop: it comes back only to return from its yield.')
        expect(findStep('feed() was told to stop').sentence).toBe('feed() was told to stop, so it returns from this yield with "stop".')
        expect(all[all.length - 1].output).toEqual(['{ value: "retry", done: false }', '{ value: "more", done: false }', '{ value: "stop", done: true }'])
    })

    it('waits at an await inside the generator like an async function', () => {
        const { findStep } = read('async function* slow() {\n  await null\n  yield 1\n}\nfor await (const n of slow()) console.log(n)')
        expect(findStep('slow() pauses at this await.').sentence).toBe('slow() pauses at this await. An await always waits a turn, even for a ready value: the rest of slow() goes to the microtask queue. The for await loop gets a promise for the next item and goes on.')
        expect(findStep('Next from the microtask queue: the rest of slow().').sentence).toBe('Next from the microtask queue: the rest of slow(). It goes on right after its await.')
        expect(findStep('slow() pauses at this yield.').sentence).toBe('slow() pauses at this yield. Its item, 1, is handed over one turn later.')
    })

    it('says what a yield* waits for and hands on', () => {
        const { findStep } = read('async function* inner() {\n  yield 1\n  return "r"\n}\nasync function* outer() {\n  const got = yield* inner()\n  yield got\n}\nfor await (const x of outer()) console.log(x)')
        expect(findStep('inner() pauses at this yield.').sentence).toBe('inner() pauses at this yield. Its item, 1, comes one turn later: the yield* in outer() gets a promise for it.')
        expect(findStep('outer() pauses at this yield*.').sentence).toBe('outer() pauses at this yield*. It waits for the next item of inner(). The for await loop gets a promise for the next item and goes on.')
        expect(findStep('Next from the microtask queue: the rest of outer().').sentence).toBe('Next from the microtask queue: the rest of outer(). It goes on with its yield*.')
        expect(findStep('outer() pauses at this yield*:').sentence).toBe('outer() pauses at this yield*: it hands the item 1 on.')
        expect(findStep('inner() pauses at this return.').sentence).toBe('inner() pauses at this return. An async generator waits a turn for the value it returns. The yield* in outer() gets a promise for the next item and goes on.')
        expect(findStep('inner() has no more items.').sentence).toBe('inner() has no more items. What it returned, "r", becomes the value of the yield*.')
    })
})
