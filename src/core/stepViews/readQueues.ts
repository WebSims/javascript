import * as ESTree from 'estree'
import { ExecStep, Heap, JSValue, QueuedJob } from '@/core/types'
import type { QueueItem, QueuesView } from '@/core/stepViews/types'
import { formatError, formatPrint, formatShort, formatSaid } from '@/core/stepViews/values'
import { FrameState, Moment, Reader, Reading, Tools } from '@/core/stepViews/reading'
import { warnOfNoResolve } from '@/core/stepViews/hints'
import { say } from '@/core/stepViews/level'

// The steps of code that runs later: something waits in a queue, a job that waited starts,
// a promise gets its value. And the queues themselves, as the stage lists them.

const MAX_CODE = 28

// How a sentence starts that says what an arrow function without { } gives back.
export const ARROW_GIVES = 'The arrow function gives back'
// The same, in the words of an advanced learner.
export const ARROW_RETURNS = 'The arrow function returns'

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1)

const shortCode = (text: string) => text.length > MAX_CODE ? `${text.slice(0, MAX_CODE - 1)}…` : text

// Whether a function is known by a name, not by its code.
const isName = (text: string) => /^[\w$.]+$/.test(text)

// The built-ins that call a function later, from a queue. The main program is over by then.
const QUEUE_CALLERS = ['then', 'catch', 'finally', 'setTimeout', 'setInterval', 'queueMicrotask']

export const isQueueCaller = (calledBy: string | undefined) => calledBy !== undefined && QUEUE_CALLERS.includes(calledBy)

// The method a job was set up with, as written in the code: `then` in promise.then(...).
const methodOf = (job: QueuedJob) => {
    const node = job.node as ESTree.Node
    const callee = node.type === 'CallExpression' ? node.callee : undefined
    if (callee?.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier') return callee.property.name
    if (callee?.type === 'Identifier') return callee.name
    return job.kind
}

// A function by its name, or by its code when it has no name.
const nameFunction = (fn: JSValue | undefined, heap: Heap, { src }: Tools, site?: ESTree.Node) => {
    const object = fn?.type === 'reference' ? heap[fn.ref] : undefined
    if (object?.type !== 'function') return 'a function'
    if (object.native) return object.native
    const node = object.node as ESTree.Function | undefined
    if (node && 'id' in node && node.id) return node.id.name
    // setTimeout(tick, 100): the name the code gives it there
    const given = site?.type === 'CallExpression' ? site.arguments[0] : undefined
    if (given?.type === 'Identifier') return given.name
    return node ? shortCode(src(node)) : 'a function'
}

// The title of the async call that gave back a promise.
const findAsync = (promise: number | undefined, { asyncCalls }: Reading) =>
    promise === undefined ? undefined : asyncCalls.get(promise)

// The same, as a sentence says it: the main program is the top-level code for an advanced learner.
const sayAsync = (promise: number | undefined, reading: Reading) => {
    const title = findAsync(promise, reading)
    return title === 'the main program' ? say(title, 'the top-level code') : title
}

// The jobs and timers that joined a queue at this step.
const findNew = (step: ExecStep, before: ExecStep | undefined) => {
    const known = new Set<number>()
    const old = before?.memorySnapshot.queues
    for (const job of [...old?.jobs ?? [], ...old?.timers ?? []]) known.add(job.id)
    if (old?.running) known.add(old.running.id)
    const { jobs, timers } = step.memorySnapshot.queues
    return { jobs: jobs.filter(job => !known.has(job.id)), timers: timers.filter(job => !known.has(job.id)) }
}

// An async generator the reader has not seen pause yet.
const GENERATOR = 'an async generator'

// A job of a `for await` loop: what it brings the loop, one turn later.
const LOOP_LABELS = { item: 'for await: an item', none: 'for await: no more items', leave: 'for await: the loop ends' }

// What waits in a queue, in a few words, for the list on the stage.
const labelJob = (job: QueuedJob, heap: Heap, tools: Tools, reading: Reading) => {
    if (job.kind === 'await') return `rest of ${findAsync(job.promise, reading) ?? 'an async function'}`
    if (methodOf(job) === 'finally' && job.kind !== 'finally') return 'finally: pass it on'
    if (job.kind === 'pass') return job.status === 'rejected' ? 'pass the error on' : 'pass the value on'
    if (job.kind === 'thenable') return 'wait for another promise'
    if (job.kind === 'item') return LOOP_LABELS[job.loopWait ?? 'item']
    if (job.kind === 'yield') return `item from ${findAsync(job.promise, reading) ?? GENERATOR}`
    if (job.kind === 'close') return `end of ${findAsync(job.promise, reading) ?? GENERATOR}`
    return `${methodOf(job)}: ${nameFunction(job.fn, heap, tools, job.node)}`
}

// A job of a promise itself, which runs no function of the program.
const isInternal = (job: QueuedJob) => job.kind === 'pass' || job.kind === 'thenable' || (methodOf(job) === 'finally' && job.kind !== 'finally')

// The words on a ticket. The seal says which function it is, so code is not repeated beside it.
const nameJob = (job: QueuedJob, heap: Heap, tools: Tools, reading: Reading, mark: string | undefined) => {
    if (!mark) return { label: labelJob(job, heap, tools, reading) }
    const name = nameFunction(job.fn, heap, tools, job.node)
    return { mark, label: isName(name) ? `${methodOf(job)}: ${name}` : methodOf(job) }
}

// The queues at a step, as the stage lists them.
export const viewQueues = (tools: Tools, step: ExecStep, before: ExecStep | undefined, reading: Reading): QueuesView => {
    const memory = step.memorySnapshot
    const { queues, heap } = memory
    const added = findNew(step, before)
    // The seal of the function that will run, when it has a scroll to point at.
    const findMark = (job: QueuedJob) => job.fn && !isInternal(job) ? tools.show(job.fn, memory).mark : undefined
    const toItem = (job: QueuedJob, isNew: boolean): QueueItem => ({
        id: job.id,
        ...nameJob(job, heap, tools, reading, findMark(job)),
        ...(job.value && job.kind !== 'finally' && job.kind !== 'thenable' ? { value: tools.show(job.value, memory) } : null),
        ...(job.time !== undefined ? { time: job.time } : null),
        isNew,
    })
    let running: QueuesView['running'] = step.type === 'script_executed' ? null : reading.frames[0]?.awaitsAt ? 'waits' : 'main'
    if (queues.running) running = toItem(queues.running, false)
    return {
        jobs: queues.jobs.map(job => toItem(job, added.jobs.includes(job))),
        timers: queues.timers.map(job => toItem(job, added.timers.includes(job))),
        clock: queues.clock,
        running,
    }
}

// Said once, at the first step that runs something from a queue: the main program is over.
export const startTurn = ({ before, frames }: Moment) =>
    before && !before.memorySnapshot.queues.running && !frames[0]?.awaitsAt
        ? say('The main program is done. Now what waits gets its turn, one at a time. ', 'The script has finished and the call stack is empty. From here the event loop runs queued jobs, one at a time. ')
        : ''

// A promise by a name the viewer can find on the screen: the variable that holds it, or else
// the code that made it.
const namePromise = (ref: number, tools: Tools, { memory, heap, reading }: Moment) => {
    for (let index = memory.scopes.length - 1; index >= 0; index--) {
        for (const [name, variable] of Object.entries(memory.scopes[index].variables)) {
            if (variable.value.type === 'reference' && variable.value.ref === ref) return `the promise in ${name}`
        }
    }
    const origin = heap[ref]?.origin
    if (origin?.type === 'NewExpression') return say('the promise made by new Promise', 'the promise created by new Promise')
    if (origin?.type !== 'CallExpression') return 'the promise'
    const callee = origin.callee
    const back = (maker: string) => say(`the promise that ${maker} gave back`, `the promise returned by ${maker}`)
    if (callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier') {
        const method = callee.property.name
        if (callee.object.type === 'Identifier' && callee.object.name === 'Promise') return back(`Promise.${method}`)
        if (method === 'then' || method === 'catch' || method === 'finally') return back(method)
    }
    const maker = sayAsync(ref, reading) ?? (isName(tools.src(callee)) ? `${tools.src(callee)}()` : null)
    return maker ? `the promise of ${maker}` : 'the promise'
}

// Who waited for a promise and now gets in line.
const describeWaiter = (job: QueuedJob, reading: Reading) => {
    const called = sayAsync(job.promise, reading)
    if (job.kind === 'await') return say(`the rest of ${called ?? 'an async function'}`, `the continuation of ${called ?? 'an async function'}`)
    if (job.kind === 'item') return say('a job of the for await loop', 'a job of the for await...of loop')
    if (job.kind === 'yield') return `the yield of ${called ?? GENERATOR}`
    if (job.kind === 'close') return say(`the end of ${called ?? GENERATOR}`, `the completion of ${called ?? GENERATOR}`)
    if (job.kind === 'pass') {
        const method = methodOf(job)
        if (['all', 'allSettled', 'race', 'any'].includes(method)) return say(`a job that tells Promise.${method}`, `a job that reports to Promise.${method}`)
        return job.status === 'rejected'
            ? say('a job that passes the error on to the next promise', 'a job that forwards the rejection reason to the next promise')
            : say('a job that passes the value on to the next promise', 'a job that forwards the value to the next promise')
    }
    return say(`the function given to ${methodOf(job)}`, `the ${methodOf(job)} callback`)
}

// A promise gets its value or its error, or starts to wait for another promise.
export const readSettle: Reader = (tools, moment) => {
    const { reading, step, before, heap, note } = moment
    const ref = step.settled
    const state = ref === undefined ? undefined : heap[ref]?.promise
    // The promise of an async call that just closed: from here on it is known by that call.
    if (ref !== undefined && reading.closedAsync) reading.asyncCalls.set(ref, reading.closedAsync)
    reading.closedAsync = null
    if (ref === undefined || !state) {
        note.sentence = say('A promise has its value.', 'A promise is settled.')
        return
    }
    const name = capitalize(namePromise(ref, tools, moment))
    if (state.status === 'pending') {
        note.sentence = say(
            `${name} was given another promise, so it waits for that one and will end the same way. A job that links the two gets in line.`,
            `${name} is resolved with another promise, so it stays pending and follows that one. A job that subscribes to it is queued as a microtask.`,
        )
        return
    }
    const what = state.status === 'fulfilled'
        ? `is fulfilled with ${formatSaid(state.value, heap)}`
        : `is rejected with ${formatError(state.value, heap)}`
    const waiters = findNew(step, before).jobs.map(job => describeWaiter(job, reading))
    if (waiters.length === 0) {
        note.sentence = state.status === 'fulfilled'
            ? say(`${name} ${what}. Nothing waits for it.`, `${name} ${what}. It has no reactions registered.`)
            : say(`${name} ${what}. Nothing waits for it yet: a catch can still take the error.`, `${name} ${what}. No handler is attached yet: a later catch can still handle the rejection.`)
    } else if (waiters.length === 1) {
        note.sentence = say(
            `${name} ${what}. ${capitalize(waiters[0])} waited for it and gets in line.`,
            `${name} ${what}. Its reaction, ${waiters[0]}, is queued as a microtask.`,
        )
    } else {
        note.sentence = say(
            `${name} ${what}. ${waiters.length} jobs waited for it. They get in line in the order they were set up.`,
            `${name} ${what}. ${waiters.length} reactions are queued as microtasks, in the order they were registered.`,
        )
    }
}

// What a built-in printed in this step, for the end of a sentence.
const describePrint = ({ step, heap }: Moment) => {
    const entry = step.consoleAdded?.[step.consoleAdded.length - 1]
    return entry ? say(` It prints ${formatPrint(entry.values, heap)}.`, ` It logs ${formatPrint(entry.values, heap)}.`) : ''
}

// Something that waited in a queue starts to run.
export const readJob: Reader = (tools, moment) => {
    const { step, before, heap, note } = moment
    const job = step.job
    if (!job) return
    const turn = startTurn(moment)
    const fnObject = job.fn ? heap[job.fn.ref] : undefined
    const isNative = fnObject?.type === 'function' && Boolean(fnObject.native)
    const fn = nameFunction(job.fn, heap, tools, job.node)
    const method = methodOf(job)

    if (job.kind === 'timeout' || job.kind === 'interval') {
        const { clock } = step.memorySnapshot.queues
        const was = before?.memorySnapshot.queues.clock ?? 0
        const due = clock > was
            ? say(`Nothing is in line, so the clock jumps to ${clock} ms. A timer is due`, `The microtask queue is empty, so the clock moves to ${clock} ms and a timer task is dequeued`)
            : say(`Another timer is due at ${clock} ms`, `Another timer task is due at ${clock} ms`)
        const args = (job.args ?? []).map(item => formatShort(item, heap)).join(', ')
        // A function without a name is not quoted: its card opens at the next step.
        const runs = isNative ? `it calls ${fn}(${args}).${describePrint(moment)}`
            : isName(fn) ? say(`${fn} runs now.`, `${fn} is called now.`) : say('its function runs now.', 'its callback is called now.')
        note.sentence = `${turn}${due}: ${runs}`
        return
    }
    const next = `${turn}${say('Next in line: ', 'The event loop dequeues a microtask: ')}`
    const value = formatSaid(job.value, heap)
    if (method === 'finally' && (job.kind === 'thenable' || job.kind === 'pass')) {
        // finally waits for what its function gave back before it passes on what the promise had.
        note.sentence = next + say(
            'a job of finally itself, with no code of the program. It brings what the promise had one turn closer to the next promise.',
            'an internal job of finally, with no user code. It forwards the original settlement one microtask closer to the next promise.',
        )
    } else if (job.kind === 'item') {
        // A for await loop over a plain list gets each item one turn later than an await would.
        let brings = say(`brings ${value} one turn closer to the loop`, `forwards the value ${value} one microtask closer to the loop`)
        if (job.status === 'rejected') brings = say(`brings the error, ${formatError(job.value, heap)}, one turn closer to the loop`, `forwards the rejection reason, ${formatError(job.value, heap)}, one microtask closer to the loop`)
        else if (job.loopWait === 'none') brings = say('tells the loop, one turn later, that the list has no more items', 'tells the loop, one microtask later, that the iterator is done')
        else if (job.loopWait === 'leave') brings = say('brings the end of the loop one turn closer', 'brings the completion of the loop one microtask closer')
        note.sentence = next + say(`a job of for await itself. It ${brings}.`, `an internal job of for await...of. It ${brings}.`)
    } else if (job.kind === 'yield' || job.kind === 'close') {
        // An async generator answers whoever asked, one turn after its yield or after return().
        const name = sayAsync(job.promise, moment.reading) ?? GENERATOR
        if (job.kind === 'close') {
            note.sentence = next + say(
                `${name} was told to stop. None of its code runs: it only says that it is done.`,
                `${name} was closed by return(). No user code runs: it only resolves its promise with done: true.`,
            )
        } else if (job.status === 'rejected') {
            note.sentence = next + say(`the promise ${name} yielded was rejected with ${formatError(job.value, heap)}.`, `the promise yielded by ${name} was rejected with ${formatError(job.value, heap)}.`)
        } else {
            note.sentence = next + say(`${name} hands over its item, ${value}.`, `${name} delivers its yielded value, ${value}, as an iterator result.`)
        }
    } else if (job.kind === 'thenable') {
        note.sentence = next + say(
            'a promise was given another promise, so it asks that one to tell it when it is done.',
            'a promise was resolved with another promise, so this job calls its then to follow it.',
        )
    } else if (job.kind === 'pass') {
        const isGroup = ['all', 'allSettled', 'race', 'any'].includes(method)
        const target = isGroup ? `to Promise.${method}` : say('on to the next promise', 'to the next promise in the chain')
        note.sentence = next + (job.status === 'rejected'
            ? say(`a job without a function. It only passes the error, ${formatError(job.value, heap)}, ${target}.`, `an internal job with no callback. It forwards the rejection reason, ${formatError(job.value, heap)}, ${target}.`)
            : say(`a job without a function. It only passes the value, ${value}, ${target}.`, `an internal job with no callback. It forwards the value, ${value}, ${target}.`))
    } else if (job.kind === 'microtask') {
        // A function without a name is not quoted: its card opens at the next step.
        const named = isName(fn) ? `, ${fn}` : ''
        note.sentence = next + (isNative
            ? say(`${fn}, given to queueMicrotask, is called.`, `${fn}, passed to queueMicrotask, is called.`) + describePrint(moment)
            : say(`the function given to queueMicrotask${named}.`, `the callback passed to queueMicrotask${named}.`))
    } else {
        let gets = say(`It gets ${value}, the value of the promise it waited for.`, `It receives ${value}, the fulfillment value.`)
        if (job.status === 'rejected') gets = say(`It gets the error of the promise it waited for, ${formatError(job.value, heap)}.`, `It receives the rejection reason, ${formatError(job.value, heap)}.`)
        if (job.kind === 'finally') gets = say('It gets nothing: it runs whether the promise was fulfilled or rejected.', 'It receives no argument: it runs on fulfillment and on rejection.')
        note.sentence = next + (isNative
            ? `${say(`${fn}, given to ${method}.`, `${fn}, passed to ${method}, is called.`)} ${gets}${describePrint(moment)}`
            : `${say(`the function given to ${method}.`, `the ${method} callback.`)} ${gets}`)
    }
}

// A built-in of promises or timers was called: what it did, in place of "x is y". Says whether
// it read the step: when not, the reader of any other value goes on. The code of the call is
// not quoted, the stage marks it: `code` is not read.
export const readNative: (tools: Tools, moment: Moment, code?: string) => boolean = (tools, moment) => {
    const { step, before, node, heap, value, valueText, note } = moment
    const native = step.nativeCall
    const call = node as unknown as ESTree.CallExpression
    const state = value?.type === 'reference' ? heap[value.ref]?.promise : undefined
    const added = findNew(step, before)
    const firstArgument = call.arguments?.[0] as ESTree.Node | undefined
    // The function by its name. One without a name is not quoted: it is on the line that runs.
    const written = firstArgument ? tools.src(firstArgument) : ''
    const named = firstArgument?.type === 'FunctionExpression' && firstArgument.id ? firstArgument.id.name
        : firstArgument && firstArgument.type !== 'ArrowFunctionExpression' && firstArgument.type !== 'FunctionExpression' && isName(written) ? written : null
    const fn = named ?? say('the function', 'the callback')
    // What a promise holds already, in a sentence: " It is fulfilled already, with 1."
    const holds = (status: 'fulfilled' | 'rejected', held: JSValue | undefined) => status === 'fulfilled'
        ? say(`It is fulfilled already, with ${formatSaid(held, heap)}.`, `It is already fulfilled with ${formatSaid(held, heap)}.`)
        : say(`It is rejected already, with ${formatError(held, heap)}.`, `It is already rejected with ${formatError(held, heap)}.`)

    if (native === 'Promise') {
        // The code that made it is on the line that runs: it is not quoted.
        const made = say('A new promise is made.', 'new Promise creates a promise object.')
        if (state?.status === 'fulfilled' || state?.status === 'rejected') note.sentence = `${made} ${holds(state.status, state.value)}`
        else note.sentence = `${made} ${say('It is pending: it has no value yet.', 'It is pending: not settled yet.')}${warnOfNoResolve(firstArgument, tools.src)}`
    } else if (native === 'Promise.prototype.then' || native === 'Promise.prototype.catch' || native === 'Promise.prototype.finally') {
        const method = native.slice('Promise.prototype.'.length)
        const back = say(`${method} gives back a new promise`, `${method} returns a new promise`)
        const when = method === 'then' ? say('when the promise is fulfilled', 'on fulfillment')
            : method === 'catch' ? say('only if the promise is rejected', 'only on rejection')
                : say('when the promise is done, fulfilled or rejected', 'once the promise settles, fulfilled or rejected')
        const job = added.jobs[0]
        const isError = job?.status === 'rejected'
        if (job?.kind === 'pass') {
            note.sentence = say(
                `The promise is ${job.status} already, and this ${method} has no function for that. ${back}: the ${isError ? 'error' : 'value'} will pass on to it.`,
                `The promise is already ${job.status}, and this ${method} has no handler for that. ${back}, and the ${isError ? 'rejection reason' : 'value'} is forwarded to it.`,
            )
        } else if (job) {
            note.sentence = say(
                `The promise has its ${isError ? 'error' : 'value'} already, so the function waits in line: it runs after this code. ${back}, for the function's answer.`,
                `The promise is settled already, so the callback is queued as a microtask: it runs after the current code. ${back} for the callback's return value.`,
            )
        } else {
            note.sentence = say(
                `${method} keeps the function for later: it runs ${when}. ${back}, for the function's answer.`,
                `${method} registers the callback: it runs ${when}. ${back} for the callback's return value.`,
            )
        }
    } else if (native?.startsWith('AsyncGenerator.prototype.') && state) {
        const method = native.slice('AsyncGenerator.prototype.'.length)
        const gives = method === 'next' ? say('next() gives a promise for the next item.', 'next() returns a promise for the next iterator result.')
            : method === 'return' ? say('return() tells the generator to stop. It gives a promise for the last answer.', 'return() closes the generator. It returns a promise for the final iterator result.')
                : say('throw() sends an error into the generator. It gives a promise for what comes next.', 'throw() throws an exception into the generator. It returns a promise for the next iterator result.')
        const now = state.status === 'pending' ? say('It is still pending.', 'It is pending.') : holds(state.status, state.value)
        note.sentence = `${gives} ${now}`
    } else if (native === 'resolve' || native === 'reject') {
        note.sentence = before?.type === 'settle'
            ? say(`${native} gives nothing back. The code goes on with what comes next.`, `${native} returns undefined. Execution continues.`)
            : say(`This promise was settled before, so ${native} changes nothing.`, `The promise is already settled, so this ${native} call is ignored.`)
    } else if (native === 'setTimeout' || native === 'setInterval') {
        const timer = added.timers[0]
        const delay = timer?.delay ?? 0
        const when = native === 'setInterval'
            ? say(`every ${Math.max(1, delay)} ms, until clearInterval stops it`, `every ${Math.max(1, delay)} ms, until clearInterval cancels it`)
            : delay > 0 ? say(`after ${delay} ms`, `as a task after ${delay} ms`) : say('as soon as it can, after this code and what waits in line', 'as a task, after the current code and every microtask')
        const goesOn = native === 'setTimeout' && delay <= 0 ? '' : say(' The code does not wait.', ' The call does not block.')
        // The timer's number matters only where the code keeps it.
        const isAlone = moment.frame.root?.type === 'ExpressionStatement' && (moment.frame.root as unknown as ESTree.ExpressionStatement).expression === (call as ESTree.Expression)
        const isShortAnswer = tools.deciders.shorts.has(step.node as ESTree.Node) && moment.frame.id !== 0
        const number = isAlone ? ''
            : isShortAnswer ? say(` ${ARROW_GIVES} the timer's number, ${valueText}.`, ` ${ARROW_RETURNS} the timer ID, ${valueText}.`)
                : say(` ${native} gives back the timer's number, ${valueText}.`, ` ${native} returns the timer ID, ${valueText}.`)
        note.sentence = say(`A timer is set: ${fn} runs ${when}.${goesOn}${number}`, `${native} schedules a timer: ${fn} runs ${when}.${goesOn}${number}`)
    } else if (native === 'clearTimeout' || native === 'clearInterval') {
        const old = before?.memorySnapshot.queues
        const isGone = (old?.timers.length ?? 0) > step.memorySnapshot.queues.timers.length || step.memorySnapshot.queues.running?.kind === 'interval'
        const again = native === 'clearInterval' ? ' again' : ''
        note.sentence = isGone
            ? say(`The timer is stopped: its function will not run${again}.`, `The timer is cancelled: its callback will not run${again}.`)
            : say('No such timer waits any more, so nothing changes.', 'No pending timer has that ID, so nothing changes.')
    } else if (native === 'queueMicrotask') {
        note.sentence = say(
            `${capitalize(fn)} gets in line. It runs right after this code, before any timer.`,
            `${capitalize(fn)} is queued as a microtask. It runs as soon as the call stack is empty, before any timer task.`,
        )
    } else if (native === 'Promise.resolve' && state?.status === 'fulfilled') {
        note.sentence = say(`Promise.resolve gives a promise that is fulfilled already, with ${formatSaid(state.value, heap)}.`, `Promise.resolve returns a promise already fulfilled with ${formatSaid(state.value, heap)}.`)
    } else if (native === 'Promise.reject' && state?.status === 'rejected') {
        note.sentence = say(`Promise.reject gives a promise that is rejected already, with ${formatError(state.value, heap)}.`, `Promise.reject returns a promise already rejected with ${formatError(state.value, heap)}.`)
    } else if (native === 'Promise.all') {
        note.sentence = say(
            'Promise.all gives one promise for the whole list. It is fulfilled when every promise in the list is, with the list of their values. One rejection rejects it.',
            'Promise.all returns one promise for the whole iterable. It fulfills with an array of the values once all inputs fulfill, and rejects on the first rejection.',
        )
    } else if (native === 'Promise.allSettled') {
        note.sentence = say(
            'Promise.allSettled gives one promise for the whole list. It is fulfilled when every promise in the list is done, with what became of each.',
            'Promise.allSettled returns one promise that fulfills once every input settles, with an array of outcome objects.',
        )
    } else if (native === 'Promise.race') {
        note.sentence = say('Promise.race gives one promise that ends the way the first promise in the list ends.', 'Promise.race returns a promise that settles the same way as the first input to settle.')
    } else if (native === 'Promise.any') {
        note.sentence = say(
            'Promise.any gives one promise that is fulfilled with the first value. It is rejected only when every promise in the list is rejected.',
            'Promise.any returns a promise that fulfills with the first fulfillment value. It rejects with an AggregateError only if every input rejects.',
        )
    } else {
        return false
    }
    return true
}

// The card of a function that was called from a queue, or by new Promise, closes: where its
// answer or its error goes. undefined for any other card.
// `isLost`: the function has no return, and another then waits for its answer.
export const describeCallbackEnd = (finished: FrameState, step: ExecStep, answer: string, isLost = false): string | undefined => {
    const { title, calledBy } = finished
    const failed = step.bubbleUp === 'throw'
    if (calledBy === 'then' || calledBy === 'catch' || calledBy === 'finally') {
        if (failed) return say(`An error ends ${title}. It goes into the promise that ${calledBy} gave back.`, `${title} throws, so the promise returned by ${calledBy} is rejected with the exception.`)
        if (isLost && calledBy === 'then') return say(`The ${title} card is finished. It has no return, so the next then gets undefined.`, `${title} has no return statement, so it returns undefined and the next then receives undefined.`)
        return calledBy === 'finally'
            ? say(`The ${title} card is finished. finally does not use its answer: it passes on what the promise had.`, `${title} is popped off the call stack. finally ignores its return value and passes the original settlement on.`)
            : say(`The ${title} card is finished. Its answer, ${answer}, goes into the promise that ${calledBy} gave back.`, `${title} returns ${answer}, which resolves the promise returned by ${calledBy}.`)
    }
    if (calledBy === 'new Promise') {
        return failed
            ? say(`An error ends ${title}. new Promise catches it and rejects the promise with it.`, `${title} throws. The Promise constructor catches the exception and rejects the promise with it.`)
            : say(`The ${title} card is finished. new Promise does not use its answer.`, `${title} is popped off the call stack. The Promise constructor ignores its return value.`)
    }
    if (calledBy === 'setTimeout' || calledBy === 'setInterval' || calledBy === 'queueMicrotask') {
        return failed
            ? say(`An error ends ${title}. No code is left around it that could catch the error.`, `${title} throws. No try...catch encloses it, so the exception is uncaught.`)
            : say(`The ${title} card is finished. Nothing uses its answer.`, `${title} is popped off the call stack. Its return value is ignored.`)
    }
    return undefined
}
