import * as ESTree from 'estree'
import { ExecStep, HeapObject, JSValue, Scope, isHole } from '@/core/types'
import type { Anchor, Flight, HeapItem, Layer, MemoryCell, ObjectEntry, Shown } from '@/core/stepViews/types'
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
    // a scope sets up its names: in a step of its own, or as a loop or a block opens
    if (change.type === 'declaration' || change.type === 'push_scope') {
        const { scopes } = step.memorySnapshot
        change.declarations?.forEach(declaration => changed.add(`${scopes[declaration.scopeIndex]?.id}:${declaration.variableName}`))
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
    const { text, type, mark, keeps } = showValue(value, memory, numbers)
    const ref = value.type === 'reference' && !isBuiltin(value, memory.heap) && !isWritten(value, memory.heap) && !memory.heap[value.ref]?.made ? value.ref : undefined
    return { name, value: text, type, ref, ...(mark ? { mark } : null), keeps, changed, read, scope }
}

// An object with more rows than `MAX_ROWS` does not draw them all: a card of thousands of rows
// would shrink everything else on the stage to dots. It shows its first and last `EDGE_ROWS`,
// the rows the step works with, and a row that counts the ones left out between them.
export const MAX_ROWS = 15
const EDGE_ROWS = 5
// More rows in the middle than this are not kept for one step.
const MAX_NEEDED = 4
// The most rows a long object draws: its edges, the needed rows, and the counting rows around them.
const MAX_SHOWN_ROWS = 2 * EDGE_ROWS + 2 * MAX_NEEDED + 1

// The rows left out between two rows that are drawn: the place of the first, and how many.
export type RowGap = { from: number, more: number }

// Which rows of an object with `count` rows are drawn, in order. `needed` are the places of
// the rows the step works with.
export const pickRows = (count: number, needed: number[] = []): (number | RowGap)[] => {
    if (count <= MAX_ROWS) return Array.from({ length: count }, (_, place) => place)
    const middle = [...new Set(needed)].filter(place => place >= EDGE_ROWS && place < count - EDGE_ROWS).sort((a, b) => a - b).slice(0, MAX_NEEDED)
    const shown = [...Array.from({ length: EDGE_ROWS }, (_, place) => place), ...middle, ...Array.from({ length: EDGE_ROWS }, (_, place) => count - EDGE_ROWS + place)]
    return shown.flatMap((place, position) => {
        const from = position === 0 ? 0 : shown[position - 1] + 1
        const more = place - from
        // One row left out takes as much room as the row that says so: it is drawn.
        return more === 0 ? [place] : more === 1 ? [from, place] : [{ from, more }, place]
    })
}

const toGapRow = (gap: RowGap): ObjectEntry => ({ id: `more:${gap.from}`, key: '…', text: '', type: 'undefined', changed: false, more: gap.more })

// The rows of one object, as the stage draws it. A property that is a getter or setter shows
// that in place of a value. A Map shows its keys and values, a Set its values.
// `needed` names the rows the step works with, by their key: a long object draws them too.
const toRows = (ref: number, object: HeapObject, step: ExecStep, before: ExecStep | undefined, numbers: KeptNumbers, needed: Set<string> | undefined): ObjectEntry[] => {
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
    // The rows of a long object that are drawn: the ones at its edges, the one that changed,
    // and the ones the step works with.
    const wanted = [...(needed ?? []), ...(changedKey === null ? [] : [changedKey])]
    const pick = <Row>(rows: Row[], placeOf: (key: string) => number, toRow: (row: Row, place: number) => ObjectEntry) =>
        pickRows(rows.length, rows.length > MAX_ROWS ? wanted.map(placeOf) : []).map(place => typeof place === 'number' ? toRow(rows[place], place) : toGapRow(place))
    if (object.type === 'array') {
        return pick(object.elements, key => /^\d+$/.test(key) ? Number(key) : -1, (element, index) => {
            const changed = changedKey === String(index)
            // A place that holds nothing: `[1, , 3]`, or what `delete list[1]` leaves.
            if (isHole(element)) return withWas({ key: String(index), text: EMPTY_PLACE, type: 'undefined', isEmpty: true, changed })
            return withWas({ key: String(index), ...show(element), changed })
        })
    }
    if (object.type === 'object' && object.kind) {
        const ids = Object.keys(object.properties).filter(isEntryKey)
        return pick(ids, key => ids.indexOf(key), id => {
            const key = object.properties[id]
            const value = object.properties[ENTRY_VALUE + id.slice(ENTRY_KEY.length)]
            return { id, key: value ? formatShort(key, step.memorySnapshot.heap) : '', ...show(value ?? key), changed: changedKey === id }
        })
    }
    const isFrozen = object.locked === 'frozen'
    const keys = listRowKeys(object)
    return pick(keys, key => keys.indexOf(key), id => {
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

// The rows a step works with, by the ref of their object: the rows a value flies to or from,
// and the items a loop or a built-in is at.
export const findNeededRows = (flights: Flight[], spots: { ref: number, index: number }[]): Map<number, Set<string>> => {
    const needed = new Map<number, Set<string>>()
    const add = (ref: number, key: string) => needed.set(ref, (needed.get(ref) ?? new Set<string>()).add(key))
    for (const flight of flights) {
        for (const anchor of [flight.from, flight.to]) if (anchor.place === 'object') add(anchor.ref, anchor.key)
    }
    for (const spot of spots) add(spot.ref, String(spot.index))
    return needed
}

// The objects a step works with or shows a link to, by their refs, the most important first:
// the one it makes or changes, the ones a value flies to or from, the items a loop or a
// built-in is at, the value it worked out, and the ones the variables of the calls link to.
export const findNeededObjects = (step: ExecStep, flights: Flight[], spots: { ref: number, index: number }[], layers: Layer[]): number[] => {
    const { heap } = step.memorySnapshot
    const refs: number[] = []
    const change = step.memoryChange
    if (change.type === 'create_heap_object' || change.type === 'write_property' || change.type === 'delete_property') refs.push(change.ref)
    if (change.type === 'write_property' && change.value.type === 'reference') refs.push(change.value.ref)
    if (step.settled !== undefined) refs.push(step.settled)
    for (const flight of flights) {
        for (const anchor of [flight.from, flight.to]) if (anchor.place === 'object') refs.push(anchor.ref)
    }
    for (const spot of spots) {
        const array = heap[spot.ref] as HeapObject | undefined
        const item = array?.type === 'array' ? array.elements[spot.index] as JSValue | undefined : undefined
        refs.push(spot.ref)
        if (item?.type === 'reference') refs.push(item.ref)
    }
    const value = step.type === 'evaluated' ? topOfMemval(step) as JSValue | undefined : undefined
    if (value?.type === 'reference') refs.push(value.ref)
    // The call that runs comes first, and in it the variables the step reads or changes.
    for (const layer of [...layers].reverse()) {
        const linked = layer.memory.filter(cell => cell.ref !== undefined)
        for (const cell of [...linked.filter(item => item.read || item.changed), ...linked]) refs.push(cell.ref as number)
        for (const part of layer.subs) if (part.ref !== undefined) refs.push(part.ref)
    }
    return refs
}

// The objects stand in one column. A column that is taller than this is not drawn whole: a
// loop that makes 40 objects, or 3,000, would shrink the code to a dot. It is counted in rows:
// an object takes its rows, and `OBJECT_HEAD` more for its title and the gap under it.
export const MAX_SHELF_ROWS = 24
export const OBJECT_HEAD = 1
// what a small object takes, with two rows
export const SMALL_OBJECT = 2 + OBJECT_HEAD
// Then the column draws the objects the step needs, the most important first: the first
// `KEPT_OBJECTS` always, the next ones while there is room, no more than `MAX_NEEDED_OBJECTS`.
const KEPT_OBJECTS = 2
const MAX_NEEDED_OBJECTS = 6
// With the room that is left it draws the newest objects, then the oldest: this many at most.
const EDGE_OBJECTS = 3
// The most rows a column takes that is not drawn whole, when its two tallest objects have
// `tallest` rows together: the limit, or the objects it always draws, and one small object more.
export const getCutRows = (tallest: number) => Math.max(MAX_SHELF_ROWS, tallest + KEPT_OBJECTS * OBJECT_HEAD) + SMALL_OBJECT
// The room such a column is given for the cards that count the objects left out: this many.
export const CUT_GAPS = 4

// Which objects of a run are drawn, in order, and where a card counts the ones left out.
// `costs` holds the rows each object takes, `wanted` the places of the ones the step needs.
export const pickObjects = (costs: number[], wanted: number[] = []): (number | RowGap)[] => {
    const count = costs.length
    if (costs.reduce((sum, cost) => sum + cost, 0) <= MAX_SHELF_ROWS) return costs.map((_, place) => place)
    const shown = new Set<number>()
    let spent = 0
    const take = (place: number, isKept = false) => {
        if (shown.has(place)) return true
        if (!isKept && spent + costs[place] > MAX_SHELF_ROWS) return false
        shown.add(place)
        spent += costs[place]
        return true
    }
    for (const [position, place] of [...new Set(wanted)].slice(0, MAX_NEEDED_OBJECTS).entries()) take(place, position < KEPT_OBJECTS)
    for (let place = count - 1; place >= Math.max(0, count - EDGE_OBJECTS) && take(place); place--);
    for (let place = 0; place < Math.min(count, EDGE_OBJECTS) && take(place); place++);
    const places = [...shown].sort((a, b) => a - b)
    // One small object left out takes about as much room as the card that says so: it is
    // drawn, once.
    let isFilled = false
    return [...places, count].flatMap((place, position) => {
        const from = position === 0 ? 0 : places[position - 1] + 1
        const more = place - from
        const fills = more === 1 && !isFilled && costs[from] <= SMALL_OBJECT
        if (fills) isFilled = true
        const picks = more === 0 ? [] : fills ? [from] : [{ from, more }]
        return place === count ? picks : [...picks, place]
    })
}

const toGapCard = (gap: RowGap): HeapItem => ({ ref: -1 - gap.from, type: 'object', entries: [], more: gap.more })

// `needed` holds, for an object by its ref, the keys of the rows the step works with.
// `wanted` lists the objects a run with very many of them draws besides the first and last.
// `gone` are the objects nothing links to any more: they have left the stage.
export const collectObjects = (step: ExecStep, before: ExecStep | undefined, numbers: KeptNumbers, src: (node: ESTree.Node) => string, needed?: Map<number, Set<string>>, wanted: number[] = [], gone?: Set<number>): HeapItem[] => {
    const { heap } = step.memorySnapshot
    const drawn = Object.entries(heap).filter(([refText, object]) => object.type !== 'function' && !object.builtin && !writtenObject(object) && !object.made && !gone?.has(Number(refText)))
    const places = new Map<number, number>()
    for (const ref of wanted) if (!places.has(ref)) places.set(ref, drawn.findIndex(([refText]) => Number(refText) === ref))
    // A long object draws its edges, a row that counts the others, and the rows the step works
    // with, each with a counting row more.
    const costOf = (ref: number, object: HeapObject) => {
        const rows = countRows(object)
        const middle = Math.min(MAX_NEEDED, (needed?.get(ref)?.size ?? 0) + 1)
        return (rows < MAX_SHOWN_ROWS ? rows : Math.min(rows, 2 * EDGE_ROWS + 1 + 2 * middle)) + OBJECT_HEAD
    }
    return pickObjects(drawn.map(([refText, object]) => costOf(Number(refText), object)), wanted.flatMap(ref => (places.get(ref) ?? -1) < 0 ? [] : [places.get(ref) as number]))
        .map(place => {
            if (typeof place !== 'number') return toGapCard(place)
            const [refText, object] = drawn[place]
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
                entries: toRows(ref, object, step, before, numbers, needed?.get(ref)),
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

// How many rows an object takes beside the main program at most, or 0 when it is not drawn there.
export const countRows = (object: HeapObject) => {
    if (object.type === 'function' || object.builtin || writtenObject(object) || object.made) return 0
    if (object.promise) return 1
    const rows = object.type === 'array' ? object.elements.length
        : object.type === 'object' && object.kind ? Object.keys(object.properties).filter(isEntryKey).length
            : listRowKeys(object).length
    return rows > MAX_ROWS ? MAX_SHOWN_ROWS : Math.max(1, rows)
}
