import * as ESTree from 'estree'
import { RangedNode, rangeKey } from '@/core/stepViews/code'
import { FrameState, Moment, Reader, nameOf, release } from '@/core/stepViews/reading'
import { startTurn } from '@/core/stepViews/readQueues'

// The steps of a call that pauses in the middle and goes on later: a generator between two
// next() calls, or an async function at an await. Its card leaves the stack when it pauses and
// comes back when it is woken up. It stays one card all along, with its code and its memory
// as they were.

const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1)

// Who gets what a paused call hands over: the code that woke it, by name.
const receiverOf = (paused: FrameState, caller: FrameState | undefined) =>
    paused.calledBy === 'yield*' && caller ? `the yield* in ${nameOf(caller)}` : paused.calledBy ?? nameOf(caller)

// Whether an await waits for a promise: what stands in the place of the code after `await`.
const awaitsPromise = (frame: FrameState, node: RangedNode) => {
    const awaited = (node as unknown as ESTree.AwaitExpression).argument as RangedNode | undefined
    return awaited !== undefined && frame.subs.get(rangeKey(awaited.range))?.type === 'promise'
}

// The main program, as the sentences name it when it waits at an await of its own.
const MAIN = 'the main program'

// Why a call has to wait at its await, also when the value is there already.
const whyWait = ({ before, frame, node, memory }: Moment, title: string) => {
    const known = new Set(before?.memorySnapshot.queues.jobs.map(job => job.id))
    const isQueued = memory.queues.jobs.some(job => job.kind === 'await' && !known.has(job.id))
    if (!awaitsPromise(frame, node)) return `An await always waits a turn, even for a ready value: the rest of ${title} goes to the microtask queue.`
    if (isQueued) return 'The promise is done already, but an await always waits a turn in the microtask queue.'
    return 'The promise it waits for is still pending.'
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
    if (waits === 'leave') return 'The loop was left early: a for await loop then waits one more turn.'
    if (waits === 'none') return 'The list has no more items. The loop learns that one turn later.'
    return queued.length > 0
        ? 'The loop waits a turn for each item, even a ready one, in the microtask queue.'
        : 'The loop waits for its next item: its promise is still pending.'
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
        note.sentence = `The main program pauses at this ${isLoopWait(node) ? 'for await' : 'await'}${frame.hasLeft ? ' again' : ''}. ${why}${frame.hasLeft ? '' : ' Meanwhile the event loop runs what waits.'}`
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
        if (place === 'return') why = 'An async generator waits a turn for the value it returns.'
        if (place === 'yield*') why = `It waits for the next item of ${src((node as unknown as ESTree.YieldExpression).argument ?? node)}.`
        const next = isFirst
            ? `${frame.calledBy ? capitalize(receiverOf(frame, caller)) : nameOf(caller, true)} gets a promise for ${frame.isAsyncGenerator ? 'the next item' : 'its answer'} and goes on.`
            : 'The event loop goes on with what waits next.'
        note.sentence = `${title} pauses at this ${place}${again}. ${why} ${next}`
    } else if (change.at === 'start') {
        // A generator function was called: nothing of its code has run.
        frame.waitingAt = frame.headerRange
        if (caller && answersAt && !frame.calledBy) setSub(caller, answersAt, show(value, memory))
        if (frame.isAsyncGenerator) reading.asyncCalls.set(change.id, frame.title)
        note.sentence = `${frame.title} is ${frame.isAsyncGenerator ? 'an async generator' : 'a generator'} function: its code does not run yet. ${nameOf(caller, true)} gets a generator to wake it with.`
    } else if (frame.isAsyncGenerator) {
        // An async generator waits for what it yields, as an await does: the item is handed
        // over one turn of the microtask queue later, through a promise.
        frame.waitingAt = node.range
        frame.hasLeft = true
        reading.asyncCalls.set(change.id, frame.title)
        if (placeOf(node) === 'yield*') note.sentence = `${frame.title} pauses at this yield*: it hands the item ${valueText} on.`
        else if (caller && answersAt) note.sentence = `${frame.title} pauses at this yield. Its item, ${valueText}, comes one turn later: ${receiverOf(frame, caller)} gets a promise for it.`
        else note.sentence = `${frame.title} pauses at this yield. Its item, ${valueText}, is handed over one turn later.`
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
        const what = expression.type === 'YieldExpression' && expression.delegate ? 'hands the item' : 'hands'
        note.sentence = `${frame.title} pauses at this yield and ${what} ${valueText} to ${receiverOf(frame, caller)}. Its memory stays as it is.`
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
        const next = `${startTurn(moment)}Next from the microtask queue: the rest of the main program.`
        frame.status = 'running'
        note.focusOverride = frame.awaitsAt ?? null
        frame.waitingAt = null
        frame.awaitsAt = undefined
        const why = awaitsPromise(frame, node) ? 'The promise it waited for is fulfilled: it' : 'It'
        const place = isLoopWait(node) ? 'for await' : 'await'
        if (change.how === 'throw') note.sentence = `${next} The promise it waited for was rejected: its ${place} throws the error.`
        else note.sentence = isLoopWait(node) ? `${next} It goes on with its for await loop.` : `${next} ${why} goes on right after its await.`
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
        const next = `${startTurn(moment)}Next from the microtask queue: the rest of ${title}.`
        const place = placeOf(node)
        if (change.how === 'return' && (place === 'yield' || place === 'yield*')) {
            // An async generator that was told to stop waited a turn for the value to end with.
            note.sentence = `${next} It was told to stop: it comes back only to return from its ${place}.`
        } else if (place === 'yield') {
            // An async generator goes on from a yield without a new call: the job that handed
            // its item over wakes it.
            if (change.how === 'throw') note.sentence = `So ${title} comes back on the stack, and its yield throws the error.`
            else note.sentence = `Another request waits already: ${title} comes back and goes on after its yield.`
        } else if (change.how === 'throw') {
            note.sentence = `${next} The promise it waited for was rejected: its ${place} throws the error.`
        } else if (place === 'for await') {
            note.sentence = `${next} It goes on with its for await loop.`
        } else if (place === 'return' || place === 'yield*') {
            note.sentence = `${next} It goes on with its ${place}.`
        } else {
            const why = awaitsPromise(woken, node) ? 'The promise it waited for is fulfilled: it' : 'It'
            note.sentence = `${next} ${why} goes on right after its await.`
        }
        return
    }
    const waits = `${nameOf(caller, true)} waits until it pauses${change.isStart ? '' : ' again'} or ends.`
    if (change.how === 'return') {
        const who = step.calledBy ? `${capitalize(step.calledBy)} needs no more items, so it` : src(node)
        note.sentence = `${who} tells ${title} to stop: it wakes up only to return from where it paused.`
    } else if (change.how === 'throw') {
        note.sentence = `${src(node)} wakes ${title} up with an error, thrown at the place where it paused.`
    } else if (step.calledBy) {
        const asker = step.calledBy === 'yield*' ? `The yield* in ${nameOf(caller)}` : capitalize(step.calledBy)
        note.sentence = change.isStart
            ? `${asker} asks for the next item: ${title} starts running from its first line. ${waits}`
            : `${asker} asks for the next item: ${title} wakes up and goes on right after its yield. ${waits}`
    } else {
        note.sentence = change.isStart
            ? `${src(node)} starts ${title}: its code runs from the first line. ${waits}`
            : `${src(node)} wakes ${title} up: it goes on right after its yield. ${waits}`
    }
}

// An await has its value, after the call was woken up again.
export const readAwaited: Reader = (tools, moment) => {
    const { show, setSub } = tools
    const { frame, node, memory, value, valueText, note } = moment
    const wasPromise = awaitsPromise(frame, node)
    setSub(frame, node.range, show(value, memory))
    note.sentence = wasPromise
        ? `The await becomes ${valueText}: the value the promise was fulfilled with.`
        : `The await becomes ${valueText}.`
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
        note.sentence = `${frame.title} was told to stop, so it returns from this yield${isNothing ? '' : ` with ${valueText}`}.`
        return
    }
    if (expression.delegate) {
        if (!isNothing) setSub(frame, node.range, show(value, memory))
        const inner = expression.argument ? src(expression.argument) : 'It'
        note.sentence = isNothing
            ? `${inner} has no more items, so ${frame.title} goes on after the yield*.`
            : `${inner} has no more items. What it returned, ${valueText}, becomes the value of the yield*.`
        return
    }
    if (isNothing) {
        note.sentence = `${frame.title} goes on after the yield.`
        return
    }
    setSub(frame, node.range, show(value, memory))
    note.sentence = `The yield becomes ${valueText}: the value that next() sent in.`
}
