import { describe, expect, it } from 'vitest'
import { runEngine } from '@/core/tests/run'
import { findKeptScopes } from '@/core/reach'
import { ExecStep, Scope } from '@/types/simulator'

// Scopes that have ended but live on, because a function written in them can still be reached.
// Every snapshot says which they are and what they hold (memorySnapshot.ended).

const COUNTER = `function makeCounter() {
  let count = 0
  return function () {
    count = count + 1
    return count
  }
}
const counter = makeCounter()
counter()
counter()
`

const endedOf = (step: ExecStep) => Object.values(step.memorySnapshot.ended)
const lastOf = (code: string) => {
    const steps = runEngine(code)
    return steps[steps.length - 1]
}
const valueOf = (scope: Scope, name: string) => {
    const value = scope.variables[name]?.value
    return value?.type === 'primitive' ? value.value : value
}

describe('the scope of a call that gave back a function', () => {
    const steps = runEngine(COUNTER)

    it('is kept from the step at which the call ends', () => {
        const ending = steps.findIndex(step => step.type === 'pop_scope' && step.memoryChange.type === 'pop_scope' && step.memoryChange.kind === 'function')
        expect(endedOf(steps[ending - 1])).toHaveLength(0)
        expect(endedOf(steps[ending])).toHaveLength(1)
        expect(valueOf(endedOf(steps[ending])[0], 'count')).toBe(0)
    })

    it('shows every later change of its variables', () => {
        const counts = steps.map(step => endedOf(step)[0]).filter(Boolean).map(scope => valueOf(scope, 'count'))
        expect([...new Set(counts)]).toEqual([0, 1, 2])
    })

    it('is shared by the steps that do not change it', () => {
        const last = steps[steps.length - 1]
        expect(steps[steps.length - 2].memorySnapshot.ended).toBe(last.memorySnapshot.ended)
    })

    it('is named by its id where a step reads or changes one of its variables', () => {
        const [kept] = endedOf(steps[steps.length - 1])
        const read = steps.find(step => step.lookup?.name === 'count')
        expect(read?.lookup).toEqual({ name: 'count', scopeIndex: -1, scopeId: kept.id })
        const write = steps.find(step => step.memoryChange.type === 'write_variable' && step.memoryChange.scopeIndex === -1)
        expect(write?.memoryChange).toMatchObject({ variableName: 'count', scopeId: kept.id })
    })

    it('names the scope of a variable that still runs too', () => {
        const read = steps.find(step => step.lookup?.name === 'makeCounter')
        expect(read?.lookup?.scopeId).toBe(read?.memorySnapshot.scopes[0].id)
    })
})

describe('which scopes are kept', () => {
    it.each([
        ['a call that makes no function', 'function add(a, b) { return a + b }\nadd(1, 2)', 0],
        ['a function that is only used inside the call', 'function outer() {\n  function helper(x) { return x * 2 }\n  return helper(3)\n}\nouter()', 0],
        ['a callback that is only used inside the call', 'function total(list) { return list.reduce((sum, n) => sum + n, 0) }\ntotal([1, 2, 3])', 0],
        ['a function that is given back but not kept by anyone', 'function make() { let n = 1; return () => n }\nmake()', 1],
        ['one scope for every call that gave back a function', 'function make(n) { return () => n }\nconst a = make(1)\nconst b = make(2)', 2],
        ['a function stored in an object', 'const store = {}\nfunction fill() { let secret = 7; store.get = () => secret }\nfill()', 1],
        ['a function stored in a list', 'const list = []\nfunction fill() { let secret = 7; list.push(() => secret) }\nfill()', 1],
        ['a method of an object that is given back', 'function make() { let n = 0; return { up() { n++; return n } } }\nconst counter = make()\ncounter.up()', 1],
        ['a block that ended', 'let get\n{ let hidden = 42; get = () => hidden }\nget()', 1],
        // each round's `i`, and each round's block around the function
        ['each round of a loop with let', 'const jobs = []\nfor (let i = 0; i < 3; i++) { jobs.push(() => i) }', 6],
        ['the scopes around a kept scope', 'function outer() {\n  let a = 1\n  function inner() { let b = 2; return () => a + b }\n  return inner()\n}\nconst f = outer()', 2],
    ])('%s', (_, code, count) => {
        expect(endedOf(lastOf(code))).toHaveLength(count)
    })

    it('holds each round\'s own value of a loop variable', () => {
        const last = lastOf('const jobs = []\nfor (let i = 0; i < 3; i++) { jobs.push(() => i) }')
        const values = endedOf(last).filter(scope => 'i' in scope.variables).map(scope => valueOf(scope, 'i'))
        expect(values).toEqual([0, 1, 2])
    })
})

describe('finding the kept scopes that are still alive', () => {
    it('finds the scope while a function that uses it can be reached', () => {
        const last = lastOf(COUNTER)
        const [kept] = endedOf(last)
        expect([...findKeptScopes(last.memorySnapshot)]).toEqual([kept.id])
    })

    it('finds nothing once no function that uses it can be reached', () => {
        const last = lastOf(COUNTER.replace('const counter', 'let counter') + 'counter = null\n')
        // what the scope held stays in the snapshot, so the views can still show it
        expect(endedOf(last)).toHaveLength(1)
        expect(findKeptScopes(last.memorySnapshot).size).toBe(0)
    })

    it('finds the scopes around a kept scope', () => {
        const last = lastOf('function outer() {\n  let a = 1\n  function inner() { let b = 2; return () => a + b }\n  return inner()\n}\nconst f = outer()')
        expect(findKeptScopes(last.memorySnapshot).size).toBe(2)
    })

    it('finds a scope that only a running call uses', () => {
        const code = 'function make() { let n = 5; return () => n }\nlet r = make()()'
        const steps = runEngine(code)
        const reading = steps.find(step => step.lookup?.name === 'n') as ExecStep
        expect(findKeptScopes(reading.memorySnapshot).size).toBe(1)
        expect(findKeptScopes(steps[steps.length - 1].memorySnapshot).size).toBe(0)
    })

    it('follows functions through objects, lists and other kept scopes', () => {
        const last = lastOf('function make() {\n  let n = 1\n  const get = () => n\n  return { tools: [() => get()] }\n}\nconst box = make()')
        expect(findKeptScopes(last.memorySnapshot).size).toBe(1)
    })
})

describe('a run that makes a function in every call', () => {
    it('keeps none of the scopes when no function outlives its call', () => {
        const code = 'function sum(list) { return list.reduce((total, n) => total + n, 0) }\nconst list = [1, 2, 3]\nlet all = 0\nfor (let i = 0; i < 40; i++) { all = all + sum(list) }'
        const steps = runEngine(code)
        expect(steps.every(step => endedOf(step).length === 0)).toBe(true)
        // every step shares the one empty record
        expect(new Set(steps.map(step => step.memorySnapshot.ended)).size).toBe(1)
    })
})
