import * as ESTree from 'estree'
import { ExecStep, Heap, JSValue, Scope } from '@/types/simulator'

// Turns the engine's steps into what the 3D stage shows at each step:
// one layer per running part of the code (the main program, then one per function call),
// each with its code rewritten in place as parts get values, and its own memory.
// Every engine step gets one plain sentence.

// What a value is, in JavaScript's own words. The stage draws every value by its type.
export type ValueType = 'number' | 'string' | 'boolean' | 'undefined' | 'null' | 'function' | 'object' | 'array'

// A value as the stage shows it: its text, its type and, for an object or an array, which one it is.
export type Shown = {
    text: string
    type: ValueType
    ref?: number
}

// One variable. It is 'empty' until the program puts its first value in.
export type MemoryCell = {
    name: string
    value: string
    type: ValueType | 'empty'
    ref?: number
    changed: boolean
    read: boolean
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
}

// A place on a layer that a value can fly from or to: a part of its code, the same part on the
// line it is waiting on ('summary'), one of its variables, or the answer it gives back ('result').
export type Anchor =
    | { layerId: number, place: 'code' | 'summary', range: [number, number] }
    | { layerId: number, place: 'memory', name: string }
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
}

type RangedNode = ESTree.Node & { range: [number, number] }

// Every type of value the program shows at some step, for the key on the stage.
export const collectTypes = (views: StepView[]) => {
    const types = new Set<ValueType>()
    for (const view of views) {
        view.flights.forEach(flight => types.add(flight.type))
        view.objects.forEach(object => object.entries.forEach(entry => types.add(entry.type)))
        for (const layer of view.layers) {
            layer.subs.forEach(sub => types.add(sub.type))
            layer.memory.forEach(cell => { if (cell.type !== 'empty') types.add(cell.type) })
            if (layer.result) types.add(layer.result.type)
        }
    }
    return types
}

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

// The value as the stage shows it. Only objects and arrays keep their `ref`: it says which one it is.
const show = (value: JSValue | undefined, heap: Heap): Shown => {
    const type = getValueType(value, heap)
    const ref = value?.type === 'reference' && type !== 'function' && !isBuiltin(value, heap) ? value.ref : undefined
    return { text: formatShort(value, heap), type, ref }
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

const getChangedCells = (step: ExecStep) => {
    const changed = new Set<string>()
    const change = step.memoryChange
    if (change.type === 'write_variable') changed.add(`${change.scopeIndex}:${change.variableName}`)
    if (change.type === 'declaration') {
        change.declarations.forEach(declaration => changed.add(`${declaration.scopeIndex}:${declaration.variableName}`))
    }
    return changed
}

const toCell = (name: string, value: JSValue, heap: Heap, changed: boolean, read: boolean): MemoryCell => {
    if (isTdz(value)) return { name, value: '', type: 'empty', changed, read }
    const { text, type } = show(value, heap)
    const ref = value.type === 'reference' && !isBuiltin(value, heap) ? value.ref : undefined
    return { name, value: text, type, ref, changed, read }
}

const collectObjects = (step: ExecStep): HeapItem[] => {
    const { heap } = step.memorySnapshot
    const change = step.memoryChange
    return Object.entries(heap)
        .filter(([, object]) => object.type !== 'function' && !object.builtin)
        .map(([refText, object]) => {
            const ref = Number(refText)
            const toEntry = (key: string, value: JSValue): ObjectEntry => ({
                key,
                ...show(value, heap),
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

export const buildStepViews = (steps: ExecStep[], code: string): StepView[] => {
    const views: StepView[] = []
    const frames: FrameState[] = []
    let nextFrameId = 0
    let pendingCall: PendingCall | null = null
    let previousLayers: Layer[] = []
    // Each printed line, written as it was when printed: a later change to the object does not change it.
    const printed: string[] = []
    const heads = steps.length ? findHeads(steps[0].node as ESTree.Node) : new Map<ESTree.Node, ESTree.Node>()

    const src = (node: ESTree.Node) => squash(code.slice((node as RangedNode).range[0], (node as RangedNode).range[1]))
    const top = () => frames[frames.length - 1]
    const nameOf = (frame: FrameState | undefined, atStart = false) => {
        if (!frame) return ''
        if (frame.id === 0) return atStart ? 'The main program' : 'the main program'
        return frame.title
    }

    const toLayer = (frame: FrameState, depth: number, step: ExecStep, groups: ReturnType<typeof groupScopesByLayer>, readScope: number, focusOverride: [number, number] | null): Layer => {
        const { heap } = step.memorySnapshot
        const changed = getChangedCells(step)
        const memory: MemoryCell[] = []
        for (const { scope, scopeIndex } of groups[depth] || []) {
            for (const [name, variable] of Object.entries(scope.variables)) {
                memory.push(toCell(name, variable.value, heap, changed.has(`${scopeIndex}:${name}`), readScope === scopeIndex && step.node.type === 'Identifier' && (step.node as ESTree.Identifier).name === name))
            }
        }
        const node = step.node as RangedNode
        const isTop = depth === frames.length - 1
        const isFunctionBody = frame.headerRange !== null && ['push_scope', 'hoisting'].includes(step.type) && node.range[0] > frame.headerRange[1] && node.range[0] <= frame.headerRange[1] + 2
        let nodeFocus = node.range && isInside(node.range, frame.codeRange) && node.type !== 'Program' ? node.range : null
        if (isFunctionBody) nodeFocus = frame.headerRange
        if (nodeFocus && HEADED.includes(node.type)) nodeFocus = getRootRange(code, node)
        if (focusOverride) nodeFocus = focusOverride
        const subs = outermostSubs(frame.subs.values(), frame.codeRange)
        return {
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

    for (const step of steps) {
        const node = step.node as RangedNode
        const heap = step.memorySnapshot.heap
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
                    id: nextFrameId++,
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
                } else if (change.kind === 'function' && pendingCall) {
                    const call: PendingCall = pendingCall
                    pendingCall = null
                    const caller = frame
                    caller.status = 'waiting'
                    caller.waitingAt = call.callRange
                    caller.waitingFor = call.title
                    frames.push({
                        id: nextFrameId++,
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
                            ...show(param.initialValue, heap),
                            from: { layerId: caller.id, place: 'summary', range: from },
                            to: { layerId: frame.id, place: 'memory', name: param.variableName },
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

                pendingCall = {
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
                if (change.kind === 'function') {
                    const finished = frames[frames.length - 1]
                    const caller = frames[frames.length - 2]
                    const lastSeen = previousLayers.find(layer => layer.id === finished.id)
                    leaving = lastSeen ? { ...lastSeen, status: 'returning', focus: null } : null
                    frames.pop()
                    focusOverride = caller.waitingAt
                    if (step.bubbleUp === 'return' && caller.waitingAt && !finished.calledBy) {
                        // The answer takes the place of the call right away.
                        caller.subs.set(rangeKey(caller.waitingAt), { range: caller.waitingAt, ...show(value, heap) })
                        if (finished.resultRange) {
                            flights.push({
                                kind: 'answer',
                                ...show(value, heap),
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
                    frame.subs.set(rangeKey(node.range), { range: node.range, ...show(value, heap) })
                }

                if (isPrint) {
                    const entry = step.consoleSnapshot[step.consoleSnapshot.length - 1]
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
                    const groups = groupScopesByLayer(scopes)
                    const scopeIndex = step.lookup ? step.lookup.scopeIndex : findScopeIndexOf(scopes, expression.name)
                    const layerIndex = groups.findIndex(group => group.some(item => item.scopeIndex === scopeIndex))
                    const owner = frames[layerIndex]
                    const where = owner && owner !== frame ? `, found in ${nameOf(owner)}'s memory` : ''
                    if (owner && !isFunction) {
                        flights.push({
                            kind: 'read',
                            ...show(value, heap),
                            from: { layerId: owner.id, place: 'memory', name: expression.name },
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
                    if (change.type === 'write_variable' && expression.operator === '=' && !isFunction) {
                        const layerIndex = groupScopesByLayer(step.memorySnapshot.scopes).findIndex(group => group.some(item => item.scopeIndex === change.scopeIndex))
                        const owner = frames[layerIndex]
                        if (owner) {
                            flights.push({
                                kind: 'write',
                                ...show(value, heap),
                                from: { layerId: frame.id, place: 'code', range: (expression.right as RangedNode).range },
                                to: { layerId: owner.id, place: 'memory', name: change.variableName },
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
                    frame.resultShown = show(value, heap)
                    frame.resultRange = statement.argument ? (statement.argument as RangedNode).range : undefined
                    sentence = frame.id === 0 ? `Give back ${valueText}.` : `${frame.title} is done. It gives back ${valueText}.`
                    if (frame.resultRange && frame.id !== 0) {
                        flights.push({
                            kind: 'answer',
                            ...show(value, heap),
                            from: { layerId: frame.id, place: 'code', range: frame.resultRange },
                            to: { layerId: frame.id, place: 'result' },
                        })
                    }
                } else if (statement.type === 'VariableDeclaration' && step.memoryChange.type === 'write_variable') {
                    const { variableName, value: written, scopeIndex } = step.memoryChange
                    sentence = `${variableName} now holds ${formatValue(written, heap)}.`
                    const declarator = statement.declarations.find(item => item.id.type === 'Identifier' && item.id.name === variableName)
                    const layerIndex = groupScopesByLayer(step.memorySnapshot.scopes).findIndex(group => group.some(item => item.scopeIndex === scopeIndex))
                    const owner = frames[layerIndex]
                    if (declarator?.init && owner && !isFunctionValue(written, heap)) {
                        flights.push({
                            kind: 'write',
                            ...show(written, heap),
                            from: { layerId: frame.id, place: 'code', range: (declarator.init as RangedNode).range },
                            to: { layerId: owner.id, place: 'memory', name: variableName },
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
                    const entry = step.consoleSnapshot[step.consoleSnapshot.length - 1]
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

        for (const entry of step.consoleSnapshot.slice(printed.length)) printed.push(formatPrint(entry.values, heap))

        const scopes = step.memorySnapshot.scopes
        const groups = groupScopesByLayer(scopes)
        const readScope = step.type === 'evaluated' && node.type === 'Identifier'
            ? step.lookup?.scopeIndex ?? findScopeIndexOf(scopes, (node as unknown as ESTree.Identifier).name)
            : -1

        const layers = frames.map((item, depth) =>
            toLayer(item, depth, step, groups, readScope, depth === frames.length - 1 ? focusOverride : null)
        )
        previousLayers = layers
        views.push({
            index: step.index,
            sentence,
            layers,
            leaving,
            flights,
            objects: collectObjects(step),
            output: [...printed],
        })
    }

    return views
}
