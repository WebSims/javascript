import { describe, expect, it } from 'vitest'
import { runEngine } from '@/core/tests/run'
import { buildStepViews } from '@/core/stepViews'
import type { Level } from '@/core/stepViews/level'

const sentencesOf = (code: string, level: Level = 'advanced') => buildStepViews(runEngine(code), code, level).map(view => view.sentence)

describe('the words of an advanced learner for code that waits', () => {
    it('say that an await suspends the async function and the event loop resumes it', () => {
        const sentences = sentencesOf('async function load() {\n  const n = await Promise.resolve(2)\n  return n\n}\nload()\n')
        expect(sentences).toContain('load() is suspended at this await. The promise is settled already, but await still resumes in a later microtask. The caller receives a pending promise for its return value and continues.')
        expect(sentences).toContain('The script has finished and the call stack is empty. From here the event loop runs queued jobs, one at a time. The event loop dequeues a microtask: the continuation of load(). The awaited promise is fulfilled, so it resumes after its await.')
        expect(sentences).toContain('The await expression evaluates to 2, the fulfillment value of the promise.')
    })

    it('say that a generator object is suspended and resumed', () => {
        const sentences = sentencesOf('function* count() {\n  const got = yield 1\n  return got\n}\nconst g = count()\ng.next()\ng.next(5)\n')
        expect(sentences).toContain('Calling a generator function does not run its body: count() returns a generator object, suspended at the start.')
        expect(sentences).toContain('g.next() starts count(): the generator begins executing its body. The caller waits until it yields or returns.')
        expect(sentences).toContain('count() is suspended at this yield and yields 1 to the caller. Its execution context is kept for the next resume.')
        expect(sentences).toContain('g.next(5) resumes count() after its yield. The caller waits until it yields again or returns.')
        expect(sentences).toContain('The yield expression evaluates to 5, the argument passed to next().')
    })

    it('name the queues, the callbacks and the promise states', () => {
        const sentences = sentencesOf('const tick = () => 1\nsetTimeout(tick, 100)\nqueueMicrotask(() => tick())\nconst p = new Promise((done) => done(1))\np.then((v) => v + 1)\n')
        expect(sentences).toContain('setTimeout schedules a timer: tick runs as a task after 100 ms. The call does not block.')
        expect(sentences).toContain('The callback is queued as a microtask. It runs as soon as the call stack is empty, before any timer task.')
        expect(sentences).toContain('new Promise creates a promise object. It is already fulfilled with 1.')
        expect(sentences).toContain('The promise is settled already, so the callback is queued as a microtask: it runs after the current code. then returns a new promise for the callback\'s return value.')
        expect(sentences.some(sentence => sentence.startsWith('The event loop dequeues a microtask: the then callback. It receives 1, the fulfillment value.'))).toBe(true)
        expect(sentences.some(sentence => sentence.includes('clock moves to 100 ms and a timer task is dequeued: tick is called now.'))).toBe(true)
    })

    it('say break and continue as statements that end an iteration', () => {
        const sentences = sentencesOf('for (const a of [1, 2]) {\n  for (let i = 0; i < 3; i++) {\n    if (i === 0) continue\n    break\n  }\n}\n')
        expect(sentences).toContain('Next: a continue statement. It ends iteration 1 of the inner loop early and goes on with the next one.')
        expect(sentences).toContain('Iteration 1 of the inner loop ends early.')
        expect(sentences).toContain('Next: a break statement. It terminates the inner loop immediately. The outer loop continues.')
        expect(sentences).toContain('The inner loop terminates in iteration 2.')
    })

    it('say where destructuring takes each value from', () => {
        const sentences = sentencesOf('const user = { name: "Ana" }\nconst { name, age = 4, ...rest } = user\n')
        expect(sentences).toContain('name is assigned "Ana", destructured from user.name.')
        expect(sentences).toContain('age is assigned 4, its default value: user.age is undefined.')
    })
})

describe('the words of a beginner for code that waits', () => {
    it('do not read out the code of a promise or of a function given to queueMicrotask', () => {
        const sentences = sentencesOf('queueMicrotask(() => console.log("micro"))\nconst p = new Promise((done) => done(1))\n', 'beginner')
        expect(sentences).toContain('A new promise is made. It is fulfilled already, with 1.')
        expect(sentences).toContain('The main program is done. Now the event loop runs what waits, one at a time. Next from the microtask queue: the function given to queueMicrotask.')
    })

    it('name a generator call by what it calls when it holds other code', () => {
        const sentences = sentencesOf('function* count() {\n  yield 1\n}\nconst g = count()\ng.next()\ntry {\n  g.throw(new Error("x"))\n} catch (e) {}\n', 'beginner')
        expect(sentences).toContain('The g.throw call wakes count() up with an error, thrown at the place where it paused.')
    })
})
