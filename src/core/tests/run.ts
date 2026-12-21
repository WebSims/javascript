import vm from 'node:vm'
import { expect } from 'vitest'
import { parseCode } from '@/core'
import Simulator, { Host, Limits } from '@/core/simulator'
import { ExecStep, Heap, HeapObject, JSValue, Scope, isHole } from '@/core/types'
import { ENTRY_KEY, ENTRY_VALUE, isEntryKey, isSpecialKey } from '@/core/keys'

type Memory = ExecStep['memorySnapshot']

const fail = (what: string): never => {
    throw new Error(`A memory snapshot is wrong: ${what}. Does the engine say so when it changes this (touchScope, touchObject)?`)
}

// Whether two lists or records hold the very same values under the same keys. `skip` names keys
// that are compared apart. Written as plain loops: this runs for every object at every step.
const holdsSame = (a: object, b: object, skip?: string[]) => {
    const one = a as Record<string, unknown>
    const other = b as Record<string, unknown>
    let count = 0
    for (const key in one) {
        if (!Object.prototype.hasOwnProperty.call(one, key)) continue
        count++
        if (skip?.includes(key)) continue
        // Object.is: a date that is not valid holds NaN, which is the same value in both.
        if (!Object.is(one[key], other[key]) || !Object.prototype.hasOwnProperty.call(other, key)) return false
    }
    for (const key in other) if (Object.prototype.hasOwnProperty.call(other, key)) count--
    return count === 0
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
// `withBuiltins`: also compare what JavaScript itself provides (console, Math, the prototypes).
// There are a few hundred of those and programs seldom change them, so they are compared when
// the snapshot got a new heap, every so many steps, and at the end of the run: not at every step.
const checkSnapshot = (snapshot: Memory, memory: Memory, withBuiltins: boolean) => {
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
        if (object.builtin && !withBuiltins) continue
        const copy = snapshot.heap[ref]
        if (!copy) fail(`object ${ref} is missing`)
        if (copy === object || copy.properties === object.properties) fail(`object ${ref} is the engine's own, not a copy`)
        if (copy.type === 'array' && object.type === 'array' && copy.elements === object.elements) fail(`the items of object ${ref} are the engine's own, not a copy`)
        if (!isSameObject(copy, object)) fail(`object ${ref}${object.builtin ? ` (${object.builtin})` : ''}`)
    }
    if (withBuiltins && countRefs(snapshot.heap) !== countRefs(memory.heap)) fail('the number of objects')
}

// How many steps go by, at most, between two looks at the built-ins.
const BUILTIN_CHECK_GAP = 64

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
    private checkedHeap: Heap | null = null
    private sinceBuiltins = 0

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
        this.checkedHeap = null
        this.createMemorySnapshot()
        if (this.made !== this.started) {
            throw new Error(`${this.made - this.started} part(s) of the code never ran. Is there a traverseExec(…) without yield* before it?`)
        }
        return steps
    }

    createMemorySnapshot() {
        const snapshot = super.createMemorySnapshot()
        const withBuiltins = snapshot.heap !== this.checkedHeap || ++this.sinceBuiltins >= BUILTIN_CHECK_GAP
        if (withBuiltins) this.sinceBuiltins = 0
        this.checkedHeap = snapshot.heap
        checkSnapshot(snapshot, { scopes: this.scopes, ended: this.ended, paused: this.paused, heap: this.heap, memval: this.memval, queues: snapshot.queues }, withBuiltins)
        freezeSnapshot(snapshot)
        return snapshot
    }
}

export const runEngine = (code: string, limits?: Partial<Limits>, host?: Host): ExecStep[] => {
    const ast = parseCode(code)
    return new CheckedSimulator(ast, limits, host).run()
}

// A value as plain data, so the engine's values and real JavaScript values can be compared:
// arrays and objects are copied, functions become '[Function]', a loop back becomes '[Circular]'.
type Plain = unknown

// A getter or setter is written as Node's console writes it. A property that for...in skips,
// one named by a symbol and a #private one are left out. A Map or Set is written as its entries.
const accessorText = (hasGetter: boolean, hasSetter: boolean) => hasGetter && hasSetter ? '[Getter/Setter]' : hasGetter ? '[Getter]' : '[Setter]'

// A place of an array that holds nothing at all: `[1, , 3]` has one.
const EMPTY_PLACE = '[empty]'

const engineToPlain = (value: JSValue, heap: Heap, seen: number[] = []): Plain => {
    if (value.type === 'primitive') return typeof value.value === 'symbol' ? value.value.toString() : value.value
    if (seen.includes(value.ref)) return '[Circular]'
    const object = heap[value.ref]
    if (object.type === 'function') return '[Function]'
    if (object.regex) return { regex: `/${object.regex.source}/${object.regex.flags}`, lastIndex: object.regex.lastIndex }
    if (object.date !== undefined) return { date: object.date }
    if (object.wraps !== undefined) return { wraps: typeof object.wraps === 'symbol' || typeof object.wraps === 'bigint' ? object.wraps.toString() : object.wraps, ...plainProperties(object, heap, seen) }
    const inner = [...seen, value.ref]
    if (object.type === 'array') return object.elements.map(element => isHole(element) ? EMPTY_PLACE : engineToPlain(element, heap, inner))
    if (object.kind) {
        const entries = Object.keys(object.properties).filter(isEntryKey).map(key => {
            const item = engineToPlain(object.properties[key], heap, inner)
            const paired = object.properties[ENTRY_VALUE + key.slice(ENTRY_KEY.length)]
            return paired ? [item, engineToPlain(paired, heap, inner)] : item
        })
        return { [`[${object.kind}]`]: entries }
    }
    return plainProperties(object, heap, seen.concat(value.ref))
}

// The properties of an object that a loop would list, each as plain data.
function plainProperties(object: HeapObject, heap: Heap, inner: number[]): Record<string, Plain> {
    return Object.fromEntries(Object.entries(object.properties)
        .filter(([key]) => !isSpecialKey(key) && !object.flags?.[key]?.hidden)
        .map(([key, item]) => {
            const flags = object.flags?.[key]
            return [key, flags?.accessor ? accessorText(flags.get !== undefined, flags.set !== undefined) : engineToPlain(item, heap, inner)]
        }))
}

const WRAPPER_KINDS = ['[object Number]', '[object String]', '[object Boolean]', '[object Symbol]', '[object BigInt]']

const nodeToPlain = (value: unknown, seen: unknown[] = []): Plain => {
    if (typeof value === 'function') return '[Function]'
    if (typeof value === 'symbol') return value.toString()
    if (typeof value !== 'object' || value === null) return value
    if (seen.includes(value)) return '[Circular]'
    // A regular expression and a date are compared by what they hold, not by their properties.
    const kind = Object.prototype.toString.call(value)
    if (kind === '[object RegExp]') return { regex: String(value), lastIndex: (value as RegExp).lastIndex }
    if (kind === '[object Date]') return { date: (value as Date).getTime() }
    // new Number(5), Object("a"): the plain value inside, and what the program added to the object.
    if (WRAPPER_KINDS.includes(kind)) {
        const wraps = (value as { valueOf: () => unknown }).valueOf()
        const added = Object.keys(value).filter(key => !/^\d+$/.test(key)).map(key => [key, nodeToPlain((value as Record<string, unknown>)[key], [...seen, value])])
        return { wraps: typeof wraps === 'symbol' || typeof wraps === 'bigint' ? wraps.toString() : wraps, ...Object.fromEntries(added) }
    }
    // The engine keeps an error's name and message on the error itself, where beginners can see them.
    if (kind === '[object Error]') {
        const error = value as Error
        return { name: error.name, message: error.message, ...nodeToPlain({ ...error }, seen) as object }
    }
    const inner = [...seen, value]
    if (Array.isArray(value)) return Array.from(value, (item, index) => index in value ? nodeToPlain(item, inner) : EMPTY_PLACE)
    if (kind === '[object Map]') return { '[map]': [...value as Map<unknown, unknown>].map(([key, item]) => [nodeToPlain(key, inner), nodeToPlain(item, inner)]) }
    if (kind === '[object Set]') return { '[set]': [...value as Set<unknown>].map(item => nodeToPlain(item, inner)) }
    // What a WeakMap or WeakSet holds cannot be listed.
    if (kind === '[object WeakMap]') return { '[weakmap]': [] }
    if (kind === '[object WeakSet]') return { '[weakset]': [] }
    return Object.fromEntries(Object.keys(value).map(key => {
        const description = Object.getOwnPropertyDescriptor(value, key)
        if (description && !('value' in description)) return [key, accessorText(Boolean(description.get), Boolean(description.set))]
        return [key, nodeToPlain((value as Record<string, unknown>)[key], inner)]
    }))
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
            logs.push([entry.indent ? `${entry.type} in ${entry.indent}` : entry.type, ...entry.values.map(value => engineToPlain(value, heap))])
        }
    }
    // The last line of a failed run is the engine's own "Uncaught …" report.
    return failed ? logs.slice(0, -1) : logs
}

// What the engine ends with.
export const engineOutcome = (code: string, names: string[] = [], limits?: Partial<Limits>): Outcome => {
    const steps = runEngine(code, limits)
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
// `asModule`: the code has an await at its top level. A script in Node cannot have one, so the
// code runs inside an async function there. Its variables are then not global: compare prints.
export const nodeOutcome = (code: string, names: string[] = [], asModule = false): Outcome => {
    const logs: Plain[][] = []
    // `groups`: how many console.group are open around the line.
    const print = (type: string, values: unknown[], groups = 0) => {
        logs.push([groups ? `${type} in ${groups}` : type, ...[...values].map(value => nodeToPlain(value))])
    }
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
    const sandbox: Record<string, unknown> = { print, readClock: () => clock, structuredClone, setTimeout: set(false), setInterval: set(true), clearTimeout: clear, clearInterval: clear }
    const context = vm.createContext(sandbox, { microtaskMode: 'afterEvaluate' })
    // queueMicrotask is Node's own, not the language's: a new context has none.
    vm.runInContext('globalThis.queueMicrotask = fn => { Promise.resolve().then(fn) }', context)
    // The console's functions are made inside the context too. A promise job runs in the queue of
    // the place its function was made in: `.then(console.log)` with a function from outside the
    // context would print after everything else, or never.
    // table, group, count, assert and time are written out here as Node's console does them: what
    // is compared is the kind of each print, its values and how far a group moves it in. The
    // stopwatch reads the same jumping clock as the timers.
    vm.runInContext(`{
        const print = globalThis.print
        const readClock = globalThis.readClock
        delete globalThis.print
        delete globalThis.readClock
        let groups = 0
        const counts = new Map()
        const watches = new Map()
        const labelOf = value => value === undefined ? 'default' : String(value)
        const out = (type, values) => { print(type, values, groups) }
        const openGroup = (...values) => { if (values.length > 0) out('log', values); groups++ }
        const readWatch = stops => (label, ...values) => {
            const key = labelOf(label)
            if (!watches.has(key)) return
            const text = key + ': ' + (readClock() - watches.get(key)) + 'ms'
            if (stops) watches.delete(key)
            out('log', stops ? [text] : [text, ...values])
        }
        globalThis.console = {
            ...Object.fromEntries(${JSON.stringify(PRINTS)}.map(type => [type, (...values) => { out(type, values) }])),
            dir: (...values) => { out('log', values.slice(0, 1)) },
            table: (...values) => {
                const isData = typeof values[0] === 'object' && values[0] !== null
                out(isData ? 'table' : 'log', isData ? values.slice(0, 2) : values)
            },
            group: openGroup,
            groupCollapsed: openGroup,
            groupEnd: () => { groups = Math.max(0, groups - 1) },
            count: label => {
                const key = labelOf(label)
                counts.set(key, (counts.get(key) ?? 0) + 1)
                out('log', [key + ': ' + counts.get(key)])
            },
            countReset: label => { counts.delete(labelOf(label)) },
            assert: (check, ...values) => {
                if (check) return
                if (typeof values[0] === 'string') values[0] = 'Assertion failed: ' + values[0]
                else values.unshift('Assertion failed')
                out('warn', values)
            },
            time: label => { if (!watches.has(labelOf(label))) watches.set(labelOf(label), readClock()) },
            timeEnd: readWatch(true),
            timeLog: readWatch(false),
            clear: () => {},
        }
        // The boxes of a browser, closed with OK as the engine does when nobody is there to answer.
        const textOf = values => values.length > 0 ? String(values[0]) : ''
        globalThis.alert = (...values) => { print('dialog', [textOf(values), 'alert']) }
        globalThis.prompt = (...values) => {
            const answer = values.length > 1 ? String(values[1]) : ''
            print('dialog', [textOf(values), 'prompt', answer])
            return answer
        }
        globalThis.confirm = (...values) => {
            print('dialog', [textOf(values), 'confirm', true])
            return true
        }
    }`, context)
    try {
        const script = asModule ? `(async () => {\n${code}\n})().catch(error => { globalThis.mainFailed = { error } })` : code
        vm.runInContext(script, context, { timeout: 2000 })
        while (timers.length > 0) {
            const timer = timers.shift() as NodeTimer
            clock = Math.max(clock, timer.time)
            running = timer
            sandbox.fireTimer = () => timer.fn(...timer.args)
            vm.runInContext('fireTimer()', context, { timeout: 2000 })
            running = null
            if (timer.repeats && !timer.cleared) insert({ ...timer, time: clock + timer.delay })
        }
        const failed = vm.runInContext('globalThis.mainFailed', context) as { error: unknown } | undefined
        if (failed) return { error: describeNodeError(failed.error), logs }
        const values = vm.runInContext(`[${names.join(', ')}]`, context) as unknown[]
        return { logs, values: [...values].map(value => nodeToPlain(value)) }
    } catch (error) {
        return { error: describeNodeError(error), logs }
    }
}

// Runs the code in the engine and in Node, and expects the same variables, or the same error,
// and the same printed lines. `limits` are for the engine's run.
export const expectSameAsNode = (code: string, names: string[] = [], limits?: Partial<Limits>) => {
    expect(engineOutcome(code, names, limits)).toEqual(nodeOutcome(code, names))
}

// The same for code with an await at its top level: the same printed lines, or the same error.
export const expectSameAsModule = (code: string) => {
    expect(engineOutcome(code)).toEqual(nodeOutcome(code, [], true))
}
