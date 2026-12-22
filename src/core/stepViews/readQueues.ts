import * as ESTree from 'estree'
import { ExecStep, Heap, JSValue, QueuedJob } from '@/core/types'
import type { QueueItem, QueuesView } from '@/core/stepViews/types'
import { formatError, formatPrint, formatShort, formatSaid } from '@/core/stepViews/values'
import { FrameState, Moment, Reader, Reading, Tools } from '@/core/stepViews/reading'
import { MAX_QUOTE } from '@/core/stepViews/code'
import { warnOfNoResolve } from '@/core/stepViews/hints'

// The steps of code that runs later: something waits in a queue, a job that waited starts,
// a promise gets its value. And the queues themselves, as the stage lists them.

const MAX_CODE = 28

// How a sentence starts that says what an arrow function without { } gives back.
export const ARROW_GIVES = 'The arrow function gives back'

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

// The queues at a step, as the stage lists them.
export const viewQueues = (tools: Tools, step: ExecStep, before: ExecStep | undefined, reading: Reading): QueuesView => {
    const memory = step.memorySnapshot
    const { queues, heap } = memory
    const added = findNew(step, before)
    const toItem = (job: QueuedJob, isNew: boolean): QueueItem => ({
        id: job.id,
        label: labelJob(job, heap, tools, reading),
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
        ? 'The main program is done. Now the event loop runs what waits, one at a time. '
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
    if (origin?.type === 'NewExpression') return 'the promise made by new Promise'
    if (origin?.type !== 'CallExpression') return 'the promise'
    const callee = origin.callee
    if (callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier') {
        const method = callee.property.name
        if (callee.object.type === 'Identifier' && callee.object.name === 'Promise') return `the promise that Promise.${method} gave back`
        if (method === 'then' || method === 'catch' || method === 'finally') return `the promise that ${method} gave back`
    }
    return `the promise of ${findAsync(ref, reading) ?? `${tools.src(callee)}()`}`
}

// Who waited for a promise and now goes to the microtask queue.
const describeWaiter = (job: QueuedJob, reading: Reading) => {
    if (job.kind === 'await') return `the rest of ${findAsync(job.promise, reading) ?? 'an async function'}`
    if (job.kind === 'item') return 'a job of the for await loop'
    if (job.kind === 'yield') return `the yield of ${findAsync(job.promise, reading) ?? GENERATOR}`
    if (job.kind === 'close') return `the end of ${findAsync(job.promise, reading) ?? GENERATOR}`
    if (job.kind === 'pass') {
        const method = methodOf(job)
        if (['all', 'allSettled', 'race', 'any'].includes(method)) return `a job that tells Promise.${method}`
        return `a job that passes ${job.status === 'rejected' ? 'the error' : 'the value'} on to the next promise`
    }
    return `the function given to ${methodOf(job)}`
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
        note.sentence = 'A promise has its value.'
        return
    }
    const name = capitalize(namePromise(ref, tools, moment))
    if (state.status === 'pending') {
        note.sentence = `${name} was given another promise, so it waits for that one and will end the same way. A job that links the two goes to the microtask queue.`
        return
    }
    const what = state.status === 'fulfilled'
        ? `is fulfilled with ${formatSaid(state.value, heap)}`
        : `is rejected with ${formatError(state.value, heap)}`
    const waiters = findNew(step, before).jobs.map(job => describeWaiter(job, reading))
    if (waiters.length === 0) {
        note.sentence = state.status === 'fulfilled'
            ? `${name} ${what}. Nothing waits for it.`
            : `${name} ${what}. Nothing waits for it yet: a catch can still take the error.`
    } else if (waiters.length === 1) {
        note.sentence = `${name} ${what}. ${capitalize(waiters[0])} waited for it and goes to the microtask queue.`
    } else {
        note.sentence = `${name} ${what}. ${waiters.length} jobs waited for it. They go to the microtask queue in the order they were set up.`
    }
}

// What a built-in printed in this step, for the end of a sentence.
const describePrint = ({ step, heap }: Moment) => {
    const entry = step.consoleAdded?.[step.consoleAdded.length - 1]
    return entry ? ` It prints ${formatPrint(entry.values, heap)}.` : ''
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
            ? `The microtask queue is empty, so the clock jumps to ${clock} ms. A timer is due`
            : `Another timer is due at ${clock} ms`
        const args = (job.args ?? []).map(item => formatShort(item, heap)).join(', ')
        // A function without a name is not quoted: its card opens at the next step.
        const runs = isNative ? `it calls ${fn}(${args}).${describePrint(moment)}` : `${isName(fn) ? fn : 'its function'} runs now.`
        note.sentence = `${turn}${due}: ${runs}`
        return
    }
    const next = `${turn}Next from the microtask queue: `
    if (method === 'finally' && (job.kind === 'thenable' || job.kind === 'pass')) {
        // finally waits for what its function gave back before it passes on what the promise had.
        note.sentence = `${next}a job of finally itself, with no code of the program. It brings what the promise had one turn closer to the next promise.`
    } else if (job.kind === 'item') {
        // A for await loop over a plain list gets each item one turn later than an await would.
        let brings = `brings ${formatSaid(job.value, heap)} one turn closer to the loop`
        if (job.status === 'rejected') brings = `brings the error, ${formatError(job.value, heap)}, one turn closer to the loop`
        else if (job.loopWait === 'none') brings = 'tells the loop, one turn later, that the list has no more items'
        else if (job.loopWait === 'leave') brings = 'brings the end of the loop one turn closer'
        note.sentence = `${next}a job of for await itself. It ${brings}.`
    } else if (job.kind === 'yield' || job.kind === 'close') {
        // An async generator answers whoever asked, one turn after its yield or after return().
        const name = findAsync(job.promise, moment.reading) ?? GENERATOR
        if (job.kind === 'close') note.sentence = `${next}${name} was told to stop. None of its code runs: it only says that it is done.`
        else if (job.status === 'rejected') note.sentence = `${next}the promise ${name} yielded was rejected with ${formatError(job.value, heap)}.`
        else note.sentence = `${next}${name} hands over its item, ${formatSaid(job.value, heap)}.`
    } else if (job.kind === 'thenable') {
        note.sentence = `${next}a promise was given another promise, so it asks that one to tell it when it is done.`
    } else if (job.kind === 'pass') {
        const target = ['all', 'allSettled', 'race', 'any'].includes(method) ? `to Promise.${method}` : 'on to the next promise'
        note.sentence = job.status === 'rejected'
            ? `${next}a job without a function. It only passes the error, ${formatError(job.value, heap)}, ${target}.`
            : `${next}a job without a function. It only passes the value, ${formatSaid(job.value, heap)}, ${target}.`
    } else if (job.kind === 'microtask') {
        note.sentence = `${next}${isNative ? `${fn}, given to queueMicrotask, is called.${describePrint(moment)}` : `the function given to queueMicrotask, ${fn}.`}`
    } else {
        let gets = `It gets ${formatSaid(job.value, heap)}, the value of the promise it waited for.`
        if (job.status === 'rejected') gets = `It gets the error of the promise it waited for, ${formatError(job.value, heap)}.`
        if (job.kind === 'finally') gets = 'It gets nothing: it runs whether the promise was fulfilled or rejected.'
        note.sentence = isNative
            ? `${next}${fn}, given to ${method}. ${gets}${describePrint(moment)}`
            : `${next}the function given to ${method}. ${gets}`
    }
}

// A built-in of promises or timers was called: what it did, in place of "x is y". Says whether
// it read the step: when not, the reader of any other value goes on.
export const readNative = (tools: Tools, moment: Moment, code: string): boolean => {
    const { step, before, node, heap, value, valueText, note } = moment
    const native = step.nativeCall
    const call = node as unknown as ESTree.CallExpression
    const state = value?.type === 'reference' ? heap[value.ref]?.promise : undefined
    const added = findNew(step, before)
    const firstArgument = call.arguments?.[0] as ESTree.Node | undefined
    // The function by its name. One without a name is not quoted: it is on the line that runs.
    let fn = firstArgument ? shortCode(tools.src(firstArgument)) : 'the function'
    if (firstArgument?.type === 'FunctionExpression' || firstArgument?.type === 'ArrowFunctionExpression') {
        fn = firstArgument.type === 'FunctionExpression' && firstArgument.id ? firstArgument.id.name : 'the function'
    }

    if (native === 'Promise') {
        // long code is on the line that runs: it is not quoted
        const made = code.length > MAX_QUOTE ? 'new Promise made a promise.' : `${code} is a new promise.`
        if (state?.status === 'fulfilled') note.sentence = `${made} It is fulfilled already, with ${formatSaid(state.value, heap)}.`
        else if (state?.status === 'rejected') note.sentence = `${made} It is rejected already, with ${formatError(state.value, heap)}.`
        else note.sentence = `${made} It is pending: it has no value yet.${warnOfNoResolve(firstArgument, tools.src)}`
    } else if (native === 'Promise.prototype.then' || native === 'Promise.prototype.catch' || native === 'Promise.prototype.finally') {
        const method = native.slice('Promise.prototype.'.length)
        const back = `${method} gives back a new promise`
        const when = method === 'then' ? 'when the promise is fulfilled' : method === 'catch' ? 'only if the promise is rejected' : 'when the promise is done, fulfilled or rejected'
        const job = added.jobs[0]
        if (job?.kind === 'pass') note.sentence = `The promise is ${job.status} already, and this ${method} has no function for that. ${back}: the ${job.status === 'rejected' ? 'error' : 'value'} will pass on to it.`
        else if (job) note.sentence = `The promise has its ${job.status === 'rejected' ? 'error' : 'value'} already, so the function goes to the microtask queue: it runs after this code. ${back}, for the function's answer.`
        else note.sentence = `${method} keeps the function for later: it runs ${when}. ${back}, for the function's answer.`
    } else if (native?.startsWith('AsyncGenerator.prototype.') && state) {
        const method = native.slice('AsyncGenerator.prototype.'.length)
        const gives = method === 'next' ? 'next() gives a promise for the next item.'
            : method === 'return' ? 'return() tells the generator to stop. It gives a promise for the last answer.'
                : 'throw() sends an error into the generator. It gives a promise for what comes next.'
        const now = state.status === 'pending' ? 'It is still pending.'
            : state.status === 'fulfilled' ? `It is fulfilled already, with ${formatSaid(state.value, heap)}.`
                : `It is rejected already, with ${formatError(state.value, heap)}.`
        note.sentence = `${gives} ${now}`
    } else if (native === 'resolve' || native === 'reject') {
        note.sentence = before?.type === 'settle'
            ? `${native} gives nothing back. The code goes on with what comes next.`
            : `This promise was settled before, so ${native} changes nothing.`
    } else if (native === 'setTimeout' || native === 'setInterval') {
        const timer = added.timers[0]
        const delay = timer?.delay ?? 0
        const when = native === 'setInterval'
            ? `every ${Math.max(1, delay)} ms, until clearInterval stops it`
            : delay > 0 ? `after ${delay} ms` : 'as soon as it can, after this code and every promise job'
        const goesOn = native === 'setTimeout' && delay <= 0 ? '' : ' The code does not wait.'
        // The timer's number matters only where the code keeps it.
        const isAlone = moment.frame.root?.type === 'ExpressionStatement' && (moment.frame.root as unknown as ESTree.ExpressionStatement).expression === (call as ESTree.Expression)
        const isShortAnswer = tools.deciders.shorts.has(step.node as ESTree.Node) && moment.frame.id !== 0
        const number = isAlone ? '' : isShortAnswer ? ` ${ARROW_GIVES} the timer's number, ${valueText}.` : ` ${native} gives back the timer's number, ${valueText}.`
        note.sentence = `A timer is set: ${fn} runs ${when}.${goesOn}${number}`
    } else if (native === 'clearTimeout' || native === 'clearInterval') {
        const old = before?.memorySnapshot.queues
        const isGone = (old?.timers.length ?? 0) > step.memorySnapshot.queues.timers.length || step.memorySnapshot.queues.running?.kind === 'interval'
        note.sentence = isGone
            ? `The timer is stopped: its function will not run${native === 'clearInterval' ? ' again' : ''}.`
            : 'No such timer waits any more, so nothing changes.'
    } else if (native === 'queueMicrotask') {
        note.sentence = `${capitalize(fn)} goes to the microtask queue. It runs right after this code, before any timer.`
    } else if (native === 'Promise.resolve' && state?.status === 'fulfilled') {
        note.sentence = `Promise.resolve gives a promise that is fulfilled already, with ${formatSaid(state.value, heap)}.`
    } else if (native === 'Promise.reject' && state?.status === 'rejected') {
        note.sentence = `Promise.reject gives a promise that is rejected already, with ${formatError(state.value, heap)}.`
    } else if (native === 'Promise.all') {
        note.sentence = 'Promise.all gives one promise for the whole list. It is fulfilled when every promise in the list is, with the list of their values. One rejection rejects it.'
    } else if (native === 'Promise.allSettled') {
        note.sentence = 'Promise.allSettled gives one promise for the whole list. It is fulfilled when every promise in the list is done, with what became of each.'
    } else if (native === 'Promise.race') {
        note.sentence = 'Promise.race gives one promise that ends the way the first promise in the list ends.'
    } else if (native === 'Promise.any') {
        note.sentence = 'Promise.any gives one promise that is fulfilled with the first value. It is rejected only when every promise in the list is rejected.'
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
        if (failed) return `An error ends ${title}. It goes into the promise that ${calledBy} gave back.`
        if (isLost && calledBy === 'then') return `The ${title} card is finished. It has no return, so the next then gets undefined.`
        return calledBy === 'finally'
            ? `The ${title} card is finished. finally does not use its answer: it passes on what the promise had.`
            : `The ${title} card is finished. Its answer, ${answer}, goes into the promise that ${calledBy} gave back.`
    }
    if (calledBy === 'new Promise') {
        return failed
            ? `An error ends ${title}. new Promise catches it and rejects the promise with it.`
            : `The ${title} card is finished. new Promise does not use its answer.`
    }
    if (calledBy === 'setTimeout' || calledBy === 'setInterval' || calledBy === 'queueMicrotask') {
        return failed
            ? `An error ends ${title}. No code is left around it that could catch the error.`
            : `The ${title} card is finished. Nothing uses its answer.`
    }
    return undefined
}
