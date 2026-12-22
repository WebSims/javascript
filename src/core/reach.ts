import { Heap, JSValue, Paused, Queues, Scope } from '@/core/types'

// A scope ends when its call or block is over. Its variables stay alive for as long as the
// program can still reach a function that was written inside it: that function can read and
// change them (a closure). This finds the ended scopes that are still alive.

export type ReachableMemory = {
    // the scopes that run now
    scopes: Scope[]
    // the scopes that have ended, by id
    ended: Record<number, Scope>
    // the calls that have paused: they can go on, so what they hold stays alive
    paused?: Record<number, Paused>
    heap: Heap
    memval: JSValue[]
    // what waits to run later: a callback in a queue can still be reached
    queues?: Queues
}

// The ids of the ended scopes that can still be reached: from the scopes that run, from the
// values being worked on, and from `others`, through every object and function on the way.
export const findKeptScopes = (memory: ReachableMemory, others: JSValue[] = []): Set<number> => findReachable(memory, others).scopes

// What the program can still reach: the ended scopes by id, and the objects by ref.
export const findReachable = ({ scopes, ended, paused, heap, memval, queues }: ReachableMemory, others: JSValue[] = []): { scopes: Set<number>, refs: Set<number> } => {
    const kept = new Set<number>()
    const seen = new Set<number>()
    const refs: number[] = []

    const visitRef = (ref: number) => {
        if (seen.has(ref)) return
        seen.add(ref)
        refs.push(ref)
    }
    const visitValue = (value: JSValue | undefined) => {
        if (value?.type === 'reference') visitRef(value.ref)
    }
    const visitVariables = (scope: Scope) => {
        for (const name in scope.variables) visitValue(scope.variables[name].value)
        visitValue(scope.thisValue)
    }
    // A scope reaches the scopes around it in the code. The ones that still run are looked at anyway.
    const visitEnded = (id: number | null) => {
        let scope = id === null ? undefined : ended[id]
        while (scope && !kept.has(scope.id)) {
            kept.add(scope.id)
            visitVariables(scope)
            scope = scope.parentId === null ? undefined : ended[scope.parentId]
        }
    }

    for (const scope of scopes) {
        visitVariables(scope)
        visitEnded(scope.parentId)
    }
    memval.forEach(visitValue)
    others.forEach(visitValue)
    for (const job of [...queues?.jobs ?? [], ...queues?.timers ?? [], ...queues?.running ? [queues.running] : []]) {
        visitValue(job.fn)
        visitValue(job.value)
        job.args?.forEach(visitValue)
        if (job.promise !== undefined) visitRef(job.promise)
    }
    for (const call of Object.values(paused ?? {})) {
        for (const scope of call.scopes) {
            visitVariables(scope)
            visitEnded(scope.parentId)
        }
        call.memval.forEach(visitValue)
    }

    while (refs.length > 0) {
        const object = heap[refs.pop() as number]
        if (!object) continue
        for (const key in object.properties) visitValue(object.properties[key])
        // A getter or setter is a function the object holds, though not as a value.
        for (const key in object.flags) {
            const { get, set } = object.flags[key]
            if (get !== undefined) visitRef(get)
            if (set !== undefined) visitRef(set)
        }
        if (typeof object.proto === 'number') visitRef(object.proto)
        object.holds?.forEach(visitValue)
        // the value a promise got, and the function a formatter gives
        if (object.promise && object.promise.status !== 'pending') visitValue(object.promise.value)
        if (object.intl?.bound !== undefined) visitRef(object.intl.bound)
        if (object.type === 'array') object.elements.forEach(visitValue)
        if (object.type === 'function') {
            visitEnded(object.scopeId)
            if (object.homeObject !== undefined) visitRef(object.homeObject)
            if (object.memberOf !== undefined) visitRef(object.memberOf)
            // the #private methods a class gives to each object it makes
            for (const member of object.members ?? []) if (member.kind !== 'field') visitRef(member.fn)
            if (object.bound) {
                visitRef(object.bound.target)
                visitValue(object.bound.thisValue)
                object.bound.args.forEach(visitValue)
            }
        }
    }
    return { scopes: kept, refs: seen }
}
