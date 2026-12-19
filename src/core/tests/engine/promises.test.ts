import { describe, expect, it } from 'vitest'
import { expectSameAsNode, runEngine } from '@/core/tests/run'

// Promises, async functions and timers run like real JavaScript: the same lines are printed in
// the same order, and the same variables are left at the end.

const same = (programs: Record<string, string | [string, string[]]>) => {
    it.each(Object.entries(programs))('%s', (_, program) => {
        const [code, names] = typeof program === 'string' ? [program, []] : program
        expectSameAsNode(code, names)
    })
}

// What the engine printed, one text per line.
const printed = (code: string) => runEngine(code).flatMap(step => (step.consoleAdded ?? []).map(entry =>
    entry.values.map(value => value.type === 'primitive' ? String(value.value) : '[object]').join(' ')))

describe('promises', () => {
    same({
        'the function given to new Promise runs right away': `
            console.log(1)
            const p = new Promise(resolve => { console.log(2); resolve('done'); console.log(3) })
            console.log(4)
            p.then(value => console.log(value))
            console.log(5)`,
        'only the first resolve or reject counts': `
            new Promise((resolve, reject) => { resolve(1); resolve(2); reject(new Error('no')) }).then(value => console.log(value))
            new Promise((resolve, reject) => { reject('first'); resolve(2) }).catch(reason => console.log(reason))`,
        'then gives a new promise for what its callback gives back': [`
            const first = Promise.resolve(2)
            const second = first.then(n => n * 10)
            let answer
            second.then(n => { answer = n })
            const same = first === second`, ['answer', 'same']],
        'a chain passes each answer on': `
            Promise.resolve(1)
                .then(n => { console.log(n); return n + 1 })
                .then(n => { console.log(n); return n + 1 })
                .then(n => console.log(n))`,
        'an error in a callback goes to the next catch': `
            Promise.resolve(1)
                .then(() => { throw new Error('broken') })
                .then(() => console.log('skipped'))
                .catch(error => { console.log('caught', error.message); return 'fixed' })
                .then(value => console.log(value))`,
        'a built-in error in a callback is caught too': `
            Promise.resolve(null).then(user => user.name).catch(error => console.log(error.name, error.message))`,
        'then takes a second callback for errors': `
            Promise.reject('no').then(value => console.log('yes', value), reason => console.log('failed', reason))
            Promise.resolve('ok').then(value => console.log('yes', value), reason => console.log('failed', reason))`,
        'a value passes through a catch, an error through a then': `
            Promise.resolve('value').catch(() => console.log('not here')).then(value => console.log(value))
            Promise.reject('error').then(() => console.log('not here')).catch(reason => console.log(reason))`,
        'then ignores what is not a function': `
            Promise.resolve(7).then(5).then(undefined, 'x').then(value => console.log(value))`,
        'finally runs either way and passes on what came before': `
            Promise.resolve('a').finally(() => { console.log('cleanup 1'); return 'ignored' }).then(value => console.log(value))
            Promise.reject('b').finally(() => console.log('cleanup 2')).catch(reason => console.log(reason))`,
        'an error in finally takes over': `
            Promise.resolve('a').finally(() => { throw new Error('late') }).catch(error => console.log(error.message))`,
        'finally waits for a promise it gives back': `
            const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
            Promise.resolve('a').finally(() => wait(10).then(() => console.log('waited'))).then(value => console.log(value))
            setTimeout(() => console.log('timer 5'), 5)
            setTimeout(() => console.log('timer 20'), 20)`,
        'a callback that gives back a promise is waited for': `
            const later = value => new Promise(resolve => setTimeout(() => resolve(value), 10))
            Promise.resolve(1).then(n => later(n + 1)).then(n => console.log('got', n))
            console.log('main is over')`,
        'resolve with a promise takes over that promise': `
            const inner = new Promise(resolve => setTimeout(() => resolve('inner'), 5))
            const outer = new Promise(resolve => resolve(inner))
            outer.then(value => console.log(value))
            const rejected = new Promise(resolve => resolve(Promise.reject(new Error('inner error'))))
            rejected.catch(error => console.log(error.message))`,
        'an object with a then method is asked for its value': `
            const thenable = { then(resolve) { console.log('asked'); resolve(42) } }
            Promise.resolve(thenable).then(value => console.log(value))
            Promise.resolve(1).then(() => thenable).then(value => console.log('again', value))
            console.log('main is over')`,
        'a thenable that throws rejects': `
            Promise.resolve({ then() { throw new Error('bad then') } }).catch(error => console.log(error.message))
            Promise.resolve({ then(resolve, reject) { resolve(1); throw new Error('too late') } }).then(value => console.log(value))`,
        'Promise.resolve gives a promise back as it is': [`
            const p = Promise.resolve(1)
            const same = Promise.resolve(p) === p
            const other = Promise.resolve(1) === p`, ['same', 'other']],
        'a promise cannot wait for itself': `
            const p = Promise.resolve().then(() => p)
            p.catch(error => console.log(error.name, error.message))`,
        'an error in the function given to new Promise rejects it': `
            new Promise(() => { throw new Error('at once') }).catch(error => console.log(error.message))
            new Promise(resolve => { resolve('kept'); throw new Error('ignored') }).then(value => console.log(value))`,
        'new Promise needs a function, and new': `
            try { new Promise(5) } catch (error) { console.log(error.name, error.message) }
            try { new Promise() } catch (error) { console.log(error.name, error.message) }
            try { Promise(() => {}) } catch (error) { console.log(error.name) }`,
        'a promise settled long ago still answers': `
            const p = Promise.resolve('old')
            setTimeout(() => p.then(value => console.log(value)), 10)`,
        'many callbacks on one promise run in the order they were added': `
            const p = Promise.resolve('x')
            p.then(() => console.log(1))
            p.then(() => console.log(2))
            p.finally(() => console.log(3))
            p.then(() => console.log(4))`,
    })
})

describe('the order of promise jobs', () => {
    same({
        'the main program, then promise jobs, then timers': `
            console.log('start')
            setTimeout(() => console.log('timer'), 0)
            Promise.resolve().then(() => console.log('promise'))
            console.log('end')`,
        'jobs added by a job run before the next timer': `
            setTimeout(() => console.log('timer'), 0)
            Promise.resolve().then(() => {
                console.log('job 1')
                Promise.resolve().then(() => console.log('job 3'))
            }).then(() => console.log('job 4'))
            Promise.resolve().then(() => console.log('job 2'))`,
        'two chains take turns': `
            Promise.resolve().then(() => console.log('a1')).then(() => console.log('a2')).then(() => console.log('a3'))
            Promise.resolve().then(() => console.log('b1')).then(() => console.log('b2')).then(() => console.log('b3'))`,
        'giving back a promise costs two more turns': `
            Promise.resolve().then(() => Promise.resolve('inner')).then(value => console.log(value))
            Promise.resolve().then(() => console.log(1)).then(() => console.log(2)).then(() => console.log(3)).then(() => console.log(4))`,
        'an async function that returns a promise is later than one that awaits it': `
            const plain = async () => 'plain'
            const returned = async () => Promise.resolve('returned')
            const awaited = async () => await Promise.resolve('awaited')
            returned().then(value => console.log(value))
            awaited().then(value => console.log(value))
            plain().then(value => console.log(value))
            Promise.resolve().then(() => console.log('tick 1')).then(() => console.log('tick 2')).then(() => console.log('tick 3'))`,
        'await and then take the same number of turns': `
            async function viaAwait() { await null; console.log('await 1'); await null; console.log('await 2') }
            viaAwait()
            Promise.resolve().then(() => console.log('then 1')).then(() => console.log('then 2'))`,
        'a promise job runs between two timers': `
            setTimeout(() => { console.log('timer 1'); Promise.resolve().then(() => console.log('job of timer 1')) }, 0)
            setTimeout(() => console.log('timer 2'), 0)`,
        'queueMicrotask joins the same queue': `
            queueMicrotask(() => console.log('micro 1'))
            Promise.resolve().then(() => console.log('promise'))
            queueMicrotask(() => console.log('micro 2'))
            console.log('main')`,
        'the classic puzzle': `
            async function async1() { console.log('async1 start'); await async2(); console.log('async1 end') }
            async function async2() { console.log('async2') }
            console.log('script start')
            setTimeout(() => console.log('setTimeout'), 0)
            async1()
            new Promise(resolve => { console.log('promise1'); resolve() }).then(() => console.log('promise2'))
            console.log('script end')`,
    })
})

describe('Promise.all and the others', () => {
    same({
        'all gives every value, in the order of the list': `
            const wait = (ms, value) => new Promise(resolve => setTimeout(() => resolve(value), ms))
            Promise.all([wait(30, 'slow'), wait(10, 'fast'), 'plain']).then(values => console.log(values))`,
        'all fails as soon as one fails': `
            const wait = (ms, value) => new Promise(resolve => setTimeout(() => resolve(value), ms))
            const fail = ms => new Promise((_, reject) => setTimeout(() => reject(new Error('failed')), ms))
            Promise.all([wait(30, 'slow'), fail(10)]).then(() => console.log('no')).catch(error => console.log(error.message))`,
        'all of nothing is an empty list at once': `
            Promise.all([]).then(values => console.log(values))
            Promise.resolve().then(() => console.log('same turn'))`,
        'allSettled tells how each one ended': `
            Promise.allSettled([Promise.resolve(1), Promise.reject('no'), 3]).then(results => console.log(results))`,
        'race ends like the first one that ends': `
            const wait = (ms, value) => new Promise(resolve => setTimeout(() => resolve(value), ms))
            Promise.race([wait(30, 'slow'), wait(10, 'fast')]).then(value => console.log(value))
            Promise.race([wait(30, 'slow'), Promise.reject('lost')]).catch(reason => console.log(reason))`,
        'any gives the first value and skips errors': `
            const wait = (ms, value) => new Promise(resolve => setTimeout(() => resolve(value), ms))
            Promise.any([Promise.reject('no'), wait(10, 'yes')]).then(value => console.log(value))
            Promise.any([Promise.reject('a'), Promise.reject('b')]).catch(error => console.log(error.name, error.message))`,
        'all takes its turn with other jobs': `
            Promise.all([Promise.resolve(1), Promise.resolve(2)]).then(values => console.log('all', values))
            Promise.resolve().then(() => console.log(1)).then(() => console.log(2)).then(() => console.log(3)).then(() => console.log(4))`,
        'all needs a list': `
            Promise.all(5).catch(error => console.log(error.name))`,
    })
})

describe('timers', () => {
    same({
        'the shorter wait runs first': `
            setTimeout(() => console.log('200'), 200)
            setTimeout(() => console.log('100'), 100)
            setTimeout(() => console.log('0'))
            console.log('main')`,
        'the same wait runs in the order it was set': `
            setTimeout(() => console.log('a'), 50)
            setTimeout(() => console.log('b'), 50)
            setTimeout(() => console.log('c'), 50)`,
        'a timer set by a timer counts from then': `
            setTimeout(() => {
                console.log('first')
                setTimeout(() => console.log('inner 50'), 50)
            }, 100)
            setTimeout(() => console.log('120'), 120)
            setTimeout(() => console.log('200'), 200)`,
        'a timer gives its callback the extra values': `
            setTimeout((greeting, name) => console.log(greeting, name), 10, 'hello', 'Ana')
            setTimeout(console.log, 20, 'printed by console.log itself')`,
        'clearTimeout stops a timer that waits': `
            const id = setTimeout(() => console.log('never'), 10)
            setTimeout(() => console.log('still runs'), 20)
            clearTimeout(id)
            clearTimeout(undefined)`,
        'setInterval repeats until it is cleared': `
            let count = 0
            const id = setInterval(() => {
                count++
                console.log('tick', count)
                if (count === 3) clearInterval(id)
            }, 100)
            setTimeout(() => console.log('250 ms'), 250)`,
        'an interval and a timeout take turns by time': [`
            const seen = []
            const id = setInterval(() => seen.push('i'), 10)
            setTimeout(() => seen.push('t25'), 25)
            setTimeout(() => { seen.push('stop'); clearInterval(id) }, 45)`, ['seen']],
        'a countdown with timers': `
            function countdown(n) {
                console.log(n)
                if (n > 0) setTimeout(() => countdown(n - 1), 1000)
            }
            countdown(3)`,
        'a callback keeps the variables around it': `
            function greetLater(name) {
                const greeting = 'Hello, ' + name
                setTimeout(() => console.log(greeting), 100)
            }
            greetLater('Ana')
            greetLater('Ben')`,
        'let in a loop gives each timer its own number, var does not': `
            for (let i = 0; i < 3; i++) setTimeout(() => console.log('let', i), 10)
            for (var j = 0; j < 3; j++) setTimeout(() => console.log('var', j), 20)`,
    })
})

describe('async functions and await', () => {
    same({
        'an async function gives back a promise': [`
            async function five() { return 5 }
            const p = five()
            const isPromise = p instanceof Promise
            let value
            p.then(n => { value = n })`, ['isPromise', 'value']],
        'the code up to the first await runs right away': `
            async function load() {
                console.log('before await')
                await null
                console.log('after await')
            }
            console.log('main 1')
            load()
            console.log('main 2')`,
        'await gives the value of the promise': `
            const later = (value, ms) => new Promise(resolve => setTimeout(() => resolve(value), ms))
            async function main() {
                const a = await later(2, 20)
                const b = await later(3, 10)
                console.log(a, b, a * b)
                return a + b
            }
            main().then(sum => console.log('sum', sum))`,
        'await works in the middle of an expression': `
            const later = value => new Promise(resolve => setTimeout(() => resolve(value), 10))
            async function main() {
                const total = 1 + await later(2) + await later(3) * 2
                const list = [await later('a'), 'b', await later('c')]
                const user = { name: await later('Ana'), age: 30 }
                console.log(total, list, user, \`hi \${await later('you')}\`)
                console.log((await later([1, 2, 3])).length, await later(1) ? 'yes' : 'no')
            }
            main()`,
        'await waits for a plain value too': `
            async function main() {
                console.log(await 1)
                console.log(await 'two')
                console.log(await undefined)
            }
            main()
            console.log('main is over')`,
        'a rejected promise throws at the await': `
            async function main() {
                try {
                    await Promise.reject(new Error('refused'))
                    console.log('skipped')
                } catch (error) {
                    console.log('caught', error.message)
                } finally {
                    console.log('finally')
                }
                return 'went on'
            }
            main().then(value => console.log(value))`,
        'an error in an async function rejects its promise': `
            async function broken() { throw new Error('inside') }
            async function later() { await null; null.name }
            broken().catch(error => console.log(error.message))
            later().catch(error => console.log(error.name))
            console.log('main is over')`,
        'an error passes up through awaiting callers': `
            async function inner() { await null; throw new Error('deep') }
            async function middle() { await inner(); console.log('skipped') }
            async function outer() {
                try { await middle() } catch (error) { console.log('outer caught', error.message) }
            }
            outer()`,
        'await in a loop runs one after the other': `
            const later = (value, ms) => new Promise(resolve => setTimeout(() => resolve(value), ms))
            async function main() {
                for (const name of ['a', 'b', 'c']) {
                    const value = await later(name, 10)
                    console.log(value)
                }
                let i = 0
                while (i < 2) { i += await later(1, 5); console.log('i', i) }
                for (let k = 0; k < 2; k++) await later(k, 1)
                console.log('done')
            }
            main()`,
        'starting first and awaiting later runs side by side': `
            const later = (value, ms) => new Promise(resolve => setTimeout(() => { console.log('ready', value); resolve(value) }, ms))
            async function main() {
                const a = later('a', 30)
                const b = later('b', 10)
                console.log(await a, await b)
                const both = await Promise.all([later('c', 20), later('d', 10)])
                console.log(both)
            }
            main()`,
        'an async arrow function and async methods': `
            const double = async n => n * 2
            const user = { name: 'Ana', async greet() { await null; return 'Hi ' + this.name } }
            class Counter {
                count = 0
                async add(n) { this.count += await n; return this.count }
            }
            const counter = new Counter()
            double(4).then(value => console.log(value))
            user.greet().then(value => console.log(value))
            counter.add(Promise.resolve(5)).then(value => console.log(value, counter.count))`,
        'return await and return of a promise': `
            const later = value => new Promise(resolve => setTimeout(() => resolve(value), 10))
            async function a() { return await later('a') }
            async function b() { return later('b') }
            async function c() { try { return await Promise.reject(new Error('c')) } catch (error) { return 'caught ' + error.message } }
            a().then(value => console.log(value))
            b().then(value => console.log(value))
            c().then(value => console.log(value))`,
        'an early return and a finally around an await': `
            async function find(list, wanted) {
                try {
                    for (const item of list) {
                        if (await item === wanted) return 'found ' + item
                    }
                    return 'not found'
                } finally {
                    console.log('search over')
                }
            }
            find([1, 2, 3], 2).then(value => console.log(value))
            find([1, 2, 3], 9).then(value => console.log(value))`,
        'await keeps the variables of the call': `
            async function count(name, times) {
                let total = 0
                for (let i = 1; i <= times; i++) {
                    await null
                    total += i
                    console.log(name, total)
                }
                return total
            }
            count('a', 3)
            count('b', 2)`,
        'await of an object with a then method': `
            async function main() {
                const value = await { then(resolve) { resolve('from then') } }
                console.log(value)
            }
            main()
            Promise.resolve().then(() => console.log(1)).then(() => console.log(2)).then(() => console.log(3))`,
        'an async function called by map': `
            const double = async n => { await null; return n * 2 }
            Promise.all([1, 2, 3].map(double)).then(values => console.log(values))`,
        'a sleep function': `
            const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
            async function main() {
                console.log('one')
                await sleep(1000)
                console.log('two')
                await sleep(1000)
                console.log('three')
            }
            main()
            setTimeout(() => console.log('1500 ms'), 1500)`,
        'an async function inside a closure': [`
            function makeLoader() {
                let loads = 0
                return async () => { loads++; await null; return loads }
            }
            const load = makeLoader()
            const seen = []
            load().then(n => seen.push(n))
            load().then(n => seen.push(n))`, ['seen']],
        'recursion with await': `
            async function sumTo(n) {
                if (n === 0) return 0
                return n + await sumTo(n - 1)
            }
            sumTo(4).then(value => console.log(value))`,
    })
})

describe('errors that nobody catches', () => {
    it('stops the program at an error in a timer', () => {
        expectSameAsNode(`
            setTimeout(() => console.log('first'), 10)
            setTimeout(() => { throw new Error('in a timer') }, 20)
            setTimeout(() => console.log('never'), 30)`)
    })

    it('stops the program when a rejected promise has no catch', () => {
        const code = `
            console.log('start')
            setTimeout(() => console.log('never'), 10)
            Promise.reject(new Error('nobody listens'))
            Promise.resolve().then(() => console.log('jobs still run'))
            console.log('end')`
        expect(printed(code)).toEqual(['start', 'end', 'jobs still run', 'Uncaught (in promise) Error: nobody listens'])
        const steps = runEngine(code)
        expect(steps[steps.length - 1].bubbleUp).toBe('throw')
    })

    it('stops when an async function fails and nobody waits for it', () => {
        expect(printed(`
            async function load() { await null; throw new TypeError('no data') }
            load()
            console.log('main is over')`)).toEqual(['main is over', 'Uncaught (in promise) TypeError: no data'])
    })

    it('lets a catch that is added in time take the error', () => {
        expectSameAsNode(`
            const p = Promise.reject(new Error('late catch'))
            Promise.resolve().then(() => p.catch(error => console.log('caught', error.message)))`)
    })

    it('does not run what waits when the main program fails', () => {
        expectSameAsNode(`
            setTimeout(() => console.log('never'), 0)
            Promise.resolve().then(() => console.log('never'))
            missing()`)
    })
})

describe('the queues in the steps', () => {
    it('shows a timer waiting, then running', () => {
        const steps = runEngine(`setTimeout(() => console.log('hi'), 100)`)
        const waiting = steps.find(step => step.memorySnapshot.queues.timers.length > 0)
        expect(waiting?.memorySnapshot.queues.timers[0]).toMatchObject({ kind: 'timeout', delay: 100, time: 100 })
        const job = steps.find(step => step.type === 'job')
        expect(job?.job).toMatchObject({ kind: 'timeout' })
        expect(job?.memorySnapshot.queues).toMatchObject({ timers: [], clock: 100 })
    })

    it('shows a promise job waiting with the value it will get', () => {
        const steps = runEngine(`Promise.resolve(5).then(n => n + 1)`)
        const waiting = steps.find(step => step.memorySnapshot.queues.jobs.length > 0)
        expect(waiting?.memorySnapshot.queues.jobs[0]).toMatchObject({ kind: 'then', status: 'fulfilled', value: { type: 'primitive', value: 5 } })
        expect(steps.filter(step => step.type === 'job').map(step => step.job?.kind)).toEqual(['then'])
    })

    it('says how a promise ends', () => {
        const steps = runEngine(`const p = new Promise(resolve => setTimeout(() => resolve('ok'), 10))`)
        const stateOf = (index: number) => {
            const { scopes, heap } = steps[index].memorySnapshot
            const value = scopes[0].variables.p.value
            return value.type === 'reference' ? heap[value.ref].promise : undefined
        }
        const settle = steps.findIndex(step => step.type === 'settle')
        expect(stateOf(settle - 1)).toEqual({ status: 'pending' })
        expect(stateOf(settle)).toEqual({ status: 'fulfilled', value: { type: 'primitive', value: 'ok' } })
    })

    it('takes an async call off the stack at await and puts it back later', () => {
        const steps = runEngine(`
            async function load() { const value = await 5; return value }
            load()`)
        const pause = steps.findIndex(step => step.type === 'pause')
        const resume = steps.findIndex(step => step.type === 'resume')
        expect(steps[pause - 1].memorySnapshot.scopes).toHaveLength(2)
        expect(steps[pause].memorySnapshot.scopes).toHaveLength(1)
        expect(Object.values(steps[pause].memorySnapshot.paused)).toHaveLength(1)
        expect(steps[pause].memorySnapshot.queues.jobs.map(job => job.kind)).toEqual(['await'])
        expect(resume).toBeGreaterThan(pause)
        expect(steps[resume].memorySnapshot.scopes).toHaveLength(2)
        expect(steps[resume].memorySnapshot.paused).toEqual({})
    })

    it('keeps the memory a waiting callback still uses', () => {
        const steps = runEngine(`
            function greetLater(name) { setTimeout(() => console.log(name), 100) }
            greetLater('Ana')`)
        const closed = steps.findIndex(step => step.type === 'pop_scope' && step.memoryChange.type === 'pop_scope' && step.memoryChange.kind === 'function')
        const ended = Object.values(steps[closed].memorySnapshot.ended)
        expect(ended.map(scope => Object.keys(scope.variables))).toEqual([['name']])
    })

    it('leaves the queues alone in a program without promises or timers', () => {
        const steps = runEngine('let a = 1\na = a + 1')
        expect(new Set(steps.map(step => step.memorySnapshot.queues)).size).toBe(1)
        expect(steps[0].memorySnapshot.queues).toEqual({ jobs: [], timers: [], clock: 0 })
    })
})
