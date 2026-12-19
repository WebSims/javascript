import vm from 'node:vm'
import { expect } from 'vitest'
import { parseCode } from '@/core'
import Simulator, { Limits } from '@/core/simulator'
import { ExecStep, Heap, HeapObject, JSValue, Scope } from '@/core/types'
import { isSymbolKey } from '@/core/keys'

type Memory = ExecStep['memorySnapshot']

const fail = (what: string): never => {
    throw new Error(`A memory snapshot is wrong: ${what}. Does the engine say so when it changes this (touchScope, touchObject)?`)
}

// Whether two lists or records hold the very same values under the same keys. The keys in
// `except` are left out: they hold a list or record of their own, compared apart.
// It runs for every object at every step, so it makes no copies.
const holdsSame = (a: object, b: object, except: readonly string[] = []) => {
    const keys = Object.keys(a)
    if (keys.length !== Object.keys(b).length) return false
    for (const key of keys) {
        if (except.includes(key)) continue
        // Object.is: a date that is not valid holds NaN, which is the same value in both.
        if (!Object.is((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])) return false
    }
    return true
}

const SCOPE_PARTS = ['variables']
const OBJECT_PARTS = ['properties', 'elements']

const isSameScope = (copy: Scope, scope: Scope) =>
    holdsSame(copy, scope, SCOPE_PARTS) && holdsSame(copy.variables, scope.variables)

const isSameObject = (copy: HeapObject, object: HeapObject) =>
    holdsSame(copy, object, OBJECT_PARTS)
    && holdsSame(copy.properties, object.properties)
    && (copy.type !== 'array' || object.type !== 'array' || holdsSame(copy.elements, object.elements))

// How many objects a heap holds, the built-ins behind a snapshot's heap included.
const countRefs = (heap: Heap) => {
    let count = 0
    for (const ref in heap) if (heap[ref]) count++
    return count
}

// A snapshot has to say what memory holds right now, in copies of its own.
const checkSnapshot = (snapshot: Memory, memory: Memory) => {
    if (snapshot.scopes.length !== memory.scopes.length) fail('the number of scopes')
    memory.scopes.forEach((scope, index) => {
        const copy = snapshot.scopes[index]
        if (copy === scope || copy.variables === scope.variables) fail(`scope ${index} is the engine's own, not a copy`)
        if (!isSameScope(copy, scope)) fail(`scope ${index}`)
    })
    const endedIds = Object.keys(memory.ended)
    if (Object.keys(snapshot.ended).length !== endedIds.length) fail('the number of ended scopes')
    for (const id of endedIds) {
        const scope = memory.ended[Number(id)]
        const copy = snapshot.ended[Number(id)]
        if (!copy) fail(`ended scope ${id} is missing`)
        if (copy === scope || copy.variables === scope.variables) fail(`ended scope ${id} is the engine's own, not a copy`)
        if (!isSameScope(copy, scope)) fail(`ended scope ${id}`)
    }
    const pausedIds = Object.keys(memory.paused)
    if (Object.keys(snapshot.paused).length !== pausedIds.length) fail('the number of paused calls')
    for (const id of pausedIds) {
        const call = memory.paused[Number(id)]
        const copy = snapshot.paused[Number(id)]
        if (!copy) fail(`paused call ${id} is missing`)
        if (copy === call || copy.scopes === call.scopes || copy.memval === call.memval) fail(`paused call ${id} is the engine's own, not a copy`)
        if (copy.kind !== call.kind || copy.scopes.length !== call.scopes.length || !holdsSame(copy.memval, call.memval)) fail(`paused call ${id}`)
        call.scopes.forEach((scope, index) => {
            if (copy.scopes[index] === scope || copy.scopes[index].variables === scope.variables) fail(`scope ${index} of paused call ${id} is the engine's own, not a copy`)
            if (!isSameScope(copy.scopes[index], scope)) fail(`scope ${index} of paused call ${id}`)
        })
    }
    if (snapshot.memval === memory.memval) fail('memval is the engine\'s own, not a copy')
    if (!holdsSame(snapshot.memval, memory.memval)) fail('memval')
    for (const ref in memory.heap) {
        const object = memory.heap[ref]
        const copy = snapshot.heap[ref]
        if (!copy) fail(`object ${ref} is missing`)
        if (copy === object || copy.properties === object.properties) fail(`object ${ref} is the engine's own, not a copy`)
        if (copy.type === 'array' && object.type === 'array' && copy.elements === object.elements) fail(`the items of object ${ref} are the engine's own, not a copy`)
        if (!isSameObject(copy, object)) fail(`object ${ref}${object.builtin ? ` (${object.builtin})` : ''}`)
    }
    if (countRefs(snapshot.heap) !== countRefs(memory.heap)) fail('the number of objects')
}

// Makes a snapshot read-only, down to its values: a later write to any part of it fails right
// where it happens. Parts shared with an earlier snapshot are frozen already.
const freezeSnapshot = (snapshot: Memory) => {
    if (Object.isFrozen(snapshot)) return
    const freezeValues = (values: object) => {
        if (Object.isFrozen(values)) return
        Object.values(Object.freeze(values)).forEach(value => Object.freeze(value))
    }
    Object.freeze(snapshot)
    if (!Object.isFrozen(snapshot.scopes)) {
        for (const scope of Object.freeze(snapshot.scopes)) {
            if (Object.isFrozen(scope)) continue
            Object.freeze(scope)
            freezeValues(scope.variables)
            Object.values(scope.variables).forEach(variable => Object.freeze(variable.value))
        }
    }
    if (!Object.isFrozen(snapshot.ended)) {
        for (const scope of Object.values(Object.freeze(snapshot.ended))) {
            if (Object.isFrozen(scope)) continue
            Object.freeze(scope)
            freezeValues(scope.variables)
            Object.values(scope.variables).forEach(variable => Object.freeze(variable.value))
        }
    }
    if (!Object.isFrozen(snapshot.paused)) {
        for (const call of Object.values(Object.freeze(snapshot.paused))) {
            Object.freeze(call)
            freezeValues(call.memval)
            for (const scope of Object.freeze(call.scopes)) {
                if (Object.isFrozen(scope)) continue
                Object.freeze(scope)
                freezeValues(scope.variables)
                Object.values(scope.variables).forEach(variable => Object.freeze(variable.value))
            }
        }
    }
    freezeValues(snapshot.memval)
    if (!Object.isFrozen(snapshot.heap)) {
        Object.freeze(snapshot.heap)
        for (const ref in snapshot.heap) {
            const object = snapshot.heap[ref]
            if (Object.isFrozen(object)) continue
            Object.freeze(object)
            freezeValues(object.properties)
            if (object.type === 'array') freezeValues(object.elements)
        }
    }
}

// The engine, checking its memory snapshots as it goes. A snapshot shares what did not change
// with the snapshot before it, which can go wrong in two ways: a change the engine did not
// report leaves a snapshot stale, and a part still shared with the engine changes afterwards.
// So every snapshot is compared with memory itself and then made read-only. Every program the
// tests run goes through here.
//
// It also checks that every part of the code it was asked to run did run. Code runs in generators
// (see Run in core/types.ts), and `this.traverseExec(node, options)` without `yield*` before it
// makes a run that never starts: the part is skipped without a word.
class CheckedSimulator extends Simulator {
    private made = 0
    private started = 0

    traverseExec(...args: Parameters<Simulator['traverseExec']>) {
        const run = super.traverseExec(...args)
        const count = () => { this.started++ }
        this.made++
        return (function* () {
            count()
            return yield* run
        })()
    }

    run() {
        const steps = super.run()
        if (this.made !== this.started) {
            throw new Error(`${this.made - this.started} part(s) of the code never ran. Is there a traverseExec(…) without yield* before it?`)
        }
        return steps
    }

    createMemorySnapshot() {
        const snapshot = super.createMemorySnapshot()
        checkSnapshot(snapshot, { scopes: this.scopes, ended: this.ended, paused: this.paused, heap: this.heap, memval: this.memval, queues: snapshot.queues })
        freezeSnapshot(snapshot)
        return snapshot
    }
}

export const runEngine = (code: string, limits?: Partial<Limits>): ExecStep[] => {
    const ast = parseCode(code)
    return new CheckedSimulator(ast, limits).run()
}

// A value as plain data, so the engine's values and real JavaScript values can be compared:
// arrays and objects are copied, functions become '[Function]', a loop back becomes '[Circular]'.
type Plain = unknown

const engineToPlain = (value: JSValue, heap: Heap, seen: number[] = []): Plain => {
    if (value.type === 'primitive') return value.value
    if (seen.includes(value.ref)) return '[Circular]'
    const object = heap[value.ref]
    if (object.type === 'function') return '[Function]'
    if (object.regex) return { regex: `/${object.regex.source}/${object.regex.flags}`, lastIndex: object.regex.lastIndex }
    if (object.date !== undefined) return { date: object.date }
    const inner = [...seen, value.ref]
    if (object.type === 'array') return object.elements.map(element => engineToPlain(element, heap, inner))
    // A method under a symbol, like [Symbol.iterator], is not one of the keys Node lists.
    return Object.fromEntries(Object.entries(object.properties).filter(([key]) => !isSymbolKey(key)).map(([key, item]) => [key, engineToPlain(item, heap, inner)]))
}

const nodeToPlain = (value: unknown, seen: unknown[] = []): Plain => {
    if (typeof value === 'function') return '[Function]'
    if (typeof value !== 'object' || value === null) return value
    if (seen.includes(value)) return '[Circular]'
    // A regular expression and a date are compared by what they hold, not by their properties.
    const kind = Object.prototype.toString.call(value)
    if (kind === '[object RegExp]') return { regex: String(value), lastIndex: (value as RegExp).lastIndex }
    if (kind === '[object Date]') return { date: (value as Date).getTime() }
    // The engine keeps an error's name and message on the error itself, where beginners can see them.
    if (kind === '[object Error]') {
        const error = value as Error
        return { name: error.name, message: error.message, ...nodeToPlain({ ...error }, seen) as object }
    }
    const inner = [...seen, value]
    if (Array.isArray(value)) return [...value].map(item => nodeToPlain(item, inner))
    return Object.fromEntries(Object.keys(value).map(key => [key, nodeToPlain((value as Record<string, unknown>)[key], inner)]))
}

// How an error that nobody caught is reported: `TypeError: x is not a function`, or the thrown value.
const describeNodeError = (error: unknown) => {
    if (typeof error === 'object' && error !== null && 'name' in error && 'message' in error) {
        return `${(error as Error).name}: ${(error as Error).message}`
    }
    return String(error)
}

export type Outcome = {
    // the final values of the asked top-level variables, when the program ran to its end
    values?: Plain[]
    // the error that stopped the program
    error?: string
    // what console.log and the others printed: the kind of print, then each value as it was then
    logs: Plain[][]
}

const PRINTS = ['log', 'info', 'warn', 'error', 'debug'] as const

// What the engine printed, each value read at the step it was printed.
const engineLogs = (steps: ExecStep[], failed: boolean): Plain[][] => {
    const logs: Plain[][] = []
    for (const step of steps) {
        const { heap } = step.memorySnapshot
        for (const entry of step.consoleAdded ?? []) {
            logs.push([entry.type, ...entry.values.map(value => engineToPlain(value, heap))])
        }
    }
    // The last line of a failed run is the engine's own "Uncaught …" report.
    return failed ? logs.slice(0, -1) : logs
}

// What the engine ends with.
const engineOutcome = (code: string, names: string[] = []): Outcome => {
    const steps = runEngine(code)
    const last = steps[steps.length - 1]
    const failed = last.bubbleUp === 'throw'
    const logs = engineLogs(steps, failed)
    if (failed) {
        const entry = last.consoleAdded?.[last.consoleAdded.length - 1]
        const text = entry?.values[0]?.type === 'primitive' ? String(entry.values[0].value) : ''
        return { error: text.replace(/^Uncaught /, ''), logs }
    }
    const { scopes, heap } = last.memorySnapshot
    return {
        logs,
        values: names.map(name => {
            const variable = scopes[0].variables[name]
            return variable ? engineToPlain(variable.value, heap) : 'missing'
        }),
    }
}

// A timer that waits on the clock of nodeOutcome.
type NodeTimer = {
    id: number
    fn: (...args: unknown[]) => void
    args: unknown[]
    delay: number
    time: number
    repeats: boolean
    cleared: boolean
}

// What real JavaScript (Node) ends with.
// The code runs in a context of its own, with its own microtask queue: Node empties that queue
// each time code in the context is over, so promise jobs run in Node's own order. Timers wait on
// a clock that jumps, like the engine's: the next one runs when nothing else is left, and two
// with the same time run in the order they were set. A wait under 1 ms counts as 1 ms, as in Node.
const nodeOutcome = (code: string, names: string[] = []): Outcome => {
    const logs: Plain[][] = []
    const console = Object.fromEntries(PRINTS.map(type => [type, (...values: unknown[]) => {
        logs.push([type, ...values.map(value => nodeToPlain(value))])
    }]))
    const timers: NodeTimer[] = []
    let clock = 0
    let lastId = 0
    let running: NodeTimer | null = null
    const insert = (timer: NodeTimer) => {
        let position = timers.length
        while (position > 0 && timers[position - 1].time > timer.time) position--
        timers.splice(position, 0, timer)
    }
    const set = (repeats: boolean) => (fn: NodeTimer['fn'], wait?: unknown, ...args: unknown[]) => {
        const delay = Math.max(1, Number(wait) > 0 ? Number(wait) : 0)
        insert({ id: ++lastId, fn, args, delay, time: clock + delay, repeats, cleared: false })
        return lastId
    }
    const clear = (id: unknown) => {
        const position = timers.findIndex(timer => timer.id === id)
        if (position >= 0) timers.splice(position, 1)
        if (running && running.id === id) running.cleared = true
    }
    // structuredClone comes from the browser or Node, not from JavaScript itself: a new context lacks it.
    const sandbox: Record<string, unknown> = { console, structuredClone, setTimeout: set(false), setInterval: set(true), clearTimeout: clear, clearInterval: clear }
    const context = vm.createContext(sandbox, { microtaskMode: 'afterEvaluate' })
    // queueMicrotask is Node's own, not the language's: a new context has none.
    vm.runInContext('globalThis.queueMicrotask = fn => { Promise.resolve().then(fn) }', context)
    try {
        vm.runInContext(code, context, { timeout: 2000 })
        while (timers.length > 0) {
            const timer = timers.shift() as NodeTimer
            clock = Math.max(clock, timer.time)
            running = timer
            sandbox.fireTimer = () => timer.fn(...timer.args)
            vm.runInContext('fireTimer()', context, { timeout: 2000 })
            running = null
            if (timer.repeats && !timer.cleared) insert({ ...timer, time: clock + timer.delay })
        }
        const values = vm.runInContext(`[${names.join(', ')}]`, context) as unknown[]
        return { logs, values: [...values].map(value => nodeToPlain(value)) }
    } catch (error) {
        return { error: describeNodeError(error), logs }
    }
}

// Runs the code in the engine and in Node, and expects the same variables, or the same error,
// and the same printed lines.
export const expectSameAsNode = (code: string, names: string[] = []) => {
    expect(engineOutcome(code, names)).toEqual(nodeOutcome(code, names))
}
