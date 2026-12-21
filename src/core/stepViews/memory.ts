import * as ESTree from 'estree'
import { ExecStep, HeapObject, JSValue, Scope, isHole } from '@/core/types'
import type { Anchor, HeapItem, MemoryCell, ObjectEntry, Shown } from '@/core/stepViews/types'
import { EMPTY_PLACE, KeptNumbers, Memory, accessorWords, classOf, errorName, formatShort, isBuiltin, isTdz, isWritten, listRowKeys, showValue, writtenObject } from '@/core/stepViews/values'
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

// A variable by the id of its scope: on the stack, in a scope that ended and was kept, or in
// the memory of a call that has paused.
export const findVariable = (memory: Memory, scopeId: number, name: string): JSValue | undefined => {
    const scope = memory.scopes.find(item => item.id === scopeId)
        ?? memory.ended[scopeId]
        ?? Object.values(memory.paused).flatMap(call => call.scopes).find(item => item.id === scopeId)
    return scope && Object.prototype.hasOwnProperty.call(scope.variables, name) ? scope.variables[name].value : undefined
}

// The value a property or an item of an object holds, or undefined when it has none.
export const findProperty = (memory: Memory, ref: number, property: string | number): JSValue | undefined => {
    const object = memory.heap[ref]
    if (!object) return undefined
    if (object.type === 'array' && /^\d+$/.test(String(property))) {
        const item = object.elements[Number(property)]
        return isHole(item) ? undefined : item
    }
    return Object.prototype.hasOwnProperty.call(object.properties, property) ? object.properties[property] : undefined
}

const isSameShown = (a: Shown, b: Shown) => a.text === b.text && a.type === b.type && a.ref === b.ref

// What a changed variable or row held until this step, as the stage shows it. Nothing when it
// was empty, and nothing when the step wrote the same value again.
export const showWas = (old: JSValue | undefined, now: Shown, before: ExecStep | undefined, numbers: KeptNumbers): Shown | undefined => {
    if (!before || !old || isTdz(old)) return undefined
    const was = showValue(old, before.memorySnapshot, numbers)
    return isSameShown(was, now) ? undefined : was
}

export const toCell = (name: string, value: JSValue, scope: number, memory: Memory, numbers: KeptNumbers, changed: boolean, read: boolean): MemoryCell => {
    if (isTdz(value)) return { name, value: '', type: 'empty', changed, read, scope }
    const { text, type, keeps } = showValue(value, memory, numbers)
    const ref = value.type === 'reference' && !isBuiltin(value, memory.heap) && !isWritten(value, memory.heap) && !memory.heap[value.ref]?.made ? value.ref : undefined
    return { name, value: text, type, ref, keeps, changed, read, scope }
}

// The rows of one object, as the stage draws it. A property that is a getter or setter shows
// that in place of a value. A Map shows its keys and values, a Set its values.
const toRows = (ref: number, object: HeapObject, step: ExecStep, before: ExecStep | undefined, numbers: KeptNumbers): ObjectEntry[] => {
    const change = step.memoryChange
    // delete leaves the row of an array's place, empty: that row changed too.
    const changedKey = (change.type === 'write_property' || change.type === 'delete_property') && change.ref === ref ? String(change.property) : null
    const show = (value: JSValue) => showValue(value, step.memorySnapshot, numbers)
    // The row the step changed also says what it held until now.
    const withWas = (entry: ObjectEntry): ObjectEntry => {
        if (!entry.changed || !before || changedKey === null || entry.accessor) return entry
        const was = showWas(findProperty(before.memorySnapshot, ref, changedKey), entry, before, numbers)
        return was ? { ...entry, was } : entry
    }
    if (object.type === 'array') {
        return object.elements.map((element, index) => {
            const changed = changedKey === String(index)
            // A place that holds nothing: `[1, , 3]`, or what `delete list[1]` leaves.
            if (isHole(element)) return withWas({ key: String(index), text: EMPTY_PLACE, type: 'undefined', isEmpty: true, changed })
            return withWas({ key: String(index), ...show(element), changed })
        })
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
        return withWas(entry)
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

export const collectObjects = (step: ExecStep, before: ExecStep | undefined, numbers: KeptNumbers, src: (node: ESTree.Node) => string): HeapItem[] => {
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
                entries: toRows(ref, object, step, before, numbers),
            }
            if (object.locked) item.locked = object.locked
            // An object a class made says so: `new Dog`. An error says its kind: `TypeError`.
            const made = classOf(object, heap)
            const error = made ? undefined : errorName(object, heap)
            if (made) item.from = `new ${made}`
            else if (error) item.from = error
            return item
        })
}

// Whether an object stands beside the calls with a row for each property or item: a plain
// object or an array of the program's own.
const hasRows = (object: HeapObject | undefined): object is HeapObject =>
    !!object && object.type !== 'function' && !object.builtin && !object.made && !object.promise && !writtenObject(object) && !(object.type === 'object' && object.kind)

// The row of an object that shows a property or an item, as a place a value can fly from or
// to. null when the object has no such row.
export const findRow = (memory: Memory, ref: number, property: string | number): Anchor | null => {
    const object = memory.heap[ref]
    if (!hasRows(object)) return null
    const key = String(property)
    const has = object.type === 'array'
        ? /^\d+$/.test(key) && Number(key) < object.elements.length
        : listRowKeys(object).includes(key) && !object.flags?.[key]?.accessor
    return has ? { layerId: -1, place: 'object', ref, key } : null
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
