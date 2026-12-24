import * as ESTree from 'estree'
import { MAX_QUOTE, RangedNode, rangeKey } from '@/core/stepViews/code'
import { FrameState, Moment, Reader, nameOf, release } from '@/core/stepViews/reading'
import { startTurn } from '@/core/stepViews/readQueues'
import { isAdvanced, say } from '@/core/stepViews/level'

// The steps of a call that pauses in the middle and goes on later: a generator between two
// next() calls, or an async function at an await. Its card leaves the stack when it pauses and
// comes back when it is woken up. It stays one card all along, with its code and its memory
// as they were.

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1)

// A card by name, in the words of the level: the code that called a generator is "the caller"
// for an advanced learner.
const nameCaller = (frame: FrameState | undefined, atStart = false) =>
    frame?.id === 0 && isAdvanced() ? (atStart ? 'The caller' : 'the caller') : nameOf(frame, atStart)

// The askers below, in the words of an advanced learner.
const ADVANCED_ASKERS: Record<string, string | undefined> = {
    'the loop': 'the for...of loop',
    'the for await loop': 'the for await...of loop',
    'the pattern': 'the destructuring pattern',
    'the spread': 'the spread syntax',
}

// Who asks for the next item when no code writes the call: 'the loop', 'the spread', 'yield*'.
const nameAsker = (calledBy: string, caller: FrameState | undefined, atStart = false) => {
    if (calledBy === 'yield*') return `${atStart ? 'The' : 'the'} yield* in ${nameCaller(caller)}`
    const named = isAdvanced() ? ADVANCED_ASKERS[calledBy] ?? calledBy : calledBy
    return atStart ? capitalize(named) : named
}

// Who gets what a paused call hands over: the code that woke it, by name.
const receiverOf = (paused: FrameState, caller: FrameState | undefined) =>
    paused.calledBy ? nameAsker(paused.calledBy, caller) : nameCaller(caller)

// Code a sentence may name: a name, a value written plainly, a property of a name.
const isPlain = (node: ESTree.Node): boolean =>
    node.type === 'Identifier' || node.type === 'Literal' || node.type === 'ThisExpression'
    || (node.type === 'MemberExpression' && !node.computed && isPlain(node.object))

// A call by its code when that is short and holds no other code: `g.next(5)`. Else by what it
// calls: "the k.throw call". null when it is no such call.
const nameCall = (node: ESTree.Node | null | undefined, src: (node: ESTree.Node) => string, atStart = false) => {
    if (node?.type !== 'CallExpression') return null
    const code = src(node)
    if (node.arguments.every(part => isPlain(part as ESTree.Node)) && isPlain(node.callee as ESTree.Node) && code.length <= MAX_QUOTE / 2) return code
    return isPlain(node.callee as ESTree.Node) ? `${atStart ? 'The' : 'the'} ${src(node.callee)} call` : null
}

// Whether a call is a method of a generator the code calls: g.next(), g.return(9), g.throw(error).
const isGeneratorCall = (node: ESTree.Node) =>
    node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && !node.callee.computed
    && node.callee.property.type === 'Identifier' && ['next', 'return', 'throw'].includes(node.callee.property.name)

// Whether an await waits for a promise: what stands in the place of the code after `await`.
const awaitsPromise = (frame: FrameState, node: RangedNode) => {
    const awaited = (node as unknown as ESTree.AwaitExpression).argument as RangedNode | undefined
    return awaited !== undefined && frame.subs.get(rangeKey(awaited.range))?.type === 'promise'
}

// The main program, as the sentences name it when it waits at an await of its own.
const MAIN = 'the main program'

// The title of a paused call in a sentence: the main program is the top-level code for an
// advanced learner.
const sayTitle = (title: string) => title === MAIN ? say(MAIN, 'the top-level code') : title

// Why a call has to wait at its await, also when the value is there already.
const whyWait = ({ before, frame, node, memory }: Moment, title: string) => {
    const known = new Set(before?.memorySnapshot.queues.jobs.map(job => job.id))
    const isQueued = memory.queues.jobs.some(job => job.kind === 'await' && !known.has(job.id))
    if (!awaitsPromise(frame, node)) {
        return say(
            `An await always waits a turn, even for a ready value: the rest of ${title} goes to the microtask queue.`,
            `await suspends even for a value that is not a promise: the continuation of ${sayTitle(title)} is queued as a microtask.`,
        )
    }
    if (isQueued) return say('The promise is done already, but an await always waits a turn.', 'The promise is settled already, but await still resumes in a later microtask.')
    return say('The promise it waits for is still pending.', 'The awaited promise is still pending.')
}

// Where a call waits as an await does: at an await, at the return or at a yield of an async
// generator, or at the list of a `for await` loop.
const placeOf = (node: RangedNode) => {
    const code = node as unknown as ESTree.Node
    if (code.type === 'YieldExpression') return code.delegate ? 'yield*' : 'yield'
    return code.type === 'AwaitExpression' ? 'await' : code.type === 'ReturnStatement' ? 'return' : 'for await'
}

const isLoopWait = (node: RangedNode) => placeOf(node) === 'for await'

// Why a call has to wait at its `for await` loop: for an item, or for the news that there is none.
const whyLoopWaits = ({ before, step, memory }: Moment) => {
    const known = new Set(before?.memorySnapshot.queues.jobs.map(job => job.id))
    const queued = memory.queues.jobs.filter(job => (job.kind === 'await' || job.kind === 'item') && !known.has(job.id))
    const waits = step.loopWait ?? 'item'
    if (waits === 'leave') return say('The loop was left early: a for await loop then waits one more turn.', 'The loop was exited early: for await...of waits one more microtask before it completes.')
    if (waits === 'none') return say('The list has no more items. The loop learns that one turn later.', 'The iterator is done. The loop learns it one microtask later.')
    return queued.length > 0
        ? say('The loop waits a turn for each item, even a ready one, in the microtask queue.', 'for await...of awaits each iterator result, even a ready one, as a microtask.')
        : say('The loop waits for its next item: its promise is still pending.', 'for await...of awaits the next iterator result: its promise is still pending.')
}

// A call pauses: its card leaves the stack and waits, and the code that woke it goes on.
export const readPause: Reader = (tools, moment) => {
    const { src, show, setSub } = tools
    const { reading, frames, frame, step, node, memory, value, valueText, note } = moment
    const change = step.memoryChange
    if (change.type !== 'pause_call') return
    if (change.kind === 'main') {
        // The main program waits at an await of its own. Its card stays where it is: what the
        // event loop runs meanwhile opens on top of it.
        frame.status = 'paused'
        frame.waitingAt = node.range
        frame.awaitsAt = node.range
        frame.awaitsLoop = isLoopWait(node)
        reading.asyncCalls.set(change.id, MAIN)
        // What the event loop does meanwhile is said the first time only: a phone shows two lines.
        const why = isLoopWait(node) ? whyLoopWaits(moment) : whyWait(moment, MAIN)
        const place = isLoopWait(node) ? 'for await' : 'await'
        const again = frame.hasLeft ? ' again' : ''
        note.sentence = say(
            `The main program pauses at this ${place}${again}. ${why}${frame.hasLeft ? '' : ' Meanwhile the event loop runs what waits.'}`,
            `The top-level code is suspended at this ${place}${again}. ${why}${frame.hasLeft ? '' : ' Meanwhile the event loop runs queued jobs.'}`,
        )
        frame.hasLeft = true
        return
    }
    const caller: FrameState | undefined = frames[frames.length - 2]
    const answersAt = caller?.waitingAt ?? null
    frames.pop()
    reading.paused.set(change.id, frame)
    frame.status = 'paused'
    frame.pauseId = change.id
    note.focusOverride = answersAt

    if (change.kind === 'async') {
        // An async function reached an await. The first time, the code that called it gets a
        // promise as the answer. Later the event loop woke it, and nobody waits for an answer.
        // An async generator gives a promise each time it is asked: the code that asked waits below it.
        const isFirst = frame.isAsyncGenerator ? Boolean(answersAt) : !frame.hasLeft
        const place = placeOf(node)
        const again = frame.hasLeft && place !== 'return' ? ' again' : ''
        const { title } = frame
        frame.hasLeft = true
        reading.asyncCalls.set(change.id, title)
        frame.waitingAt = node.range
        if (!isFirst) note.focusOverride = null
        if (isFirst && caller && answersAt && !frame.calledBy && !frame.isAsyncGenerator) setSub(caller, answersAt, show(value, memory))
        let why = whyWait(moment, title)
        if (place === 'for await') why = whyLoopWaits(moment)
        if (place === 'return') why = say('An async generator waits a turn for the value it returns.', 'An async generator awaits its return value before it completes.')
        if (place === 'yield*') {
            const source = nameCall((node as unknown as ESTree.YieldExpression).argument, src)
            why = source
                ? say(`It waits for the next item of ${source}.`, `It awaits the next iterator result of ${source}.`)
                : say('It waits for the next item of what the yield* goes through.', 'It awaits the next iterator result of the delegated iterable.')
        }
        const receiver = frame.calledBy ? capitalize(receiverOf(frame, caller)) : nameCaller(caller, true)
        const next = isFirst
            ? say(
                `${receiver} gets a promise for ${frame.isAsyncGenerator ? 'the next item' : 'its answer'} and goes on.`,
                `${receiver} receives a pending promise for ${frame.isAsyncGenerator ? 'the next iterator result' : 'its return value'} and continues.`,
            )
            : say('The event loop goes on with what waits next.', 'The event loop continues with the next job.')
        note.sentence = say(`${title} pauses at this ${place}${again}. ${why} ${next}`, `${title} is suspended at this ${place}${again}. ${why} ${next}`)
    } else if (change.at === 'start') {
        // A generator function was called: nothing of its code has run.
        frame.waitingAt = frame.headerRange
        if (caller && answersAt && !frame.calledBy) setSub(caller, answersAt, show(value, memory))
        if (frame.isAsyncGenerator) reading.asyncCalls.set(change.id, frame.title)
        note.sentence = say(
            `${frame.title} is ${frame.isAsyncGenerator ? 'an async generator' : 'a generator'} function: its code does not run yet. ${nameOf(caller, true)} gets a generator to wake it with.`,
            `Calling ${frame.isAsyncGenerator ? 'an async generator' : 'a generator'} function does not run its body: ${frame.title} returns a generator object, suspended at the start.`,
        )
    } else if (frame.isAsyncGenerator) {
        // An async generator waits for what it yields, as an await does: the item is handed
        // over one turn of the microtask queue later, through a promise.
        frame.waitingAt = node.range
        frame.hasLeft = true
        reading.asyncCalls.set(change.id, frame.title)
        const { title } = frame
        if (placeOf(node) === 'yield*') {
            note.sentence = say(`${title} pauses at this yield*: it hands the item ${valueText} on.`, `${title} is suspended at this yield* and passes the yielded value ${valueText} on.`)
        } else if (caller && answersAt) {
            note.sentence = say(
                `${title} pauses at this yield. Its item, ${valueText}, comes one turn later: ${receiverOf(frame, caller)} gets a promise for it.`,
                `${title} is suspended at this yield. Its value, ${valueText}, is delivered a microtask later: ${receiverOf(frame, caller)} receives a promise for the iterator result.`,
            )
        } else {
            note.sentence = say(`${title} pauses at this yield. Its item, ${valueText}, is handed over one turn later.`, `${title} is suspended at this yield. Its value, ${valueText}, is delivered a microtask later.`)
        }
    } else {
        const expression = node as unknown as ESTree.YieldExpression
        const handed = expression.type === 'YieldExpression' && expression.argument && !expression.delegate ? (expression.argument as RangedNode).range : node.range
        frame.waitingAt = node.range
        // The value goes from the yield to the code that asked for it.
        if (caller && answersAt) {
            note.flights.push({
                kind: 'answer',
                ...show(value, memory),
                from: { layerId: frame.id, place: 'code', range: handed },
                to: { layerId: caller.id, place: 'code', range: answersAt },
            })
        }
        const isDelegate = expression.type === 'YieldExpression' && expression.delegate
        note.sentence = say(
            `${frame.title} pauses at this yield and ${isDelegate ? 'hands the item' : 'hands'} ${valueText} to ${receiverOf(frame, caller)}. Its memory stays as it is.`,
            `${frame.title} is suspended at this yield and yields ${valueText} to ${receiverOf(frame, caller)}. Its execution context is kept for the next resume.`,
        )
    }
    if (caller) release(caller)
}

// A paused call is woken up: its card comes back on top of the stack, and the code that woke it waits.
export const readResume: Reader = (tools, moment) => {
    const { src } = tools
    const { reading, frames, frame, step, node, note } = moment
    const change = step.memoryChange
    if (change.type !== 'resume_call') return
    if (change.kind === 'main') {
        // The event loop took the rest of the main program from the microtask queue.
        const next = `${startTurn(moment)}${say('Next from the microtask queue: the rest of the main program.', 'The event loop dequeues a microtask: the continuation of the top-level code.')}`
        frame.status = 'running'
        note.focusOverride = frame.awaitsAt ?? null
        frame.waitingAt = null
        frame.awaitsAt = undefined
        const place = isLoopWait(node) ? 'for await' : 'await'
        if (change.how === 'throw') note.sentence = `${next} ${sayRejected(place)}`
        else note.sentence = isLoopWait(node) ? `${next} ${sayLoopGoesOn()}` : `${next} ${sayGoesOn(awaitsPromise(frame, node))}`
        return
    }
    const woken = reading.paused.get(change.id)
    if (!woken) return
    reading.paused.delete(change.id)
    const caller = frame
    caller.status = 'waiting'
    caller.waitingAt = node.range
    caller.waitingFor = woken.title
    woken.status = 'running'
    // It goes on from where it paused: that place stays marked for this step.
    note.focusOverride = woken.waitingAt
    woken.waitingAt = null
    if (change.kind !== 'async') woken.calledBy = step.calledBy
    frames.push(woken)

    const { title } = woken
    if (change.kind === 'async') {
        // The event loop took the rest of an async function from the microtask queue. No line
        // of the code below waits for it.
        caller.waitingAt = null
        const next = `${startTurn(moment)}${say(`Next from the microtask queue: the rest of ${title}.`, `The event loop dequeues a microtask: the continuation of ${title}.`)}`
        const place = placeOf(node)
        if (change.how === 'return' && (place === 'yield' || place === 'yield*')) {
            // An async generator that was told to stop waited a turn for the value to end with.
            note.sentence = say(
                `${next} It was told to stop: it comes back only to return from its ${place}.`,
                `${next} return() was called: it resumes only to complete at its ${place}.`,
            )
        } else if (place === 'yield') {
            // An async generator goes on from a yield without a new call: the job that handed
            // its item over wakes it.
            if (change.how === 'throw') note.sentence = say(`So ${title} comes back on the stack, and its yield throws the error.`, `So ${title} is pushed back onto the call stack, and its yield throws the exception.`)
            else note.sentence = say(`Another request waits already: ${title} comes back and goes on after its yield.`, `Another next() request is queued already: ${title} resumes after its yield.`)
        } else if (change.how === 'throw') {
            note.sentence = `${next} ${sayRejected(place)}`
        } else if (place === 'for await') {
            note.sentence = `${next} ${sayLoopGoesOn()}`
        } else if (place === 'return' || place === 'yield*') {
            note.sentence = say(`${next} It goes on with its ${place}.`, `${next} It resumes at its ${place}.`)
        } else {
            note.sentence = `${next} ${sayGoesOn(awaitsPromise(woken, node))}`
        }
        return
    }
    const again = change.isStart ? '' : ' again'
    const waits = say(`${nameOf(caller, true)} waits until it pauses${again} or ends.`, `${nameCaller(caller, true)} waits until it yields${again} or returns.`)
    const code = node as unknown as ESTree.Node
    // No code writes the call when a yield* passes an error or a stop on to its inner generator.
    const asker = step.calledBy ? nameAsker(step.calledBy, caller, true)
        : isGeneratorCall(code) ? nameCall(code, src, true) ?? 'The call' : `The yield* in ${nameCaller(caller)}`
    if (change.how === 'return') {
        note.sentence = step.calledBy
            ? say(`${asker} needs no more items, so it tells ${title} to stop: it wakes up only to return from where it paused.`, `${asker} is done iterating, so it closes ${title}: the generator resumes only to return from its paused yield.`)
            : say(`${asker} tells ${title} to stop: it wakes up only to return from where it paused.`, `${asker} closes ${title}: the generator resumes only to return from its paused yield.`)
    } else if (change.how === 'throw') {
        note.sentence = say(`${asker} wakes ${title} up with an error, thrown at the place where it paused.`, `${asker} resumes ${title} by throwing an exception at its paused yield.`)
    } else if (step.calledBy) {
        note.sentence = change.isStart
            ? say(`${asker} asks for the next item: ${title} starts running from its first line. ${waits}`, `${asker} calls next(): ${title} starts executing its body. ${waits}`)
            : say(`${asker} asks for the next item: ${title} wakes up and goes on right after its yield. ${waits}`, `${asker} calls next(): ${title} resumes after its yield. ${waits}`)
    } else {
        note.sentence = change.isStart
            ? say(`${asker} starts ${title}: its code runs from the first line. ${waits}`, `${asker} starts ${title}: the generator begins executing its body. ${waits}`)
            : say(`${asker} wakes ${title} up: it goes on right after its yield. ${waits}`, `${asker} resumes ${title} after its yield. ${waits}`)
    }
}

// The words of a call that goes on after an await, by level.
const sayGoesOn = (wasPromise: boolean) => wasPromise
    ? say('The promise it waited for is fulfilled: it goes on right after its await.', 'The awaited promise is fulfilled, so it resumes after its await.')
    : say('It goes on right after its await.', 'It resumes after its await.')

const sayRejected = (place: string) =>
    say(`The promise it waited for was rejected: its ${place} throws the error.`, `The awaited promise was rejected: the ${place} throws its reason.`)

const sayLoopGoesOn = () => say('It goes on with its for await loop.', 'It resumes its for await...of loop.')

// An await has its value, after the call was woken up again.
export const readAwaited: Reader = (tools, moment) => {
    const { show, setSub } = tools
    const { frame, node, memory, value, valueText, note } = moment
    const wasPromise = awaitsPromise(frame, node)
    setSub(frame, node.range, show(value, memory))
    note.sentence = wasPromise
        ? say(`The await becomes ${valueText}: the value the promise was fulfilled with.`, `The await expression evaluates to ${valueText}, the fulfillment value of the promise.`)
        : say(`The await becomes ${valueText}.`, `The await expression evaluates to ${valueText}.`)
}

// A yield has its value, after the call was woken up again. Says whether it was read: when not,
// the reader of any other value goes on.
export const readYielded: Reader = (tools, moment) => {
    const { src, show, setSub, noteType } = tools
    const { step, frame, node, memory, value, valueText, note } = moment
    const expression = node as unknown as ESTree.YieldExpression
    const isNothing = value?.type === 'primitive' && value.value === undefined
    if (step.bubbleUp === 'return') {
        // return() was called on the generator: it stops here as if a return was written.
        frame.status = 'returning'
        frame.result = valueText
        frame.resultShown = show(value, memory)
        noteType(frame.resultShown.type)
        frame.resultRange = undefined
        const ending = isNothing ? '' : ` with ${valueText}`
        note.sentence = say(`${frame.title} was told to stop, so it returns from this yield${ending}.`, `return() was called, so ${frame.title} completes at this yield${ending}.`)
        return
    }
    if (expression.delegate) {
        if (!isNothing) setSub(frame, node.range, show(value, memory))
        const inner = nameCall(expression.argument, src, true) ?? say('What the yield* goes through', 'The delegated iterable')
        note.sentence = isNothing
            ? say(`${inner} has no more items, so ${frame.title} goes on after the yield*.`, `${inner} is done, so ${frame.title} continues after the yield*.`)
            : say(`${inner} has no more items. What it returned, ${valueText}, becomes the value of the yield*.`, `${inner} is done. Its return value, ${valueText}, is the value of the yield* expression.`)
        return
    }
    if (isNothing) {
        note.sentence = say(`${frame.title} goes on after the yield.`, `${frame.title} resumes after the yield.`)
        return
    }
    setSub(frame, node.range, show(value, memory))
    note.sentence = say(`The yield becomes ${valueText}: the value that next() sent in.`, `The yield expression evaluates to ${valueText}, the argument passed to next().`)
}
