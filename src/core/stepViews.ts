import * as ESTree from 'estree'
import { ExecStep, Heap, HeapObject, JSValue, Scope } from '@/types/simulator'
import type { Call, RunTree } from '@/core/runTree'
import { findKeptScopes } from '@/core/reach'

// Turns the engine's steps into what the stage shows at each step:
// one layer per running part of the code (the main program, then one per function call),
// each with its code rewritten in place as parts get values, and its own memory.
// Every engine step gets one plain sentence.
//
// A run can have very many steps, so the views are not all built up front. The steps are read
// once, which is cheap, and the view of a step is built when it is asked for (createStepViews).

// What a value is, in JavaScript's own words. The stage draws every value by its type.
export type ValueType = 'number' | 'string' | 'boolean' | 'undefined' | 'null' | 'function' | 'object' | 'array'

// A value as the stage shows it: its text, its type and, for an object or an array, which one it is.
export type Shown = {
    text: string
    type: ValueType
    ref?: number
    // For a function that was written in a scope that has ended: the number of the memory it
    // keeps alive there (see MemoryCell.kept). The function can still use those variables.
    keeps?: number
}

// One variable. It is 'empty' until the program puts its first value in.
export type MemoryCell = {
    name: string
    value: string
    type: ValueType | 'empty'
    ref?: number
    keeps?: number
    changed: boolean
    read: boolean
    // the id of the scope the variable lives in
    scope: number
    // Set when that scope has ended and the variable lives on, because a function written
    // there can still use it (a closure). Kept scopes are numbered in the order they ended.
    kept?: number
}

// What stays of the memory of a call that is over, at one step: the variables of its scopes
// that a function could still use when they ended.
export type KeptMemory = {
    // every such variable as it is now. The ones still alive have `kept`.
    cells: MemoryCell[]
    // the names under which the program holds the functions that keep it alive, like 'counter'.
    // Empty when nothing can reach it any more.
    users: string[]
}

export type Sub = Shown & {
    range: [number, number]
}

export type LayerStatus = 'running' | 'waiting' | 'returning' | 'done'

export type Layer = {
    id: number
    depth: number
    scopeIndex: number
    title: string
    codeRange: [number, number]
    subs: Sub[]
    // Values inside a part that has a value of its own by now. They show again while that
    // outer value is still on its way.
    covered: Sub[]
    focus: [number, number] | null
    line: string
    lineRange: [number, number] | null
    memory: MemoryCell[]
    status: LayerStatus
    waitingFor?: string
    result?: Shown
    // Set on a call that is over while its memory lives on: who can still use it (KeptMemory.users).
    keptFor?: string[]
    // Set on a call of a function that was written in a call that is over: the ids of the calls
    // whose kept memory it can use.
    uses?: number[]
}

// A place on a layer that a value can fly from or to: a part of its code, the same part on the
// line it is waiting on ('summary'), one of its variables, or the answer it gives back ('result').
export type Anchor =
    | { layerId: number, place: 'code' | 'summary', range: [number, number] }
    // `scope` says which variable is meant when a layer has two of the same name: the id of its scope
    | { layerId: number, place: 'memory', name: string, scope?: number }
    | { layerId: number, place: 'result' }

export type FlightKind = 'read' | 'write' | 'argument' | 'answer'

// A value that visibly moves in this step: memory to code, code to memory, or between layers.
export type Flight = Shown & {
    kind: FlightKind
    from: Anchor
    to: Anchor
}

export type ObjectEntry = Shown & {
    key: string
    changed: boolean
}

export type HeapItem = {
    ref: number
    type: 'object' | 'array'
    entries: ObjectEntry[]
}

export type StepView = {
    index: number
    sentence: string
    layers: Layer[]
    leaving: Layer | null
    flights: Flight[]
    objects: HeapItem[]
    output: string[]
    // the memory that lives on of calls that are over, by the id of the call
    kept: Map<number, KeptMemory>
}

type RangedNode = ESTree.Node & { range: [number, number] }

type FrameState = {
    id: number
    title: string
    codeRange: [number, number]
    headerRange: [number, number] | null
    root: RangedNode | null
    subs: Map<string, Sub>
    status: LayerStatus
    waitingAt: [number, number] | null
    waitingFor?: string
    result?: string
    resultShown?: Shown
    resultRange?: [number, number]
    argRanges: [number, number][]
    // The built-in that called this function, like 'map': its answer goes back there, not into the code.
    calledBy?: string
}

type PendingCall = {
    title: string
    params: string[]
    args: string[]
    argRanges: [number, number][]
    codeRange: [number, number]
    headerRange: [number, number] | null
    callRange: [number, number]
    calledBy?: string
}

const COMPARISON_WORDS: Record<string, string> = {
    '<': 'less than',
    '<=': 'less than or equal to',
    '>': 'greater than',
    '>=': 'greater than or equal to',
    '===': 'equal to',
    '==': 'equal to',
    '!==': 'not equal to',
    '!=': 'not equal to',
}

const LINE_ROOTS = ['VariableDeclaration', 'ReturnStatement', 'ExpressionStatement', 'IfStatement', 'ThrowStatement', 'BreakStatement', 'ContinueStatement', 'ClassDeclaration']

// Statements whose line is only their head, like `while (n > 0)`: the code inside runs as lines of its own.
const HEADED = ['IfStatement', 'WhileStatement', 'DoWhileStatement', 'ForStatement', 'ForOfStatement', 'ForInStatement', 'SwitchStatement']

const LOOPS = ['WhileStatement', 'DoWhileStatement', 'ForStatement', 'ForOfStatement', 'ForInStatement']

// The parts of a statement's head, like the test of a while loop, each with the statement it belongs to.
// When the computer works on one of them again, that statement is the line it is on.
const findHeads = (program: ESTree.Node) => {
    const heads = new Map<ESTree.Node, ESTree.Node>()
    const visit = (node: unknown) => {
        if (!node || typeof node !== 'object') return
        if (Array.isArray(node)) {
            node.forEach(visit)
            return
        }
        const item = node as ESTree.Node
        if (typeof item.type !== 'string') return
        const parts: (ESTree.Node | null | undefined)[] = []
        if (item.type === 'WhileStatement' || item.type === 'DoWhileStatement') parts.push(item.test)
        if (item.type === 'ForStatement') parts.push(item.test, item.update)
        if (item.type === 'ForOfStatement' || item.type === 'ForInStatement') parts.push(item.right)
        if (item.type === 'SwitchStatement') parts.push(item.discriminant)
        parts.forEach(part => { if (part) heads.set(part, item) })
        for (const [key, value] of Object.entries(item)) {
            if (key !== 'parent' && key !== 'loc' && key !== 'range') visit(value)
        }
    }
    visit(program)
    return heads
}

const isTdz = (value: JSValue) => value.type === 'primitive' && value.value === 'not_initialized'

const squash = (text: string) => text.replace(/\s+/g, ' ').trim()

const rangeKey = (range: [number, number]) => `${range[0]}:${range[1]}`

const isInside = (inner: [number, number], outer: [number, number]) => inner[0] >= outer[0] && inner[1] <= outer[1]

export const formatValue = (value: JSValue | undefined, heap: Heap, depth = 0): string => {
    if (!value) return 'undefined'
    if (value.type === 'primitive') {
        const raw = value.value
        if (typeof raw === 'string') return JSON.stringify(raw)
        if (raw === null) return 'null'
        if (raw === undefined) return 'undefined'
        return String(raw)
    }
    const object = heap[value.ref]
    if (!object) return '…'
    if (object.type === 'function') return object.classNode ? 'class' : 'function'
    if (object.builtin) return object.builtin
    if (depth > 0) return object.type === 'array' ? '[…]' : '{…}'
    if (object.type === 'array') {
        return `[${object.elements.map(element => formatValue(element, heap, depth + 1)).join(', ')}]`
    }
    const entries = Object.entries(object.properties)
    if (entries.length === 0) return '{}'
    return `{ ${entries.map(([key, item]) => `${key}: ${formatValue(item, heap, depth + 1)}`).join(', ')} }`
}

// A printed line: texts as they are, other values as they look in code.
const formatPrint = (values: JSValue[], heap: Heap) => values
    .map(item => item.type === 'primitive' && typeof item.value === 'string' ? item.value : formatValue(item, heap))
    .join(' ')

// Short form for code and titles: objects and arrays are named, not spelled out
const formatShort = (value: JSValue | undefined, heap: Heap) => {
    if (value?.type === 'reference') {
        const object = heap[value.ref]
        if (object?.builtin && object.type !== 'function') return object.builtin
        if (object?.type === 'array') return 'array'
        if (object?.type === 'object') return 'object'
    }
    return formatValue(value, heap)
}

const isFunctionValue = (value: JSValue | undefined, heap: Heap) =>
    value?.type === 'reference' && heap[value.ref]?.type === 'function'

const isClassValue = (value: JSValue | undefined, heap: Heap) => {
    const object = value?.type === 'reference' ? heap[value.ref] : undefined
    return object?.type === 'function' && Boolean(object.classNode)
}

// Part of JavaScript itself, like console, Math or a class's prototype: not drawn as the program's own.
const isBuiltin = (value: JSValue | undefined, heap: Heap) =>
    value?.type === 'reference' && Boolean(heap[value.ref]?.builtin)

export const getValueType = (value: JSValue | undefined, heap: Heap): ValueType => {
    if (!value) return 'undefined'
    if (value.type === 'reference') {
        const object = heap[value.ref]
        if (object?.type === 'function') return 'function'
        return object?.type === 'array' ? 'array' : 'object'
    }
    const raw = value.value
    if (raw === null) return 'null'
    if (typeof raw === 'string') return 'string'
    if (typeof raw === 'boolean') return 'boolean'
    if (typeof raw === 'number' || typeof raw === 'bigint') return 'number'
    return 'undefined'
}

type Memory = ExecStep['memorySnapshot']

const isEmptyScope = (scope: Scope) => Object.keys(scope.variables).length === 0

// The numbers of the kept scopes that hold a variable, by scope id, in the order they ended.
type KeptNumbers = { get: (id: number) => number | undefined }

// The value as the stage shows it. Only objects and arrays keep their `ref`: it says which one it is.
// A function written in a scope that has ended carries the number of that kept memory.
const showValue = (value: JSValue | undefined, { heap, ended }: Memory, numbers: KeptNumbers): Shown => {
    const type = getValueType(value, heap)
    const shown: Shown = { text: formatShort(value, heap), type }
    if (value?.type !== 'reference') return shown
    const object = heap[value.ref]
    if (type !== 'function' && !isBuiltin(value, heap)) shown.ref = value.ref
    if (object?.type === 'function') {
        // The nearest scope around the function's code that has ended and holds a variable.
        let scope: Scope | undefined = ended[object.scopeId]
        while (scope && isEmptyScope(scope)) scope = scope.parentId === null ? undefined : ended[scope.parentId]
        if (scope) shown.keeps = numbers.get(scope.id)
    }
    return shown
}

const topOfMemval = (step: ExecStep) => {
    const memval = step.memorySnapshot.memval
    return memval[memval.length - 1]
}

const lineStart = (code: string, position: number) => code.lastIndexOf('\n', position - 1) + 1

const getRootRange = (code: string, root: RangedNode): [number, number] => {
    if (HEADED.includes(root.type)) {
        const statement = root as ESTree.Node
        let last: ESTree.Node | null | undefined = null
        if (statement.type === 'IfStatement' || statement.type === 'WhileStatement' || statement.type === 'DoWhileStatement') last = statement.test
        if (statement.type === 'ForStatement') last = statement.update ?? statement.test ?? statement.init
        if (statement.type === 'ForOfStatement' || statement.type === 'ForInStatement') last = statement.right
        if (statement.type === 'SwitchStatement') last = statement.discriminant
        const end = last ? (last as RangedNode).range[1] : root.range[0]
        const closeParen = code.indexOf(')', end)
        const stop = closeParen === -1 ? end : closeParen + 1
        // do { … } while (test): the head is at the end.
        if (statement.type === 'DoWhileStatement') return [code.lastIndexOf('while', end), stop]
        return [root.range[0], stop]
    }
    const [start, end] = root.range
    const newline = code.indexOf('\n', start)
    return [start, newline !== -1 && newline < end ? newline : end]
}

// The outermost parts of `range` that already have a value.
const outermostSubs = (subs: Iterable<Sub>, range: [number, number]) => {
    const inside = [...subs]
        .filter(sub => isInside(sub.range, range))
        .sort((a, b) => a.range[0] - b.range[0] || b.range[1] - a.range[1])
    const result: Sub[] = []
    let cursor = range[0]
    for (const sub of inside) {
        if (sub.range[0] < cursor) continue
        result.push(sub)
        cursor = sub.range[1]
    }
    return result
}

const renderWithSubs = (code: string, range: [number, number], subs: Iterable<Sub>) => {
    let text = ''
    let cursor = range[0]
    for (const sub of outermostSubs(subs, range)) {
        text += code.slice(cursor, sub.range[0]) + sub.text
        cursor = sub.range[1]
    }
    return squash(text + code.slice(cursor, range[1]))
}

// Groups the engine's scopes into one list per layer: block scopes belong to the layer around them.
const groupScopesByLayer = (scopes: Scope[]) => {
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

const findScopeIndexOf = (scopes: Scope[], name: string) => {
    for (let index = scopes.length - 1; index >= 0; index--) {
        if (Object.prototype.hasOwnProperty.call(scopes[index].variables, name)) return index
    }
    return -1
}

// The variables this step changes or makes, as `scope id:name`.
const getChangedCells = (step: ExecStep) => {
    const changed = new Set<string>()
    const change = step.memoryChange
    if (change.type === 'write_variable') changed.add(`${change.scopeId}:${change.variableName}`)
    if (change.type === 'declaration') {
        const { scopes } = step.memorySnapshot
        change.declarations.forEach(declaration => changed.add(`${scopes[declaration.scopeIndex]?.id}:${declaration.variableName}`))
    }
    return changed
}

const toCell = (name: string, value: JSValue, scope: number, memory: Memory, numbers: KeptNumbers, changed: boolean, read: boolean): MemoryCell => {
    if (isTdz(value)) return { name, value: '', type: 'empty', changed, read, scope }
    const { text, type, keeps } = showValue(value, memory, numbers)
    const ref = value.type === 'reference' && !isBuiltin(value, memory.heap) ? value.ref : undefined
    return { name, value: text, type, ref, keeps, changed, read, scope }
}

const collectObjects = (step: ExecStep, numbers: KeptNumbers): HeapItem[] => {
    const { heap } = step.memorySnapshot
    const change = step.memoryChange
    return Object.entries(heap)
        .filter(([, object]) => object.type !== 'function' && !object.builtin)
        .map(([refText, object]) => {
            const ref = Number(refText)
            const toEntry = (key: string, value: JSValue): ObjectEntry => ({
                key,
                ...showValue(value, step.memorySnapshot, numbers),
                changed: change.type === 'write_property' && change.ref === ref && String(change.property) === key,
            })
            if (object.type === 'array') {
                return { ref, type: 'array' as const, entries: object.elements.map((element, index) => toEntry(String(index), element)) }
            }
            return { ref, type: 'object' as const, entries: Object.entries(object.properties).map(([key, value]) => toEntry(key, value)) }
        })
}

const describeBinary = (operator: string, left: string, right: string, value: string) => {
    const comparison = COMPARISON_WORDS[operator]
    if (comparison) {
        return `Is ${left} ${comparison} ${right}? ${value === 'true' ? 'Yes' : 'No'}, so it is ${value}.`
    }
    return `${left} ${operator} ${right} is ${value}.`
}

// The key of a list of views is no more than this many steps before any step.
const KEYFRAME_GAP = 256
// A key costs more when many calls wait on each other, so then the keys stand further apart.
const KEYFRAME_GAP_PER_LAYER = 16
// How many views, and how many finished calls, are kept ready after they were asked for.
const KEPT_VIEWS = 128
const KEPT_CALLS = 4096

// What the reader knows after a step, and needs to read the next one.
type Reading = {
    frames: FrameState[]
    nextFrameId: number
    pendingCall: PendingCall | null
    // how many lines the program has printed
    printed: number
}

const copyReading = (reading: Reading): Reading => ({
    ...reading,
    frames: reading.frames.map(frame => ({ ...frame, subs: new Map(frame.subs) })),
})

// What one step does: in words, and as values that move.
type StepNote = {
    sentence: string
    flights: Flight[]
    leaving: Layer | null
    focusOverride: [number, number] | null
}

// How many objects stand beside the main program at some step, and how many rows they have together.
export type ShelfLoad = {
    objects: number
    rows: number
}

// The views of a run. The steps are read once when it is made. That gives what belongs to the
// whole run, like the tree of calls. The view of a single step is built when it is asked for.
export type StepViews = {
    // how many steps the run has
    length: number
    // the view of a step, or undefined when there is no such step
    at: (index: number) => StepView | undefined
    // every call of the run, under the call that made it
    tree: RunTree
    // a call as it looked at its last step
    lastOf: (id: number) => Layer | undefined
    // every type of value the program shows at some step, for the key on the stage
    types: Set<ValueType>
    // the deepest the engine's scopes are nested at any step
    maxScopeIndex: number
    // the objects at their fullest. Objects never go away, so there is one entry for each number
    // of objects the run ever had, with the most rows they had then.
    shelfLoads: ShelfLoad[]
}

// Keeps the last `size` things it was given, by number.
const createKeeper = <T>(size: number) => {
    const kept = new Map<number, T>()
    return {
        get: (key: number) => {
            const value = kept.get(key)
            if (value === undefined) return undefined
            // asked for again: it stays the longest
            kept.delete(key)
            kept.set(key, value)
            return value
        },
        set: (key: number, value: T) => {
            kept.set(key, value)
            if (kept.size > size) kept.delete(kept.keys().next().value as number)
        },
    }
}

// The id of the scope of the variable this step reads, or -1 when it reads none.
const getReadScope = (step: ExecStep) => {
    if (step.type !== 'evaluated' || step.node.type !== 'Identifier') return -1
    if (step.lookup) return step.lookup.scopeId
    const { scopes } = step.memorySnapshot
    return scopes[findScopeIndexOf(scopes, (step.node as ESTree.Identifier).name)]?.id ?? -1
}

const NO_KEPT = new Map<number, KeptMemory>()

// Up to three names in a sentence: `count`, `count and step`, `count, step and more`.
const listNames = (names: string[]) => {
    if (names.length <= 2) return names.join(' and ')
    return `${names.slice(0, 2).join(', ')} and more`
}

// How many rows an object takes beside the main program, or 0 when it is not drawn there.
const countRows = (object: HeapObject) => {
    if (object.type === 'function' || object.builtin) return 0
    return Math.max(1, object.type === 'array' ? object.elements.length : Object.keys(object.properties).length)
}

export const createStepViews = (steps: ExecStep[], code: string): StepViews => {
    const heads = steps.length ? findHeads(steps[0].node as ESTree.Node) : new Map<ESTree.Node, ESTree.Node>()
    // Each printed line, written as it was when printed: a later change to the object does not change it.
    const printed: string[] = []
    const types = new Set<ValueType>()
    // Set while the steps are read for the first time: the types of the values that show.
    let seen: Set<ValueType> | null = null

    // Every call of the run, filled in while the steps are read for the first time.
    const calls = new Map<number, Call>()
    // The scopes that ended and were kept: the call each belonged to, and their numbers in the
    // order they ended. Filled in while the steps are read for the first time.
    const owners = new Map<number, number>()
    const numbers = new Map<number, number>()

    // What is kept at a step, worked out once for all the steps that share the same memory.
    type Kept = {
        // the ended scopes a function can still reach
        alive: Set<number>
        // every ended scope, under the call it belonged to
        byOwner: Map<number, Scope[]>
        // for a call with a scope that is alive: the names under which the program holds the functions that use it
        users: Map<number, string[]>
    }
    const keptOf = new WeakMap<Memory, Kept | null>()
    const findKept = (memory: Memory): Kept | null => {
        const known = keptOf.get(memory)
        if (known !== undefined) return known
        const ids = Object.keys(memory.ended)
        let kept: Kept | null = null
        if (ids.length > 0) {
            const { ended, heap, scopes } = memory
            const alive = findKeptScopes(memory)
            const byOwner = new Map<number, Scope[]>()
            for (const id of ids) {
                const owner = owners.get(Number(id))
                if (owner === undefined) continue
                const list = byOwner.get(owner)
                if (list) list.push(ended[Number(id)])
                else byOwner.set(owner, [ended[Number(id)]])
            }
            // The functions that use a kept scope, each with the calls whose memory they keep.
            const keepers = new Map<number, Set<number>>()
            for (const refText of Object.keys(heap)) {
                const object = heap[Number(refText)]
                if (object.type !== 'function') continue
                let scope: Scope | undefined = ended[object.scopeId]
                while (scope) {
                    const owner = owners.get(scope.id)
                    if (owner !== undefined && alive.has(scope.id)) {
                        const kept = keepers.get(Number(refText))
                        if (kept) kept.add(owner)
                        else keepers.set(Number(refText), new Set([owner]))
                    }
                    scope = scope.parentId === null ? undefined : ended[scope.parentId]
                }
            }
            const users = new Map<number, string[]>()
            const note = (name: string, value: JSValue) => {
                const kept = value.type === 'reference' ? keepers.get(value.ref) : undefined
                kept?.forEach(owner => {
                    const names = users.get(owner)
                    if (!names) users.set(owner, [name])
                    else if (!names.includes(name)) names.push(name)
                })
            }
            if (keepers.size > 0) {
                for (const scope of scopes) for (const [name, variable] of Object.entries(scope.variables)) note(name, variable.value)
                for (const refText of Object.keys(heap)) {
                    const object = heap[Number(refText)]
                    if (object.type !== 'object' || object.builtin) continue
                    for (const [key, value] of Object.entries(object.properties)) note(key, value)
                }
            }
            kept = { alive, byOwner, users }
        }
        keptOf.set(memory, kept)
        return kept
    }

    const src = (node: ESTree.Node) => squash(code.slice((node as RangedNode).range[0], (node as RangedNode).range[1]))
    const nameOf = (frame: FrameState | undefined, atStart = false) => {
        if (!frame) return ''
        if (frame.id === 0) return atStart ? 'The main program' : 'the main program'
        return frame.title
    }
    const show = (value: JSValue | undefined, memory: Memory) => showValue(value, memory, numbers)
    // The variables of one scope, as memory shows them at a step.
    const toCells = (scope: Scope, step: ExecStep, changed: Set<string>, readScope: number, kept?: number): MemoryCell[] => {
        const readName = readScope === scope.id && step.node.type === 'Identifier' ? (step.node as ESTree.Identifier).name : null
        return Object.entries(scope.variables).map(([name, variable]) => {
            const cell = toCell(name, variable.value, scope.id, step.memorySnapshot, numbers, changed.has(`${scope.id}:${name}`), readName === name)
            return kept === undefined ? cell : { ...cell, kept }
        })
    }
    // The call whose memory holds a scope: one that runs, or the one that left the scope behind.
    const findOwner = (frames: FrameState[], step: ExecStep, scopeIndex: number, scopeId: number | undefined) => {
        if (scopeIndex < 0) return scopeId === undefined ? undefined : owners.get(scopeId)
        const layerIndex = groupScopesByLayer(step.memorySnapshot.scopes).findIndex(group => group.some(item => item.scopeIndex === scopeIndex))
        return frames[layerIndex]?.id
    }
    // Where a kept variable lives, for a sentence.
    const keptPlace = (owner: number, frames: FrameState[]) => {
        const running = frames.find(frame => frame.id === owner)
        if (running) return running === frames[frames.length - 1] ? 'the memory kept here' : `${nameOf(running)}'s kept memory`
        return `the memory kept from ${calls.get(owner)?.title ?? 'an earlier call'}`
    }
    const setSub = (frame: FrameState, range: [number, number], shown: Shown) => {
        frame.subs.set(rangeKey(range), { range, ...shown })
        seen?.add(shown.type)
    }

    const toLayer = (frame: FrameState, depth: number, isTop: boolean, step: ExecStep, groups: ReturnType<typeof groupScopesByLayer>, readScope: number, focusOverride: [number, number] | null): Layer => {
        const changed = getChangedCells(step)
        const memory: MemoryCell[] = []
        // First what the call keeps of blocks that have ended, then what it holds now.
        const kept = findKept(step.memorySnapshot)
        for (const scope of kept?.byOwner.get(frame.id) ?? []) {
            if (kept?.alive.has(scope.id)) memory.push(...toCells(scope, step, changed, readScope, numbers.get(scope.id)))
        }
        for (const { scope } of groups[depth] || []) memory.push(...toCells(scope, step, changed, readScope))
        const node = step.node as RangedNode
        const isFunctionBody = frame.headerRange !== null && ['push_scope', 'hoisting'].includes(step.type) && node.range[0] > frame.headerRange[1] && node.range[0] <= frame.headerRange[1] + 2
        let nodeFocus = node.range && isInside(node.range, frame.codeRange) && node.type !== 'Program' ? node.range : null
        if (isFunctionBody) nodeFocus = frame.headerRange
        if (nodeFocus && HEADED.includes(node.type)) nodeFocus = getRootRange(code, node)
        if (focusOverride) nodeFocus = focusOverride
        // The scopes around the function's code that have ended: their memory was kept for it.
        const { scopes, ended } = step.memorySnapshot
        const uses: number[] = []
        let around = groups[depth]?.[0]?.scope.parentId ?? null
        while (kept && around !== null) {
            const id: number = around
            const owner = ended[id] ? owners.get(id) : undefined
            if (owner !== undefined && owner !== frame.id && !uses.includes(owner)) uses.push(owner)
            around = (ended[id] ?? scopes.find(scope => scope.id === id))?.parentId ?? null
        }
        const subs = outermostSubs(frame.subs.values(), frame.codeRange)
        return {
            ...(uses.length > 0 ? { uses } : null),
            id: frame.id,
            depth,
            scopeIndex: groups[depth]?.[0]?.scopeIndex ?? depth,
            title: frame.title,
            codeRange: frame.codeRange,
            subs,
            covered: [...frame.subs.values()].filter(sub => isInside(sub.range, frame.codeRange) && !subs.includes(sub)),
            focus: isTop ? nodeFocus : frame.waitingAt,
            line: frame.root ? renderWithSubs(code, getRootRange(code, frame.root), frame.subs.values()) : '',
            lineRange: frame.root ? getRootRange(code, frame.root) : null,
            memory,
            status: frame.status,
            waitingFor: frame.waitingFor,
            result: frame.resultShown,
        }
    }

    // Reads one step: moves `reading` on by it, and says what the step does. `before` is the
    // step before it. The card of a call that closes is only built when `wantsLeaving`.
    const read = (reading: Reading, step: ExecStep, before: ExecStep | undefined, wantsLeaving: boolean): StepNote => {
        const frames = reading.frames
        const top = () => frames[frames.length - 1]
        const node = step.node as RangedNode
        const memory = step.memorySnapshot
        const heap = memory.heap
        const value = topOfMemval(step)
        const valueText = formatValue(value, heap)
        let frame = top()
        let sentence = ''
        let leaving: Layer | null = null
        let focusOverride: [number, number] | null = null
        const flights: Flight[] = []

        switch (step.type) {
            case 'script_execution': {
                frames.push({
                    id: reading.nextFrameId++,
                    title: 'Main program',
                    codeRange: [0, code.trimEnd().length],
                    headerRange: null,
                    root: null,
                    subs: new Map(),
                    status: 'running',
                    waitingAt: null,
                    argRanges: [],
                })
                sentence = 'The computer is ready to run this code, one small step at a time.'
                break
            }

            case 'push_scope': {
                const change = step.memoryChange
                if (change.type !== 'push_scope') break
                if (change.kind === 'program') {
                    sentence = 'The main program gets the first card, with its own memory.'
                } else if (change.kind === 'function' && reading.pendingCall) {
                    const call: PendingCall = reading.pendingCall
                    reading.pendingCall = null
                    const caller = frame
                    caller.status = 'waiting'
                    caller.waitingAt = call.callRange
                    caller.waitingFor = call.title
                    frames.push({
                        id: reading.nextFrameId++,
                        title: call.title,
                        codeRange: call.codeRange,
                        headerRange: call.headerRange,
                        root: null,
                        subs: new Map(),
                        status: 'running',
                        waitingAt: null,
                        argRanges: call.argRanges,
                        calledBy: call.calledBy,
                    })
                    frame = top()
                    sentence = `A new card opens for ${call.title}. ${nameOf(caller, true)} waits for its answer.`
                } else if (change.kind === 'loop') {
                    sentence = 'Start the loop.'
                } else if (change.kind === 'catch') {
                    sentence = 'Go into the catch block.'
                } else if (node.type === 'ClassBody') {
                    sentence = 'Set up the fields of the new object.'
                } else {
                    sentence = 'Go inside the { } block.'
                }
                break
            }

            case 'hoisting': {
                if (step.memoryChange.type !== 'declaration') break
                const declarations = step.memoryChange.declarations
                const names = declarations.map(declaration => declaration.variableName)

                if (node.type === 'Program') {
                    const functions = declarations.filter(d => d.declarationType === 'function').map(d => d.variableName)
                    const variables = declarations.filter(d => d.declarationType !== 'function').map(d => d.variableName)
                    const parts = ['First, the computer reads all the code.']
                    if (functions.length) parts.push(`It saves the function ${functions.join(', ')} in memory.`)
                    if (variables.length) parts.push(`It makes room for ${variables.join(', ')}, empty for now.`)
                    if (!functions.length && !variables.length) parts.push('There is nothing to set up yet.')
                    sentence = parts.join(' ')
                    // Each function goes from where it is written into memory, under its name.
                    for (const statement of (node as unknown as ESTree.Program).body) {
                        if (statement.type !== 'FunctionDeclaration' || !statement.id || !functions.includes(statement.id.name)) continue
                        const start = (statement as RangedNode).range[0]
                        flights.push({
                            kind: 'write',
                            text: 'function',
                            type: 'function',
                            from: { layerId: frame.id, place: 'code', range: [start, (statement.body as RangedNode).range[0] - 1] },
                            to: { layerId: frame.id, place: 'memory', name: statement.id.name },
                        })
                    }
                    break
                }

                const params = declarations.filter(d => d.declarationType === 'param')
                if (params.length) {
                    const inputs = params.map(d => `${d.variableName} = ${formatValue(d.initialValue, heap)}`).join(' and ')
                    sentence = `${frame.title} gets its own memory: ${inputs}.`
                    const caller = frames[frames.length - 2]
                    params.forEach((param, position) => {
                        const from = frame.argRanges[position] ?? caller?.waitingAt
                        if (!caller || !from || isFunctionValue(param.initialValue, heap)) return
                        flights.push({
                            kind: 'argument',
                            ...show(param.initialValue, memory),
                            from: { layerId: caller.id, place: 'summary', range: from },
                            to: { layerId: frame.id, place: 'memory', name: param.variableName, scope: memory.scopes[param.scopeIndex]?.id },
                        })
                    })
                } else if (names.length) {
                    sentence = `Make room for ${names.join(', ')} here.`
                } else {
                    sentence = 'Nothing new to remember here.'
                }
                break
            }

            case 'function_call': {
                const memval = step.memorySnapshot.memval
                const fnRef = memval[memval.length - 1]
                const countValue = memval[memval.length - 2]
                const count = countValue?.type === 'primitive' && typeof countValue.value === 'number' ? countValue.value : 0
                const fnObject = fnRef?.type === 'reference' ? heap[fnRef.ref] : undefined
                const fnNode = fnObject?.type === 'function' ? fnObject.node as ESTree.Function & RangedNode : undefined
                const ownName = fnNode && 'id' in fnNode && fnNode.id ? fnNode.id.name : undefined
                const callNode = node as unknown as ESTree.CallExpression | ESTree.NewExpression
                const callee = callNode.callee
                const calledBy = step.calledBy
                const argNodes = callNode.arguments as RangedNode[]
                let args = memval.slice(memval.length - 2 - count, memval.length - 2).map(item => formatShort(item, heap))
                let argRanges = argNodes.map(argument => argument.range)
                let name = ownName ?? 'function'
                if (calledBy) {
                    // A built-in like map calls the function once per item. Show only the values it takes.
                    const fnArgument = argNodes[calledBy === 'Array.from' ? 1 : 0] as ESTree.Node | undefined
                    if (!ownName && fnArgument?.type === 'Identifier') name = fnArgument.name
                    if (fnNode && !fnNode.params.some(param => param.type === 'RestElement')) args = args.slice(0, fnNode.params.length)
                    argRanges = []
                } else if (callNode.type === 'NewExpression') {
                    name = `new ${callee.type === 'Identifier' ? callee.name : src(callee)}`
                } else if (callee.type === 'Super') {
                    name = 'super'
                } else if (callee.type === 'Identifier') {
                    name = callee.name
                } else if (callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier') {
                    const method = callee.property.name
                    // greet.call(user, "hi") runs greet: the first value is `this`, not an input.
                    if ((method === 'call' || method === 'apply') && fnObject?.type === 'function' && !fnObject.native) {
                        name = src(callee.object)
                        argRanges = method === 'call' ? argRanges.slice(1) : []
                    } else {
                        name = method
                    }
                }
                const title = `${name}(${args.join(', ')})`

                reading.pendingCall = {
                    title,
                    params: fnNode ? fnNode.params.map(param => param.type === 'Identifier' ? param.name : src(param)) : [],
                    args,
                    argRanges,
                    codeRange: fnNode ? [calledBy ? fnNode.range[0] : lineStart(code, fnNode.range[0]), fnNode.range[1]] : [0, 0],
                    headerRange: fnNode ? [fnNode.range[0], (fnNode.body as RangedNode).range[0] - 1] : null,
                    callRange: node.range,
                    calledBy,
                }
                sentence = calledBy
                    ? `${calledBy} calls ${title}. ${nameOf(frame, true)} waits until ${calledBy} is done.`
                    : `Call ${title}. ${nameOf(frame, true)} pauses here and waits for the answer.`
                break
            }

            case 'pop_scope': {
                const change = step.memoryChange
                if (change.type !== 'pop_scope') break
                const closed = frame.title
                if (change.kind === 'function') {
                    const finished = frames[frames.length - 1]
                    const caller = frames[frames.length - 2]
                    // The card that closes, as the step before left it.
                    if (wantsLeaving && before) {
                        leaving = { ...toLayer(finished, frames.length - 1, true, before, groupScopesByLayer(before.memorySnapshot.scopes), getReadScope(before), null), status: 'returning', focus: null }
                        // What a function can still use stays alive when the card closes.
                        const kept = findKept(memory)
                        if (kept && leaving.memory.some(cell => kept.alive.has(cell.scope))) {
                            leaving.memory = leaving.memory.map(cell => kept.alive.has(cell.scope) ? { ...cell, kept: numbers.get(cell.scope) } : cell)
                            leaving.keptFor = kept.users.get(finished.id) ?? []
                        }
                    }
                    frames.pop()
                    focusOverride = caller.waitingAt
                    if (step.bubbleUp === 'return' && caller.waitingAt && !finished.calledBy) {
                        // The answer takes the place of the call right away.
                        setSub(caller, caller.waitingAt, show(value, memory))
                        if (finished.resultRange) {
                            flights.push({
                                kind: 'answer',
                                ...show(value, memory),
                                from: { layerId: finished.id, place: 'code', range: finished.resultRange },
                                to: { layerId: caller.id, place: 'code', range: caller.waitingAt },
                            })
                        }
                    }
                    caller.status = 'running'
                    caller.waitingAt = null
                    caller.waitingFor = undefined
                    frame = caller
                    if (finished.calledBy) {
                        sentence = `The ${finished.title} card is finished. Its answer, ${finished.result ?? valueText}, goes back to ${finished.calledBy}.`
                    } else {
                        sentence = step.bubbleUp === 'return'
                            ? `The ${finished.title} card is finished. Its answer, ${finished.result ?? valueText}, goes back to ${nameOf(caller)}.`
                            : `The ${finished.title} card is finished.`
                    }
                } else if (change.kind === 'loop') {
                    sentence = 'The loop is finished.'
                } else if (node.type === 'ClassBody') {
                    sentence = 'The fields are set.'
                } else {
                    sentence = step.bubbleUp === 'return' ? 'Leave the { } block, carrying the answer.' : 'Leave the { } block.'
                }
                // The scope that ends here stays alive when a function made in it can still be reached.
                const ended = before?.memorySnapshot.scopes[change.scopeIndex]
                const stays = ended ? memory.ended[ended.id] : undefined
                if (stays && !isEmptyScope(stays)) {
                    const names = Object.entries(stays.variables).filter(([, variable]) => !isFunctionValue(variable.value, heap)).map(([name]) => name)
                    const what = names.length > 0 ? listNames(names) : 'what is in it'
                    // Said in place of where the answer goes: the next step says that again.
                    sentence = change.kind === 'function'
                        ? `The ${closed} card is finished, but its memory stays alive: a function made here can still use ${what}.`
                        : `${sentence} The memory of this part stays alive: a function made here can still use ${what}.`
                }
                break
            }

            case 'executing': {
                const statement = node as ESTree.Statement
                if (LINE_ROOTS.includes(statement.type) || HEADED.includes(statement.type)) {
                    frame.root = node
                    frame.subs.clear()
                }
                if (statement.type === 'VariableDeclaration') {
                    const declarator = statement.declarations[0]
                    const name = declarator?.id.type === 'Identifier' ? declarator.id.name : 'a variable'
                    sentence = declarator?.init ? `Next: put the value of ${src(declarator.init)} in ${name}.` : `Next: create ${name}.`
                } else if (statement.type === 'IfStatement') {
                    sentence = `Next: check the if. Is ${src(statement.test)}?`
                } else if (statement.type === 'ReturnStatement') {
                    sentence = statement.argument ? `Next: give back ${src(statement.argument)}.` : 'Next: stop and give back nothing.'
                } else if (statement.type === 'ExpressionStatement') {
                    sentence = `Next: run ${src(statement.expression)}.`
                } else if (statement.type === 'ForStatement') {
                    sentence = statement.test ? `Next: a for loop. It repeats while ${src(statement.test)}.` : 'Next: a for loop.'
                } else if (statement.type === 'WhileStatement') {
                    sentence = `Next: a while loop. It repeats while ${src(statement.test)}.`
                } else if (statement.type === 'DoWhileStatement') {
                    sentence = `Next: a do-while loop. It runs once, then repeats while ${src(statement.test)}.`
                } else if (statement.type === 'ForOfStatement') {
                    sentence = `Next: go through each item of ${src(statement.right)}, one at a time.`
                } else if (statement.type === 'ForInStatement') {
                    sentence = `Next: go through each property name of ${src(statement.right)}, one at a time.`
                } else if (statement.type === 'SwitchStatement') {
                    sentence = `Next: find the case that matches ${src(statement.discriminant)}.`
                } else if (statement.type === 'BreakStatement') {
                    sentence = statement.label ? `Next: jump out of ${statement.label.name}.` : 'Next: jump out of the loop (or switch).'
                } else if (statement.type === 'ContinueStatement') {
                    sentence = 'Next: skip the rest of this round of the loop.'
                } else if (statement.type === 'ThrowStatement') {
                    sentence = `Next: throw ${src(statement.argument)} as an error.`
                } else if (statement.type === 'TryStatement') {
                    sentence = 'Next: try the code inside try.'
                } else if (statement.type === 'ClassDeclaration') {
                    sentence = `Next: make the class ${statement.id?.name ?? ''}.`
                } else if ((statement as ESTree.Node).type === 'PropertyDefinition') {
                    const field = statement as unknown as ESTree.PropertyDefinition
                    sentence = `Next: give the new object its field ${src(field.key)}.`
                } else {
                    sentence = `Next: ${squash(code.slice(...getRootRange(code, node)))}.`
                }
                break
            }

            case 'evaluating': {
                const expression = node as ESTree.Expression
                // Back to the head of a loop: its test is the line the computer is on now.
                const head = heads.get(step.node as ESTree.Node)
                if (head && frame.root !== head) {
                    frame.root = head as RangedNode
                    frame.subs.clear()
                }
                if (expression.type === 'Identifier') {
                    sentence = `Look up ${expression.name} in memory.`
                } else if (expression.type === 'Literal') {
                    sentence = `Read the value ${src(expression)}.`
                } else if (expression.type === 'CallExpression') {
                    sentence = `Get ready to call ${src(expression.callee)}.`
                } else {
                    sentence = `Work out ${renderWithSubs(code, node.range, frame.subs.values())}.`
                }
                break
            }

            case 'evaluated': {
                const expression = node as ESTree.Expression
                // A call already shows its answer, put there when its layer closed.
                if (expression.type === 'CallExpression') frame.subs.delete(rangeKey(node.range))
                const before = renderWithSubs(code, node.range, frame.subs.values())
                const isFunction = isFunctionValue(value, heap)
                const builtIn = isBuiltin(value, heap)
                const isPrint = step.nativeCall?.startsWith('console.')

                // Plain values stay as written. An assignment stays too: only its right side turns into a value.
                // console.log(…) stays too: what it prints goes to the screen, not into the code.
                const staysAsCode = expression.type === 'Literal' || expression.type === 'AssignmentExpression' || isPrint
                if (!staysAsCode && ((!isFunction && !builtIn) || expression.type === 'CallExpression' || expression.type === 'NewExpression')) {
                    setSub(frame, node.range, show(value, memory))
                }

                if (isPrint) {
                    const entry = step.consoleAdded?.[step.consoleAdded.length - 1]
                    const line = entry ? formatPrint(entry.values, heap) : ''
                    sentence = line ? `Print ${line} on the screen.` : 'Print an empty line on the screen.'
                } else if (step.nativeCall) {
                    sentence = `${before} is ${valueText}.`
                } else if (builtIn) {
                    const what = isFunction ? 'a function built into JavaScript' : 'built into JavaScript'
                    sentence = `${src(expression)} is ${what}.`
                } else if (expression.type === 'ClassExpression') {
                    sentence = 'The class is ready.'
                } else if (expression.type === 'Identifier') {
                    const scopes = step.memorySnapshot.scopes
                    const scopeIndex = step.lookup ? step.lookup.scopeIndex : findScopeIndexOf(scopes, expression.name)
                    const scopeId = step.lookup ? step.lookup.scopeId : scopes[scopeIndex]?.id
                    const ownerId = findOwner(frames, step, scopeIndex, scopeId)
                    const owner = frames.find(item => item.id === ownerId)
                    let where = owner && owner !== frame ? `, found in ${nameOf(owner)}'s memory` : ''
                    if (scopeIndex < 0 && ownerId !== undefined) where = `, found in ${keptPlace(ownerId, frames)}`
                    if (ownerId !== undefined && !isFunction) {
                        flights.push({
                            kind: 'read',
                            ...show(value, memory),
                            from: { layerId: ownerId, place: 'memory', name: expression.name, scope: scopeId },
                            to: { layerId: frame.id, place: 'code', range: node.range },
                        })
                    }
                    const kind = isClassValue(value, heap) ? 'class' : 'function'
                    sentence = isFunction
                        ? `${expression.name} is a ${kind}${where || ' in memory'}.`
                        : `${expression.name} is ${valueText}${where}.`
                } else if (expression.type === 'Literal') {
                    sentence = `It is ${valueText}.`
                } else if (expression.type === 'BinaryExpression') {
                    const left = renderWithSubs(code, (expression.left as RangedNode).range, frame.subs.values())
                    const right = renderWithSubs(code, (expression.right as RangedNode).range, frame.subs.values())
                    const root = frame.root
                    const isIfTest = root?.type === 'IfStatement' && rangeKey((root.test as RangedNode).range) === rangeKey(node.range)
                    sentence = describeBinary(expression.operator, left, right, valueText)
                    if (isIfTest) sentence += valueText === 'true' ? ' Run the code inside the if.' : ' Skip the code inside the if.'
                } else if (expression.type === 'CallExpression') {
                    sentence = `Back in ${nameOf(frame)}: ${before} is replaced by its answer, ${valueText}.`
                } else if (expression.type === 'AssignmentExpression') {
                    sentence = `${src(expression.left)} now holds ${valueText}.`
                    const change = step.memoryChange
                    if (change.type === 'write_variable') {
                        const ownerId = findOwner(frames, step, change.scopeIndex, change.scopeId)
                        if (change.scopeIndex < 0 && ownerId !== undefined) sentence = `${src(expression.left)} now holds ${valueText}, in ${keptPlace(ownerId, frames)}.`
                        if (ownerId !== undefined && expression.operator === '=' && !isFunction) {
                            flights.push({
                                kind: 'write',
                                ...show(value, memory),
                                from: { layerId: frame.id, place: 'code', range: (expression.right as RangedNode).range },
                                to: { layerId: ownerId, place: 'memory', name: change.variableName, scope: change.scopeId },
                            })
                        }
                    }
                } else if (isFunction) {
                    sentence = `${before} is a function.`
                } else {
                    sentence = `${before} is ${valueText}.`
                }
                break
            }

            case 'executed': {
                const statement = node as ESTree.Statement
                if (statement.type === 'ReturnStatement' && step.bubbleUp === 'return') {
                    frame.status = 'returning'
                    frame.result = valueText
                    frame.resultShown = show(value, memory)
                    seen?.add(frame.resultShown.type)
                    frame.resultRange = statement.argument ? (statement.argument as RangedNode).range : undefined
                    sentence = frame.id === 0 ? `Give back ${valueText}.` : `${frame.title} is done. It gives back ${valueText}.`
                    if (frame.resultRange && frame.id !== 0) {
                        flights.push({
                            kind: 'answer',
                            ...show(value, memory),
                            from: { layerId: frame.id, place: 'code', range: frame.resultRange },
                            to: { layerId: frame.id, place: 'result' },
                        })
                    }
                } else if (statement.type === 'VariableDeclaration' && step.memoryChange.type === 'write_variable') {
                    const { variableName, value: written, scopeIndex, scopeId } = step.memoryChange
                    sentence = `${variableName} now holds ${formatValue(written, heap)}.`
                    const declarator = statement.declarations.find(item => item.id.type === 'Identifier' && item.id.name === variableName)
                    const ownerId = findOwner(frames, step, scopeIndex, scopeId)
                    if (declarator?.init && ownerId !== undefined && !isFunctionValue(written, heap)) {
                        flights.push({
                            kind: 'write',
                            ...show(written, memory),
                            from: { layerId: frame.id, place: 'code', range: (declarator.init as RangedNode).range },
                            to: { layerId: ownerId, place: 'memory', name: variableName, scope: scopeId },
                        })
                    }
                } else if (statement.type === 'ClassDeclaration') {
                    sentence = `The class ${statement.id?.name ?? ''} is ready.`
                } else if ((statement as ESTree.Node).type === 'PropertyDefinition' && step.memoryChange.type === 'write_property') {
                    sentence = `${String(step.memoryChange.property)} is set to ${formatValue(step.memoryChange.value, heap)}.`
                } else if (step.bubbleUp === 'throw') {
                    const change = step.memoryChange
                    const error = change.type === 'create_heap_object' ? change.value.properties : null
                    if (statement.type === 'ThrowStatement') {
                        sentence = 'The error is thrown. The code stops here and looks for a catch.'
                    } else if (error?.name?.type === 'primitive' && error.message?.type === 'primitive') {
                        sentence = `${error.name.value}: ${error.message.value} The code stops here.`
                    } else {
                        sentence = 'Something went wrong here, so this part of the code stops.'
                    }
                } else if (step.bubbleUp === 'break') {
                    sentence = 'Jump out now.'
                } else if (step.bubbleUp === 'continue') {
                    sentence = 'Skip to the next round of the loop.'
                } else if (LOOPS.includes(statement.type)) {
                    sentence = 'The loop is finished. Go to the next line.'
                } else if (statement.type === 'SwitchStatement') {
                    sentence = 'The switch is finished. Go to the next line.'
                } else if (statement.type === 'IfStatement') {
                    sentence = 'The if is finished. Go to the next line.'
                } else {
                    sentence = 'This line is done.'
                }
                break
            }

            case 'script_executed': {
                if (step.bubbleUp === 'throw') {
                    const entry = step.consoleAdded?.[step.consoleAdded.length - 1]
                    const text = entry?.values[0]?.type === 'primitive' ? String(entry.values[0].value).replace(/^Uncaught /, '') : 'an error'
                    sentence = `The program stopped: nothing caught the error ${text}.`
                    frames.forEach(item => { item.status = 'done' })
                    break
                }
                const globals = groupScopesByLayer(step.memorySnapshot.scopes)[0] || []
                const results = globals
                    .flatMap(({ scope }) => Object.entries(scope.variables))
                    .filter(([, variable]) => !isFunctionValue(variable.value, heap))
                    .map(([name, variable]) => `${name} is ${formatValue(variable.value, heap)}`)
                sentence = `Done! ${results.length ? results.join(', ') + '.' : 'The program has finished.'}`
                frames.forEach(item => { item.status = 'done' })
                break
            }
        }

        reading.printed += step.consoleAdded?.length ?? 0
        return { sentence, flights, leaving, focusOverride }
    }

    // The view of a step, from the reading right after that step.
    let output: string[] = []
    const lastKept = new Map<number, { text: string, memory: KeptMemory }>()
    const toView = (reading: Reading, step: ExecStep, note: StepNote): StepView => {
        const groups = groupScopesByLayer(step.memorySnapshot.scopes)
        const readScope = getReadScope(step)
        const last = reading.frames.length - 1
        // Steps between two prints show the very same lines.
        if (output.length !== reading.printed) output = printed.slice(0, reading.printed)
        const found = findKept(step.memorySnapshot)
        let kept = NO_KEPT
        if (found) {
            const changed = getChangedCells(step)
            const running = new Set(reading.frames.map(frame => frame.id))
            for (const [owner, scopes] of found.byOwner) {
                // A call that still runs shows what it keeps in its own memory.
                if (running.has(owner)) continue
                const memory: KeptMemory = {
                    cells: scopes.flatMap(scope => toCells(scope, step, changed, readScope, found.alive.has(scope.id) ? numbers.get(scope.id) : undefined)),
                    users: scopes.some(scope => found.alive.has(scope.id)) ? found.users.get(owner) ?? [] : [],
                }
                // The same memory as at the step before is the very same thing, so its card is not drawn again.
                const text = JSON.stringify(memory)
                const last = lastKept.get(owner)
                if (kept === NO_KEPT) kept = new Map()
                if (last?.text === text) kept.set(owner, last.memory)
                else {
                    lastKept.set(owner, { text, memory })
                    kept.set(owner, memory)
                }
            }
        }
        return {
            index: step.index,
            sentence: note.sentence,
            layers: reading.frames.map((frame, depth) => toLayer(frame, depth, depth === last, step, groups, readScope, depth === last ? note.focusOverride : null)),
            leaving: note.leaving,
            flights: note.flights,
            objects: collectObjects(step, numbers),
            output,
            kept,
        }
    }

    /* The first reading: what belongs to the whole run */

    const tree: RunTree = { rootId: null, calls }
    const shelfLoads: ShelfLoad[] = []
    // how many variables each call keeps in scopes that have ended
    const keptCells = new Map<number, number>()
    const keys: { index: number, reading: Reading }[] = []
    let maxScopeIndex = 0

    // The variables a scope holds, counted once: a snapshot shares a scope until it changes.
    const cellCounts = new WeakMap<Scope, number>()
    const countCells = (scope: Scope, heap: Heap) => {
        let count = cellCounts.get(scope)
        if (count === undefined) {
            const variables = Object.values(scope.variables)
            count = variables.length
            cellCounts.set(scope, count)
            for (const variable of variables) if (!isTdz(variable.value)) types.add(getValueType(variable.value, heap))
        }
        return count
    }
    // The same for the rows of an object.
    const rowCounts = new WeakMap<HeapObject, number>()
    const countObjectRows = (object: HeapObject, heap: Heap) => {
        let rows = rowCounts.get(object)
        if (rows === undefined) {
            rows = countRows(object)
            rowCounts.set(object, rows)
            if (rows > 0) {
                const values = object.type === 'array' ? object.elements : Object.values(object.properties)
                for (const value of values) types.add(getValueType(value, heap))
            }
        }
        return rows
    }

    const reading: Reading = { frames: [], nextFrameId: 0, pendingCall: null, printed: 0 }
    seen = types
    for (const step of steps) {
        const before = steps[step.index - 1]
        const lastKey = keys[keys.length - 1]
        if (!lastKey || step.index - lastKey.index >= Math.max(KEYFRAME_GAP, reading.frames.length * KEYFRAME_GAP_PER_LAYER)) {
            keys.push({ index: step.index, reading: copyReading(reading) })
        }

        const depthBefore = reading.frames.length
        const closing = reading.frames[depthBefore - 1]
        const { scopes, heap, ended } = step.memorySnapshot

        // A scope ended and is kept: it belongs to the call that ran until now, which may need
        // more room for it.
        if (before && ended !== before.memorySnapshot.ended && closing) {
            for (const id in ended) {
                if (owners.has(Number(id))) continue
                owners.set(Number(id), closing.id)
                if (!isEmptyScope(ended[id])) numbers.set(Number(id), numbers.size)
                keptCells.set(closing.id, (keptCells.get(closing.id) ?? 0) + Object.keys(ended[id].variables).length)
            }
        }

        const note = read(reading, step, before, false)
        const { frames } = reading
        note.flights.forEach(flight => types.add(flight.type))
        for (const entry of step.consoleAdded ?? []) printed.push(formatPrint(entry.values, heap))
        if (step.scopeIndex > maxScopeIndex) maxScopeIndex = step.scopeIndex

        // A call opened or closed.
        if (frames.length > depthBefore) {
            const frame = frames[frames.length - 1]
            const parent = frames[frames.length - 2]
            const depth = frames.length - 1
            calls.set(frame.id, {
                id: frame.id,
                parentId: parent?.id ?? null,
                site: parent?.waitingAt ?? null,
                title: frame.title,
                depth,
                scopeIndex: groupScopesByLayer(scopes)[depth]?.[0]?.scopeIndex ?? depth,
                codeRange: frame.codeRange,
                firstStep: step.index,
                lastStep: step.index,
                cellCount: 0,
                children: [],
            })
            if (parent) calls.get(parent.id)?.children.push(frame.id)
            else if (tree.rootId === null) tree.rootId = frame.id
        } else if (frames.length < depthBefore) {
            const call = calls.get(closing.id)
            if (call) {
                call.lastStep = step.index - 1
                call.result = closing.resultShown
                call.cellCount = Math.max(call.cellCount, keptCells.get(call.id) ?? 0)
            }
        }

        // The most variables each call ever holds. Block scopes belong to the call around them.
        if (!before || scopes !== before.memorySnapshot.scopes || frames.length !== depthBefore) {
            let depth = -1
            let count = 0
            const keep = () => {
                const call = depth >= 0 && frames[depth] ? calls.get(frames[depth].id) : undefined
                if (!call) return
                const all = count + (keptCells.get(call.id) ?? 0)
                if (all > call.cellCount) call.cellCount = all
            }
            for (const scope of scopes) {
                if (scope.type !== 'block' || depth < 0) {
                    keep()
                    depth++
                    count = 0
                }
                count += countCells(scope, heap)
            }
            keep()
        }

        // The objects at their fullest.
        if (!before || heap !== before.memorySnapshot.heap) {
            let objects = 0
            let rows = 0
            for (const ref of Object.keys(heap)) {
                const objectRows = countObjectRows(heap[Number(ref)], heap)
                if (objectRows === 0) continue
                objects++
                rows += objectRows
            }
            const last = shelfLoads[shelfLoads.length - 1]
            if (last && last.objects === objects) last.rows = Math.max(last.rows, rows)
            else if (objects > 0) shelfLoads.push({ objects, rows })
        }
    }
    seen = null
    // What is still open at the end ran until the last step.
    for (const frame of reading.frames) {
        const call = calls.get(frame.id)
        if (!call) continue
        call.lastStep = steps.length - 1
        call.result = frame.resultShown
    }

    /* The view of one step */

    const views = createKeeper<StepView>(KEPT_VIEWS)
    const lasts = createKeeper<Layer>(KEPT_CALLS)
    // Where the last view left off: the reading before the step `index`. The view of the next
    // step is one step away from it.
    let cursor: { index: number, reading: Reading } | null = null

    const findKey = (index: number) => {
        let low = 0
        let high = keys.length - 1
        while (low < high) {
            const middle = Math.ceil((low + high) / 2)
            if (keys[middle].index <= index) low = middle
            else high = middle - 1
        }
        return keys[low]
    }

    // The reading before the step `index`: from the nearest key before it, read on to there.
    const readUpTo = (index: number, from: { index: number, reading: Reading }) => {
        for (let position = from.index; position < index; position++) read(from.reading, steps[position], steps[position - 1], false)
        return from.reading
    }

    const at = (index: number): StepView | undefined => {
        if (!Number.isInteger(index) || index < 0 || index >= steps.length) return undefined
        const kept = views.get(index)
        if (kept) return kept
        const key = findKey(index)
        const start = cursor && cursor.index <= index && cursor.index >= key.index ? cursor : { index: key.index, reading: copyReading(key.reading) }
        const state = readUpTo(index, start)
        const note = read(state, steps[index], steps[index - 1], true)
        const view = toView(state, steps[index], note)
        cursor = { index: index + 1, reading: state }
        views.set(index, view)
        return view
    }

    const lastOf = (id: number): Layer | undefined => {
        const call = calls.get(id)
        if (!call) return undefined
        const kept = lasts.get(id)
        if (kept) return kept
        const step = steps[call.lastStep]
        const key = findKey(call.lastStep)
        const state = readUpTo(call.lastStep, { index: key.index, reading: copyReading(key.reading) })
        const note = read(state, step, steps[call.lastStep - 1], false)
        const depth = state.frames.findIndex(frame => frame.id === id)
        if (depth < 0) return undefined
        const isTop = depth === state.frames.length - 1
        const layer = toLayer(state.frames[depth], depth, isTop, step, groupScopesByLayer(step.memorySnapshot.scopes), getReadScope(step), isTop ? note.focusOverride : null)
        lasts.set(id, layer)
        return layer
    }

    return { length: steps.length, at, tree, lastOf, types, maxScopeIndex, shelfLoads }
}

// A run with no steps.
export const NO_STEP_VIEWS = createStepViews([], '')

// The view of every step, all at once. For short programs: a long one takes its views one at a
// time from createStepViews.
export const buildStepViews = (steps: ExecStep[], code: string): StepView[] => {
    const views = createStepViews(steps, code)
    return steps.map((_, index) => views.at(index) as StepView)
}
