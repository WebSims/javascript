import * as ESTree from 'estree'
import { ExecStep, HeapObject, JSValue, Scope } from '@/core/types'
import type { HeapItem, MemoryCell, ObjectEntry } from '@/core/stepViews/types'
import { KeptNumbers, Memory, accessorWords, formatShort, isBuiltin, isTdz, isWritten, listRowKeys, showValue, writtenObject } from '@/core/stepViews/values'
import { ENTRY_KEY, ENTRY_VALUE, isEntryKey, isPrivateKey, keyLabel } from '@/core/keys'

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

// The rows of one object, as the stage draws it. A property that is a getter or setter shows
// that in place of a value. A Map shows its keys and values, a Set its values.
const toRows = (ref: number, object: HeapObject, step: ExecStep, numbers: KeptNumbers): ObjectEntry[] => {
    const change = step.memoryChange
    const changedKey = change.type === 'write_property' && change.ref === ref ? String(change.property) : null
    const show = (value: JSValue) => showValue(value, step.memorySnapshot, numbers)
    if (object.type === 'array') {
        return object.elements.map((element, index) => ({ key: String(index), ...show(element), changed: changedKey === String(index) }))
    }
    if (object.type === 'object' && object.kind) {
        return Object.keys(object.properties).filter(isEntryKey).map(id => {
            const key = object.properties[id]
            const value = object.properties[ENTRY_VALUE + id.slice(ENTRY_KEY.length)]
            return { id, key: value ? formatShort(key, step.memorySnapshot.heap) : '', ...show(value ?? key), changed: changedKey === id }
        })
    }
    const isFrozen = object.locked === 'frozen'
    return listRowKeys(object).map(id => {
        const flags = object.flags?.[id]
        const entry: ObjectEntry = flags?.accessor
            ? { id, key: keyLabel(id), text: accessorWords(flags, 'getter', 'setter', ' + '), type: 'function', accessor: accessorWords(flags, 'get', 'set', ' ') as ObjectEntry['accessor'], changed: changedKey === id }
            : { id, key: keyLabel(id), ...show(object.properties[id]), changed: changedKey === id }
        if (isPrivateKey(id)) entry.isPrivate = true
        if (isFrozen || flags?.readonly) entry.isReadonly = true
        return entry
    })
}

const ITEM_TYPES = { map: 'map', set: 'set', weakmap: 'map', weakset: 'set' } as const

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
    return Object.entries(heap)
        .filter(([, object]) => object.type !== 'function' && !object.builtin && !writtenObject(object) && !object.made)
        .map(([refText, object]) => {
            const ref = Number(refText)
            if (object.promise) {
                // A promise shows what became of it, not keys. It changes once: when it gets its value.
                const state = object.promise
                const entries: ObjectEntry[] = state.status === 'pending' ? [] : [{
                    key: state.status === 'fulfilled' ? 'value' : 'error',
                    ...showValue(state.value, step.memorySnapshot, numbers),
                    changed: step.settled === ref,
                }]
                return { ref, type: 'promise' as const, status: state.status, from: describeOrigin(object.origin, src), entries }
            }
            const item: HeapItem = {
                ref,
                type: object.type === 'object' && object.kind ? ITEM_TYPES[object.kind] : object.type as 'object' | 'array',
                entries: toRows(ref, object, step, numbers),
            }
            if (object.locked) item.locked = object.locked
            return item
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
    if (object.type === 'array') return Math.max(1, object.elements.length)
    if (object.type === 'object' && object.kind) return Math.max(1, Object.keys(object.properties).filter(isEntryKey).length)
    return Math.max(1, listRowKeys(object).length)
}
