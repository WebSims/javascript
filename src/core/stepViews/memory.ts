import * as ESTree from 'estree'
import { ExecStep, HeapObject, JSValue, Scope } from '@/core/types'
import type { HeapItem, MemoryCell, ObjectEntry } from '@/core/stepViews/types'
import { KeptNumbers, Memory, isBuiltin, isTdz, isWritten, showValue, writtenObject } from '@/core/stepViews/values'
import { keyLabel } from '@/core/keys'

// Memory at a step: scopes by layer, the cells that changed and the objects.

export const topOfMemval = (step: ExecStep) => {
    const memval = step.memorySnapshot.memval
    return memval[memval.length - 1]
}

// Groups the engine's scopes into one list per layer: block scopes belong to the layer around them.
export const groupScopesByLayer = (scopes: Scope[]) => {
    const groups: { scope: Scope, scopeIndex: number }[][] = []
    scopes.forEach((scope, scopeIndex) => {
        if (scope.type === 'block' && groups.length > 0) {
            groups[groups.length - 1].push({ scope, scopeIndex })
        } else {
            groups.push([{ scope, scopeIndex }])
        }
    })
    return groups
}

export const findScopeIndexOf = (scopes: Scope[], name: string) => {
    for (let index = scopes.length - 1; index >= 0; index--) {
        if (Object.prototype.hasOwnProperty.call(scopes[index].variables, name)) return index
    }
    return -1
}

// The variables this step changes or makes, as `scope id:name`.
export const getChangedCells = (step: ExecStep) => {
    const changed = new Set<string>()
    const change = step.memoryChange
    if (change.type === 'write_variable') changed.add(`${change.scopeId}:${change.variableName}`)
    if (change.type === 'declaration') {
        const { scopes } = step.memorySnapshot
        change.declarations.forEach(declaration => changed.add(`${scopes[declaration.scopeIndex]?.id}:${declaration.variableName}`))
    }
    return changed
}

export const toCell = (name: string, value: JSValue, scope: number, memory: Memory, numbers: KeptNumbers, changed: boolean, read: boolean): MemoryCell => {
    if (isTdz(value)) return { name, value: '', type: 'empty', changed, read, scope }
    const { text, type, keeps } = showValue(value, memory, numbers)
    const ref = value.type === 'reference' && !isBuiltin(value, memory.heap) && !isWritten(value, memory.heap) && !memory.heap[value.ref]?.made ? value.ref : undefined
    return { name, value: text, type, ref, keeps, changed, read, scope }
}

// The code that made a promise, in a word or two: `new Promise`, `then()`, `greet()`.
const describeOrigin = (origin: ESTree.Node | undefined, src: (node: ESTree.Node) => string) => {
    if (origin?.type === 'NewExpression') return 'new Promise'
    if (origin?.type !== 'CallExpression') return undefined
    const callee = origin.callee
    if (callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier') {
        const isStatic = callee.object.type === 'Identifier' && callee.object.name === 'Promise'
        return `${isStatic ? 'Promise.' : ''}${callee.property.name}()`
    }
    return `${src(callee)}()`
}

export const collectObjects = (step: ExecStep, numbers: KeptNumbers, src: (node: ESTree.Node) => string): HeapItem[] => {
    const { heap } = step.memorySnapshot
    const change = step.memoryChange
    return Object.entries(heap)
        .filter(([, object]) => object.type !== 'function' && !object.builtin && !writtenObject(object) && !object.made)
        .map(([refText, object]) => {
            const ref = Number(refText)
            const toEntry = (key: string, value: JSValue): ObjectEntry => ({
                key,
                ...showValue(value, step.memorySnapshot, numbers),
                changed: change.type === 'write_property' && change.ref === ref && String(change.property) === key,
            })
            if (object.promise) {
                // A promise shows what became of it, not keys. It changes once: when it gets its value.
                const state = object.promise
                const entries = state.status === 'pending' ? [] : [{ ...toEntry(state.status === 'fulfilled' ? 'value' : 'error', state.value), changed: step.settled === ref }]
                return { ref, type: 'promise' as const, status: state.status, from: describeOrigin(object.origin, src), entries }
            }
            if (object.type === 'array') {
                return { ref, type: 'array' as const, entries: object.elements.map((element, index) => toEntry(String(index), element)) }
            }
            return { ref, type: 'object' as const, entries: Object.entries(object.properties).map(([key, value]) => ({ ...toEntry(key, value), key: keyLabel(key) })) }
        })
}

// The id of the scope of the variable this step reads, or -1 when it reads none.
export const getReadScope = (step: ExecStep) => {
    if (step.type !== 'evaluated' || step.node.type !== 'Identifier') return -1
    if (step.lookup) return step.lookup.scopeId
    const { scopes } = step.memorySnapshot
    return scopes[findScopeIndexOf(scopes, (step.node as ESTree.Identifier).name)]?.id ?? -1
}

// How many rows an object takes beside the main program, or 0 when it is not drawn there.
export const countRows = (object: HeapObject) => {
    if (object.type === 'function' || object.builtin || writtenObject(object) || object.made) return 0
    if (object.promise) return 1
    return Math.max(1, object.type === 'array' ? object.elements.length : Object.keys(object.properties).length)
}
