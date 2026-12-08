import vm from 'node:vm'
import * as ESTree from 'estree'
import { expect } from 'vitest'
import { astOf } from '@/utils/ast'
import Simulator from '@/core/simulator'
import { ExecStep, Heap, JSValue } from '@/types/simulator'

export const runEngine = (code: string): ExecStep[] => {
    const ast = astOf(code) as ESTree.Program
    return new Simulator(ast).run()
}

// A value as plain data, so the engine's values and real JavaScript values can be compared:
// arrays and objects are copied, functions become '[Function]', a loop back becomes '[Circular]'.
type Plain = unknown

const engineToPlain = (value: JSValue, heap: Heap, seen: number[] = []): Plain => {
    if (value.type === 'primitive') return value.value
    if (seen.includes(value.ref)) return '[Circular]'
    const object = heap[value.ref]
    if (object.type === 'function') return '[Function]'
    const inner = [...seen, value.ref]
    if (object.type === 'array') return object.elements.map(element => engineToPlain(element, heap, inner))
    return Object.fromEntries(Object.entries(object.properties).map(([key, item]) => [key, engineToPlain(item, heap, inner)]))
}

const nodeToPlain = (value: unknown, seen: unknown[] = []): Plain => {
    if (typeof value === 'function') return '[Function]'
    if (typeof value !== 'object' || value === null) return value
    if (seen.includes(value)) return '[Circular]'
    // The engine keeps an error's name and message on the error itself, where beginners can see them.
    if (Object.prototype.toString.call(value) === '[object Error]') {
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
        for (const entry of step.consoleSnapshot.slice(logs.length)) {
            logs.push([entry.type, ...entry.values.map(value => engineToPlain(value, heap))])
        }
    }
    // The last line of a failed run is the engine's own "Uncaught …" report.
    return failed ? logs.slice(0, -1) : logs
}

// What the engine ends with.
export const engineOutcome = (code: string, names: string[] = []): Outcome => {
    const steps = runEngine(code)
    const last = steps[steps.length - 1]
    const failed = last.bubbleUp === 'throw'
    const logs = engineLogs(steps, failed)
    if (failed) {
        const entry = last.consoleSnapshot[last.consoleSnapshot.length - 1]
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

// What real JavaScript (Node) ends with.
export const nodeOutcome = (code: string, names: string[] = []): Outcome => {
    const logs: Plain[][] = []
    const console = Object.fromEntries(PRINTS.map(type => [type, (...values: unknown[]) => {
        logs.push([type, ...values.map(value => nodeToPlain(value))])
    }]))
    try {
        const values = vm.runInNewContext(`${code}\n;[${names.join(', ')}]`, { console }, { timeout: 2000 }) as unknown[]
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

// Final values of the top-level variables, after the engine runs the code.
export const engineGlobals = (code: string, names: string[]) => engineOutcome(code, names).values

// Final values of the same variables, after real JavaScript (Node) runs the code.
export const nodeGlobals = (code: string, names: string[]) => nodeOutcome(code, names).values
