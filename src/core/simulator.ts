import * as ESTree from 'estree'
import {
    RunStop,
    JS_VALUE_UNDEFINED,
    JS_VALUE_HOLE,
    isHole,
    JS_VALUE_NAN,
    BUBBLE_UP_TYPE,
    SCOPE_KIND,
    DECLARATION_TYPE,
    HEAP_OBJECT_TYPE,
    ExecStep,
    JSValue,
    MemoryChange,
    HeapObject,
    Declaration,
    ScopeType,
    MemvalChange,
    BubbleUp,
    Scope,
    TraverseASTOptions,
    NodeHandlerMap,
    NodeHandler,
    DeclarationType,
    VariableValue,
    EXEC_STEP_TYPE,
    ExecStepType,
    ScopeKind,
    Memval,
    HeapRef,
    PrimitiveValue,
    JSValuePrimitive,
    JSValueReference,
    FunctionObject,
    ConsoleEntry,
    Heap,
    Run,
    PropertyFlags,
    CollectionKind,
    Paused,
    PausedKind,
    MAIN_PAUSE_ID,
    Resume,
    Pause,
    WaitPause,
    Wrapped,
} from "@/core/types"
import { execHandlers } from './execution'
import { declaresNames, hoistDeclarations, isModuleStatement, usesArguments } from './hoisting'
import { coerceHandlers } from './coercion'
import { noteHeapChanges } from './heapChanges'
import { BUILTIN_FUNCTIONS, BUILTIN_OBJECTS, COLLECTION_NAMES, CONSTRUCTORS, ERROR_TYPES, NATIVES } from './builtins'
import { findKeptScopes } from './reach'
import { ASYNC_ITERATOR_KEY, ASYNC_ITERATOR_METHOD, ENTRY_KEY, ENTRY_VALUE, ITERATOR_KEY, ITERATOR_METHOD, TO_STRING_TAG_KEY, WELL_KNOWN_KEYS, isSpecialKey, isSymbolKey, keyLabel, privateKey, symbolKey } from './keys'
import { EventLoop, callAsync, createEventLoop, describeQueues, runEventLoop, runMain } from './promises'
import { readRegExpProperty } from './regexp'
import { Iteration, NativeIterator, collectItems, openIteration } from './iteration'
import { startGenerator } from './generators'
import { type NativeAsyncIterator, startAsyncGenerator } from './asyncGenerators'
import { isHostOverflow } from './nativeCall'
import { neverEnds } from './stuck'

// Past this many steps the code most likely never stops, like a loop whose test stays true.
// A run this long also takes a few hundred megabytes: every step stays, to step back to.
export const MAX_STEPS = 1000000

// How much of memory the steps may keep, counted in values. A step keeps a copy of what
// changed in it, whole: a list of 5,000 items that gets one more item keeps 5,000 values again.
// So the cost grows with the size of the data times the number of changes, not with the steps.
export const MEMORY_BUDGET = 20000000

// How many calls can wait inside each other. One more is JavaScript's own error for a function
// that calls itself without end: "Maximum call stack size exceeded". Node stops near 10,000
// calls. Here every waiting call stays in the memory of every later step, so the stop comes sooner.
export const MAX_CALL_DEPTH = 1000

// How many times in a row a timer may set the next one: a setInterval that nothing clears, or
// a function that calls setTimeout on itself. In a browser such a program never ends. Here the
// run stops after this many rounds, so there is something to watch: a countdown from 100 fits.
export const MAX_TIMER_ROUNDS = 200

// How many rounds in a row a loop may go around with nothing changed: no variable, no object,
// nothing that waits. Its next round is then the same again, so it can never end. The run stops
// there with a few rounds to watch, long before the step limit.
export const MAX_SAME_ROUNDS = 100

// How many rounds a loop gets whose code shows that it can never end: its test reads names
// that nothing in the loop changes, or a counter that moves the wrong way (see stuck.ts).
// Something does change in each round, a sum or a printed line, so the rounds are not the
// same. Enough rounds to watch, and far fewer than the step limit allows.
export const MAX_STUCK_ROUNDS = 1000

// How many of those calls can be made by JavaScript itself and not by a call in the code: a
// callback of map, a getter, a constructor, a toString() that + asks for. Each of them does use
// the stack the simulator itself runs on, which holds 100 to 350 of them (see drive).
export const MAX_NESTED_RUNS = 64

// From this many calls inside each other on, a run that fills memory is told why.
const DEEP_CALLS = 100

// How many letters of a text weigh as much as one kept value.
const LETTERS_PER_VALUE = 16

export type Limits = {
    maxSteps: number
    memoryBudget: number
    maxCallDepth: number
    maxTimerRounds: number
    maxSameRounds: number
    maxStuckRounds: number
}

// One run of a loop, from its first round until it is left: see startRound.
export type LoopWatch = {
    // the rounds started so far
    rounds: number
    // how many of the last rounds started with memory as it was a round before
    same: number
    // memory at the start of the last round, and what happened out of its sight until then
    memory: ExecStep["memorySnapshot"] | null
    unseen: number
    // the step the loop began after, and the yields there had been by then
    since: number
    yields: number
}

// Thrown through the code that runs when the simulator stops the program in the middle (see
// stopRun). It is no Error, so nothing takes it for an error of the program or of a built-in.
const RUN_STOPPED = Symbol('run stopped')

const isSameVariable = (a: VariableValue | undefined, b: VariableValue | undefined) => a !== undefined && b !== undefined
    && a.declarationType === b.declarationType
    && (a.value.type === 'reference' ? b.value.type === 'reference' && a.value.ref === b.value.ref : b.value.type === 'primitive' && Object.is(a.value.value, b.value.value))

// Whether two scopes hold the same variables with the same values.
const isSameScope = (a: Scope, b: Scope) => {
    if (a === b) return true
    const names = Object.keys(a.variables)
    return names.length === Object.keys(b.variables).length && names.every(name => isSameVariable(a.variables[name], hasOwn(b.variables, name) ? b.variables[name] : undefined))
}

// Whether memory is the same at two moments: the same variables with the same values, and no
// object, kept scope, paused call or queue that changed in between. Snapshots share what did
// not change, so this looks at little.
const isSameMemory = (a: ExecStep["memorySnapshot"], b: ExecStep["memorySnapshot"]) => a === b || (
    a.heap === b.heap && a.ended === b.ended && a.paused === b.paused && a.queues === b.queues
    && a.scopes.length === b.scopes.length && a.scopes.every((scope, index) => isSameScope(scope, b.scopes[index]))
)

// The person in front of the program, for the boxes a browser shows: prompt and confirm ask
// them. Without one, every box is closed with OK: prompt gives the text it suggests, confirm true.
export type Host = {
    // the text typed in, or null for Cancel
    prompt?: (message: string, suggested: string) => string | null
    confirm?: (message: string) => boolean
}

// The built-in that makes the wrapper object of each kind of plain value.
const WRAPPER_NAMES: Record<string, string> = { string: 'String', number: 'Number', boolean: 'Boolean', symbol: 'Symbol', bigint: 'BigInt' }

// The longest array JavaScript knows, and the longest one the simulator keeps.
const MAX_LENGTH = 2 ** 32 - 1
const MAX_ARRAY_LENGTH = 100_000

// How many boxes one run asks the person: a loop that never ends would ask forever.
const MAX_QUESTIONS = 20

// The limit a run went over. A run that gets too long, or whose steps keep too much, is no
// such run: it is kept and ends with a step that says so (see stopRun). 'memory' is left for
// one array too big to make.
export type Limit = 'memory' | 'depth'

// A run that was stopped because it went over a limit. Nothing is wrong with the simulator or,
// often, with the code: the run is only too long or too big to show.
export class LimitError extends Error {
    limit: Limit
    // the line of the code the run was on when it was stopped, when that is known
    line: number | null

    constructor(limit: Limit, message: string, line: number | null = null) {
        super(message)
        this.name = 'LimitError'
        this.limit = limit
        this.line = line
    }
}

// Code the simulator cannot run: an import, or a part of JavaScript it does not know yet.
export class CannotRunError extends Error {
    // the line of the code that cannot run, when that is known
    line: number | null

    constructor(message: string, node?: ESTree.BaseNode) {
        super(message)
        this.name = 'CannotRunError'
        this.line = node?.loc?.start.line ?? null
    }
}

// How a message names a part of the code the simulator does not run, where the name of the
// part itself would say little.
const JSX_MESSAGE = 'This code has JSX: tags like <div> inside the code. JSX is not plain JavaScript, so the simulator cannot run it.'
const UNKNOWN_PARTS: Record<string, string> = {
    WithStatement: "This code uses with, which the simulator can't run. JavaScript itself forbids it in strict code.",
    JSXElement: JSX_MESSAGE,
    JSXFragment: JSX_MESSAGE,
}

// Stops the run at code the simulator does not run yet. `what` names it, like "async generators".
export const throwCannotRun = (node: ESTree.BaseNode, what: string = node.type): never => {
    throw new CannotRunError(UNKNOWN_PARTS[what] ?? `This code uses ${what}, which the simulator can't run yet.`, node)
}

// Thrown inside an expression like a?.b when a is null or undefined: the rest of it is skipped.
export const SHORT_CIRCUIT = 'short_circuit'

const BUBBLE_UPS: unknown[] = Object.values(BUBBLE_UP_TYPE)
const isBubbleUp = (value: unknown): value is BubbleUp => BUBBLE_UPS.includes(value)

const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key)

// Names JavaScript always knows, unless the code declares its own.
const GLOBAL_VALUES: Record<string, JSValue> = {
    undefined: JS_VALUE_UNDEFINED,
    NaN: JS_VALUE_NAN,
    Infinity: { type: 'primitive', value: Infinity },
}

// The name of the global object among the built-ins.
const GLOBAL_OBJECT = 'globalThis'

// The built-in methods whose name is a symbol, by the name the lists of methods give them.
const SYMBOL_METHODS = new Map([[ITERATOR_METHOD, ITERATOR_KEY], [ASYNC_ITERATOR_METHOD, ASYNC_ITERATOR_KEY]])

// The expressions that can be a line of their own and start with a step that only says they start.
const LINE_STARTS = ['CallExpression', 'AssignmentExpression', 'UpdateExpression']

// What a statement works out as a whole: the right side of `const total = a + b`, the value of
// a return or a throw, the test of an if. An await, a yield and a `? :` keep their first step:
// it says what they are about to do.
const VALUE_STARTS = [
    'BinaryExpression', 'LogicalExpression', 'UnaryExpression', 'CallExpression', 'NewExpression', 'ObjectExpression', 'ArrayExpression',
    'TemplateLiteral', 'TaggedTemplateExpression', 'MemberExpression',
]

// The expressions whose first step says more than that they start: why a call runs first, what
// an await or a yield is about to do. They keep that step as the first part of a line too.
const SAYS_ITS_START = ['CallExpression', 'NewExpression', 'TaggedTemplateExpression', 'AwaitExpression', 'YieldExpression']

// The ways to declare a variable that make it a property of the global object, in the main program.
const GLOBAL_KINDS: DeclarationType[] = [DECLARATION_TYPE.VAR, DECLARATION_TYPE.FUNCTION, DECLARATION_TYPE.GLOBAL]

const countKeys = (record: object) => Object.keys(record).length

// Values are never changed in place, so copying the containers that hold them is enough.
const copyScope = (scope: Scope): Scope => ({ ...scope, variables: { ...scope.variables } })

const copyHeapObject = (object: HeapObject): HeapObject => object.type === HEAP_OBJECT_TYPE.ARRAY
    ? { ...object, properties: { ...object.properties }, elements: [...object.elements] }
    : { ...object, properties: { ...object.properties } }

// Most steps change nothing in memory and move nothing on memval. They all share these.
const NO_MEMORY_CHANGE: MemoryChange = Object.freeze({ type: 'none' })
const NO_MEMVAL_CHANGES = Object.freeze([]) as unknown as MemvalChange[]

// Whether code is a value written out, like 5, 'hi', true, null or -1. Reading it takes no
// step: there is nothing to work out. A regular expression makes an object, so it does count.
export const isWrittenValue = (node: ESTree.Node): boolean => {
    if (node.type === 'Literal') return !('regex' in node && node.regex)
    if (node.type !== 'UnaryExpression' || node.operator !== '-' || node.argument.type !== 'Literal') return false
    return ['number', 'bigint'].includes(typeof node.argument.value)
}

export const primitive = (value: PrimitiveValue): JSValuePrimitive => ({ type: 'primitive', value })

// A built-in as a sentence names it when it calls a function: 'forEach', 'Object.values'.
const shortNative = (name: string) => name.includes('.prototype.') ? name.slice(name.lastIndexOf('.') + 1) : name

// A name for an expression in error messages, like real JavaScript: `user.name is not a function`.
export const describeNode = (node: ESTree.Node): string => {
    switch (node.type) {
        case 'Identifier': return node.name
        case 'ThisExpression': return 'this'
        case 'Literal': return node.raw ?? String(node.value)
        case 'MemberExpression': {
            const object = describeNode(node.object as ESTree.Expression)
            if (!node.computed && node.property.type === 'Identifier') return `${object}.${node.property.name}`
            return `${object}[${describeNode(node.property)}]`
        }
        case 'CallExpression': return `${describeNode(node.callee as ESTree.Expression)}(...)`
        case 'ChainExpression': return describeNode(node.expression)
        default: return '(intermediate value)'
    }
}

// A call that was taken off the stacks while it waits: see pauseCall.
export type PausedCall = {
    scopes: Scope[]
    memval: Memval[]
}

class Simulator {
    private ast: ESTree.Program
    readonly limits: Limits
    private steps: ExecStep[]
    // the scopes that are running now, the main program first: what the views show
    protected scopes: Scope[]
    // every scope by id, also the ones that have ended: a function keeps the scope it was written in
    private scopesById: Record<number, Scope>
    // the scopes that have ended while a function written in them could still be reached: that
    // function can still read and change their variables, so the views keep showing them
    protected ended: Record<number, Scope>
    private endedCount: number
    private endedChanged: boolean
    // the calls that have paused and can go on later, by their number: see addPauseStep
    protected paused: Record<number, Paused>
    private pausedScopes: Set<Scope>
    private pausedChanged: boolean
    // the scopes a function was written in, and the scopes around those
    private captured: Set<number>
    protected heap: Record<number, HeapObject>
    protected memval: Memval[]
    // where on memval the values of the call that runs now start, when that call can pause: see getMemvalOffset
    private memvalBase: number
    // memory as the last step saw it, and what has changed since: see createMemorySnapshot
    private snapshot: ExecStep["memorySnapshot"] | null
    private scopeCopies: WeakMap<Scope, Scope>
    private scopesChanged: boolean
    private changedRefs: Set<HeapRef>
    private memvalChanged: boolean
    // how many objects the last snapshot's heap holds itself, and how many values all the
    // snapshots keep together: see MEMORY_BUDGET
    private snapshotObjects: number
    private keptValues: number
    // the built-ins as they are before the program runs: every snapshot's heap starts from them
    private builtinHeap: Heap
    private lastScopeIndex: number
    private lastScopeId: number
    private lastRef: number
    private stepCounter: number
    // set once the simulator has stopped the program in the middle: no step comes after that
    private isStopped = false
    // Counts what changes out of sight of the memory snapshots: a random number, the clock, an
    // answer of the person, a call that pauses, an iterator that moves on. See startRound.
    unseen = 0
    // how many times a call has paused at a yield
    private yields = 0
    private stepMemoryChange: MemoryChange
    private stepMemvalChanges: MemvalChange[]
    // what the next step also tells the views
    private lineStart: ESTree.BaseNode | undefined
    // the expression that starts with a step wherever it stands: see traverseShown
    private loudStart: ESTree.BaseNode | undefined
    // how many steps there were when the one value of a line started without a step: see addEvaluatingStep
    private startedAt = -1
    private host: Host
    private questionsLeft: number
    // the program has an import or an export: it is a module, which is always strict
    private isModule = false
    private stepExtra: Pick<ExecStep, 'lookup' | 'timersStopped' | 'nativeCall' | 'calledBy' | 'calledAs' | 'consoleAdded' | 'accessor' | 'job' | 'settled' | 'loopWait'> | null
    private lastBuiltinRef: number
    // names JavaScript provides, like console and Math
    private globals: Record<string, JSValue>
    // the built-in prototypes by name, like 'Array.prototype'
    private prototypes: Record<string, HeapRef>
    // the function each running function scope belongs to, for `super`
    private scopeFunctions: Record<number, HeapRef>
    // The function a scope was opened for by a call, arrow functions too.
    private scopeCallees: Record<number, HeapRef>
    // the class whose code runs in a scope: there its #private names can be used
    private scopeClasses: Record<number, HeapRef>
    // Whether the program has a class expression with a name of its own: `const A = class B { … }`.
    hasNamedClassExpression = false
    // what `new` was used on, for the function scope of a call made with new: see new.target
    private scopeNewTargets: Record<number, HeapRef>
    private nextNewTarget: HeapRef | undefined
    // the constructors of classes that extend another and have not called super() yet, by scope
    private awaitingSuper: Set<number>
    // the built-in that runs now, and the call of it in the code: what it reads or calls happens there
    private nativeSite: { node: ESTree.Node, name: string } | null
    // The code an object is turned into a plain value for, like an operand of +, while that happens.
    private conversionSite: ESTree.Node | null
    // what the console remembers between calls: the groups that are open (console.group), the
    // counters by label (console.count) and when each stopwatch started (console.time)
    consoleState: { groups: number, counts: Map<string, number>, timers: Map<string, number> }
    // how many calls of the program's functions are running or waiting inside each other now
    private callDepth: number
    // how many runs (see drive) are inside each other on the simulator's own stack now
    private nestedRuns: number
    // the symbols used as the name of a property, and the key each one got
    private symbolKeys: Map<symbol, string>
    private symbolsByKey: Map<string, symbol>
    // the symbols made with Symbol.for(name), by name
    symbolRegistry: Map<string, symbol>
    private declarations: Declaration[]
    private execHandlers: NodeHandlerMap
    // the iterators JavaScript itself provides, by the ref of their object: see iteration.ts
    private iterators: Map<HeapRef, NativeIterator>
    private asyncIterators: Map<HeapRef, NativeAsyncIterator>
    // the value of the last throw, until a catch takes it
    thrownValue: JSValue
    // the label of the last break or continue, or null when it has none
    jumpLabel: string | null
    // what waits to run later: promise jobs and timers (see promises.ts)
    loop: EventLoop
    private queuesChanged: boolean

    /* Constructor */
    constructor(ast: ESTree.Program, limits: Partial<Limits> = {}, host: Host = {}) {
        if (!ast) {
            throw new Error("Invalid AST provided to Simulator constructor.")
        }

        this.ast = ast
        this.host = host
        this.questionsLeft = MAX_QUESTIONS
        this.limits = { maxSteps: MAX_STEPS, memoryBudget: MEMORY_BUDGET, maxCallDepth: MAX_CALL_DEPTH, maxTimerRounds: MAX_TIMER_ROUNDS, maxSameRounds: MAX_SAME_ROUNDS, maxStuckRounds: MAX_STUCK_ROUNDS, ...limits }
        this.steps = []
        this.scopes = []
        this.scopesById = {}
        this.ended = {}
        this.endedCount = 0
        this.endedChanged = false
        this.paused = {}
        this.pausedScopes = new Set()
        this.pausedChanged = false
        this.captured = new Set()
        this.heap = {}
        this.memval = []
        this.memvalBase = 0
        this.snapshot = null
        this.scopeCopies = new WeakMap()
        this.scopesChanged = false
        this.changedRefs = new Set()
        this.memvalChanged = false
        this.snapshotObjects = 0
        this.keptValues = 0
        this.builtinHeap = {}
        this.lastScopeIndex = -1
        this.lastScopeId = -1
        this.lastRef = -1
        this.stepCounter = 0
        this.stepMemoryChange = NO_MEMORY_CHANGE
        this.stepMemvalChanges = NO_MEMVAL_CHANGES
        this.stepExtra = null
        this.lastBuiltinRef = 0
        this.globals = {}
        this.prototypes = {}
        this.scopeFunctions = {}
        this.scopeCallees = {}
        this.scopeClasses = {}
        this.scopeNewTargets = {}
        this.nextNewTarget = undefined
        this.awaitingSuper = new Set()
        this.nativeSite = null
        this.conversionSite = null
        this.consoleState = { groups: 0, counts: new Map(), timers: new Map() }
        this.callDepth = 0
        this.nestedRuns = 0
        this.symbolKeys = new Map(WELL_KNOWN_KEYS)
        this.symbolsByKey = new Map([...WELL_KNOWN_KEYS].map(([symbol, key]) => [key, symbol]))
        this.symbolRegistry = new Map()
        this.declarations = []
        this.execHandlers = execHandlers
        this.iterators = new Map()
        this.asyncIterators = new Map()
        this.thrownValue = JS_VALUE_UNDEFINED
        this.jumpLabel = null
        this.loop = createEventLoop()
        this.queuesChanged = false
        this.installBuiltins()
    }

    /* Built-ins */
    // Makes console, Math, the prototypes of arrays and texts and the global functions, before
    // the first step. They live at negative refs, so the program's own objects start at 0.
    private installBuiltins() {
        const define = (object: HeapObject): HeapRef => {
            this.heap[--this.lastBuiltinRef] = object
            return this.lastBuiltinRef
        }
        const nativeFunction = (name: string): JSValueReference => {
            if (!NATIVES[name]) throw new Error(`Missing built-in ${name}`)
            const ref = define({ type: HEAP_OBJECT_TYPE.FUNCTION, node: null, scopeId: -1, strict: true, native: name, builtin: name, properties: {} })
            return { type: 'reference', ref }
        }
        const fill = (ref: HeapRef, owner: string, methods: string[] = [], values: Record<string, PrimitiveValue> = {}, getters: string[] = []) => {
            const object = this.heap[ref]
            const properties = object.properties
            for (const method of methods) properties[SYMBOL_METHODS.get(method) ?? method] = nativeFunction(`${owner}.${method}`)
            for (const [key, value] of Object.entries(values)) properties[key] = primitive(value)
            // A property that runs a built-in function when it is read, like the size of a Map.
            for (const key of getters) {
                const flags: PropertyFlags = { accessor: true, hidden: true, get: nativeFunction(`get ${owner}.${key}`).ref }
                if (NATIVES[`set ${owner}.${key}`]) flags.set = nativeFunction(`set ${owner}.${key}`).ref
                properties[key] = JS_VALUE_UNDEFINED
                object.flags = { ...object.flags, [key]: flags }
            }
        }

        for (const { name, methods, values, getters } of BUILTIN_OBJECTS) {
            const ref = define({ type: HEAP_OBJECT_TYPE.OBJECT, properties: {}, builtin: name })
            fill(ref, name, methods, values, getters)
            if (name.endsWith('.prototype')) this.prototypes[name] = ref
            else this.globals[name] = { type: 'reference', ref }
        }
        this.heap[this.prototypes['Object.prototype']].proto = null
        for (const type of ERROR_TYPES) {
            this.prototypes[`${type}.prototype`] = define({
                type: HEAP_OBJECT_TYPE.OBJECT,
                properties: { name: primitive(type), message: primitive('') },
                proto: this.prototypes['Error.prototype'],
                builtin: `${type}.prototype`,
            })
        }
        for (const { name, methods, values, prototype } of BUILTIN_FUNCTIONS) {
            const fn = nativeFunction(name)
            fill(fn.ref, name, methods, values)
            if (prototype) {
                this.heap[fn.ref].properties.prototype = { type: 'reference', ref: this.prototypes[prototype] }
                Object.assign(this.heap[this.prototypes[prototype]].properties, { constructor: fn })
            }
            this.globals[name] = fn
        }
        // A constructor kept in an object, like Intl.NumberFormat, and its prototype know each other too.
        for (const name in this.prototypes) {
            const [owner, key, rest] = name.split('.')
            const holder = rest === 'prototype' ? this.globals[owner] : undefined
            const maker = holder?.type === 'reference' ? this.heap[holder.ref].properties[key] : undefined
            if (maker?.type !== 'reference') continue
            this.heap[maker.ref].properties.prototype = { type: 'reference', ref: this.prototypes[name] }
            Object.assign(this.heap[this.prototypes[name]].properties, { constructor: maker })
        }
        for (const ref in this.heap) this.builtinHeap[ref] = copyHeapObject(this.heap[ref])
    }

    // A built-in prototype by its name, like 'Promise.prototype'.
    getPrototype(name: string): HeapRef {
        return this.prototypes[name]
    }

    // A function of JavaScript's own that is made while the program runs, like the resolve
    // function of a promise. `native` names what it runs.
    createNativeFunction(native: string): JSValueReference {
        this.heap[++this.lastRef] = { type: HEAP_OBJECT_TYPE.FUNCTION, node: null, scopeId: -1, strict: true, native, properties: {} }
        this.touchObject(this.lastRef)
        return { type: 'reference', ref: this.lastRef }
    }

    // A name JavaScript knows without the code declaring it.
    getGlobal(name: string): JSValue | undefined {
        return hasOwn(GLOBAL_VALUES, name) ? GLOBAL_VALUES[name] : hasOwn(this.globals, name) ? this.globals[name] : undefined
    }

    // The global object, globalThis: its properties are the names every part of the code knows.
    private getGlobalObject(): JSValueReference {
        return this.globals.globalThis as JSValueReference
    }

    // A property of the global object: a variable the main program made with var or function
    // (or without declaring it), or a name JavaScript always knows. let, const and class make
    // no property of it.
    private readGlobalName(name: string): JSValue | undefined {
        const variable = hasOwn(this.scopes[0].variables, name) ? this.scopes[0].variables[name] : undefined
        if (variable) return GLOBAL_KINDS.includes(variable.declarationType) ? variable.value : undefined
        return this.getGlobal(name)
    }

    // globalThis.name = value: the same as a variable of the main program made without let or const.
    private writeGlobalName(name: string, value: JSValue) {
        const scope = this.scopes[0]
        const variable = hasOwn(scope.variables, name) ? scope.variables[name] : undefined
        // A let or const of the same name hides the property, so the write is not seen: left out.
        if (variable && !GLOBAL_KINDS.includes(variable.declarationType)) return
        scope.variables[name] = { declarationType: variable?.declarationType ?? DECLARATION_TYPE.GLOBAL, value }
        this.touchScope(scope)
        this.stepMemoryChange = { type: "write_variable", scopeIndex: 0, scopeId: scope.id, variableName: name, value }
    }

    /* Run */
    run(): ExecStep[] {
        const program = this.ast
        // Code with an import or an export is a module, and a module is always strict.
        this.isModule = program.body.some(isModuleStatement)
        const strict = this.isModule || this.hasUseStrict(program.body)
        this.addScriptExecutionStep(program)
        let bubbleUp: BubbleUp | undefined
        try {
            runMain.call(this, program, this.runInScope(program, SCOPE_KIND.PROGRAM, null, () => {
                hoistDeclarations.call(this, program.body, { isFunctionScope: true, strict })
            }, function* () {
                yield* this.runStatements(program.body, { strict })
            }))
            // The main program is over, or waits at an await. What waits in the queues runs now.
            runEventLoop.call(this)
            if (this.loop.stoppedAfter !== null) this.noteExtra({ timersStopped: this.loop.stoppedAfter })
        } catch (error) {
            // No run is kept for these two, so the error says which line the run was on.
            const line = this.steps[this.steps.length - 1]?.node.loc?.start.line ?? null
            if (isHostOverflow(error)) {
                throw new LimitError('depth', 'This code calls functions inside other functions, deeper than the simulator can follow, so it was stopped. Is there a function that calls itself without end?', line)
            }
            if (error instanceof LimitError) error.line ??= line
            // The simulator stopped the program in the middle: the steps end there.
            if (error === RUN_STOPPED) return this.steps
            if (error !== BUBBLE_UP_TYPE.THROW) throw error
            // Nothing caught the error, so the program stops here and the console shows it.
            bubbleUp = error
            this.clearMemval(0)
            this.addConsoleOutput('error', [primitive(`Uncaught ${this.loop.inPromise ? '(in promise) ' : ''}${this.describeThrown(this.thrownValue)}`)])
        }
        this.addScriptExecutedStep(program, bubbleUp)
        return this.steps
    }

    /* Memory */
    // Memory as it is after a step. Most steps change little or nothing, so a snapshot shares
    // every part that is the same as in the step before: all of it, the list of scopes, a scope,
    // the ended scopes, the heap, an object, memval. Only what changed since then is copied. Whatever changes a
    // scope, an object or memval says so (touchScope, touchObject), or the snapshots go stale:
    // the tests check every snapshot against memory itself (tests/run.ts).
    createMemorySnapshot(): ExecStep["memorySnapshot"] {
        const last = this.snapshot
        const heapChanged = this.changedRefs.size > 0
        if (last && !this.scopesChanged && !this.endedChanged && !this.pausedChanged && !heapChanged && !this.memvalChanged && !this.queuesChanged) return last
        this.snapshot = {
            queues: last && !this.queuesChanged ? last.queues : describeQueues(this.loop),
            scopes: last && !this.scopesChanged ? last.scopes : this.scopes.map(scope => this.getScopeCopy(scope)),
            ended: last && !this.endedChanged ? last.ended : this.copyEndedScopes(),
            paused: last && !this.pausedChanged ? last.paused : this.copyPausedCalls(),
            heap: last && !heapChanged ? last.heap : this.copyChangedObjects(last?.heap),
            memval: last && !this.memvalChanged ? last.memval : [...this.memval],
        }
        if (this.snapshot.scopes !== last?.scopes) this.keptValues += this.scopes.length
        if (this.snapshot.memval !== last?.memval) this.keptValues += this.memval.length
        if (this.snapshot.ended !== last?.ended) this.keptValues += this.endedCount
        if (this.snapshot.queues !== last?.queues) this.keptValues += this.snapshot.queues.jobs.length + this.snapshot.queues.timers.length
        this.queuesChanged = false
        if (this.snapshot.paused !== last?.paused) this.keptValues += this.pausedScopes.size
        this.scopesChanged = false
        this.endedChanged = false
        this.pausedChanged = false
        this.changedRefs.clear()
        this.memvalChanged = false
        return this.snapshot
    }

    // The copy of a scope that the snapshots share for as long as the scope stays the same.
    private getScopeCopy(scope: Scope): Scope {
        let copy = this.scopeCopies.get(scope)
        if (!copy) {
            copy = copyScope(scope)
            this.scopeCopies.set(scope, copy)
            this.keptValues += countKeys(copy.variables)
        }
        return copy
    }

    private copyEndedScopes(): Record<number, Scope> {
        const ended: Record<number, Scope> = {}
        for (const id in this.ended) ended[id] = this.getScopeCopy(this.ended[id])
        return ended
    }

    private copyPausedCalls(): Record<number, Paused> {
        const paused: Record<number, Paused> = {}
        for (const id in this.paused) {
            const { kind, scopes, memval } = this.paused[id]
            paused[id] = { kind, scopes: scopes.map(scope => this.getScopeCopy(scope)), memval: [...memval] }
        }
        return paused
    }

    // A heap for a snapshot: the objects of the heap before it, with fresh copies of the ones that
    // changed. It holds the program's own objects, and the built-ins the program changed. The
    // other built-ins are behind it (its prototype), so heap[ref] finds them without a copy.
    private copyChangedObjects(last?: Heap): Heap {
        // A spread copies a big record much faster than Object.assign does onto Object.create.
        const heap: Heap = Object.setPrototypeOf({ ...last }, this.builtinHeap)
        for (const ref of this.changedRefs) {
            if (!hasOwn(heap, String(ref))) this.snapshotObjects++
            const copy = copyHeapObject(this.heap[ref])
            heap[ref] = copy
            this.keptValues += countKeys(copy.properties) + (copy.type === HEAP_OBJECT_TYPE.ARRAY ? copy.elements.length : 0)
        }
        this.keptValues += this.snapshotObjects
        noteHeapChanges(heap, last, this.changedRefs)
        return heap
    }

    // Says that the names or values of a scope changed.
    touchScope(scope: Scope) {
        this.scopeCopies.delete(scope)
        if (this.ended[scope.id] === scope) this.endedChanged = true
        else if (this.pausedScopes.has(scope)) this.pausedChanged = true
        else this.scopesChanged = true
    }

    // Says that an object was made or changed.
    touchObject(ref: HeapRef) {
        this.changedRefs.add(ref)
    }

    // Says that something joined or left a queue, or that the clock moved.
    touchQueues() {
        this.queuesChanged = true
    }

    /* Step */
    addStep(astNode: ESTree.BaseNode, type: ExecStepType, bubbleUp?: BubbleUp) {
        const { maxSteps, memoryBudget } = this.limits
        // Code that still runs on the way out of a stopped program, like a finally, makes no step.
        if (this.isStopped) throw RUN_STOPPED
        if (this.stepCounter >= maxSteps) this.stopRun({ reason: 'steps' })
        const memorySnapshot = this.createMemorySnapshot()
        // A text that is written is a new text, and the steps keep every one of them.
        const written = this.stepMemoryChange.type === 'write_variable' || this.stepMemoryChange.type === 'write_property' ? this.stepMemoryChange.value : undefined
        if (written?.type === 'primitive' && typeof written.value === 'string') this.keptValues += Math.floor(written.value.length / LETTERS_PER_VALUE)
        // Every call that waits stays in the memory of each later step, so deep calls fill it fast.
        if (this.keptValues > memoryBudget) this.stopRun({ reason: 'memory', ...(this.callDepth > DEEP_CALLS ? { calls: this.callDepth } : null) })
        const step: ExecStep = {
            index: this.stepCounter++,
            node: astNode,
            type,
            scopeIndex: this.lastScopeIndex,
            memorySnapshot,
            memoryChange: this.stepMemoryChange,
            memvalChanges: this.stepMemvalChanges,
            bubbleUp,
        }
        if (this.stepExtra) Object.assign(step, this.stepExtra)
        this.steps.push(step)
        this.stepMemoryChange = NO_MEMORY_CHANGE
        this.stepMemvalChanges = NO_MEMVAL_CHANGES
        this.stepExtra = null
    }

    // Stops the program in the middle: it would not end by itself, or not soon. The run keeps
    // every step up to here, so there is something to watch, and ends with a step that says why.
    // That step is on the code the step before it was on, and shows memory as that step left
    // it: what changed since belongs to a step that never came.
    stopRun(stopped: RunStop): never {
        const last = this.steps[this.steps.length - 1]
        this.steps.push({
            index: this.stepCounter++,
            node: last.node,
            type: EXEC_STEP_TYPE.SCRIPT_EXECUTED,
            scopeIndex: last.scopeIndex,
            memorySnapshot: last.memorySnapshot,
            memoryChange: NO_MEMORY_CHANGE,
            memvalChanges: NO_MEMVAL_CHANGES,
            stopped,
        })
        this.isStopped = true
        throw RUN_STOPPED
    }

    // A loop starts its next round. When nothing at all has changed since the round before,
    // this round does the same again, and so does every round after it: the loop never ends.
    // After enough of those rounds the run stops.
    startRound(astNode: ESTree.Node, watch: LoopWatch) {
        watch.rounds++
        const memory = this.createMemorySnapshot()
        const isSame = watch.memory !== null && watch.unseen === this.unseen && isSameMemory(watch.memory, memory)
        watch.same = isSame ? watch.same + 1 : 0
        watch.memory = memory
        watch.unseen = this.unseen
        if (watch.same >= this.limits.maxSameRounds) this.stopRun({ reason: 'same', loop: { node: astNode, rounds: watch.rounds } })
        // The rounds differ, but the code of the loop shows that its test can never turn false.
        if (watch.rounds > this.limits.maxStuckRounds && neverEnds(astNode)) this.stopRun({ reason: 'same', loop: { node: astNode, rounds: watch.rounds } })
    }

    watchLoop(): LoopWatch {
        return { rounds: 0, same: 0, memory: null, unseen: this.unseen, since: this.stepCounter, yields: this.yields }
    }

    // A program that was stopped for its length leaves a loop on its way out. The loop that
    // took most of the run is the one that kept it going: the innermost such loop is told.
    // A loop of a generator that yields in its rounds is not it: it goes around when its items
    // are asked for, like a `while (true)` with a yield, so the loop that asks is the one.
    leaveLoop(signal: unknown, astNode: ESTree.Node, watch: LoopWatch, options: TraverseASTOptions) {
        if (signal !== RUN_STOPPED) return
        const stopped = this.steps[this.steps.length - 1].stopped
        if (!stopped || stopped.loop || stopped.reason === 'same' || stopped.calls) return
        const isLong = (this.stepCounter - watch.since) * 2 >= this.stepCounter
        const isAsked = options.generator === true && (this.yields - watch.yields) * 2 >= watch.rounds
        if (isLong && !isAsked) stopped.loop = { node: astNode, rounds: watch.rounds }
    }

    // Something the next step also tells the views.
    noteExtra(extra: NonNullable<Simulator["stepExtra"]>) {
        this.stepExtra = { ...this.stepExtra, ...extra }
    }

    private openScope(kind: ScopeKind, parentId: number | null, thisValue?: JSValue): Scope {
        const type: ScopeType = kind === SCOPE_KIND.PROGRAM ? "global" : kind === SCOPE_KIND.FUNCTION ? "function" : "block"
        const scope = this.newScope(type, parentId)
        if (thisValue) {
            scope.thisValue = thisValue
            this.touchScope(scope)
        }
        return scope
    }

    addPushScopeStep(astNode: ESTree.BaseNode, kind: ScopeKind, parentId: number | null, thisValue?: JSValue) {
        this.stepMemoryChange = { type: "push_scope", kind, scope: this.openScope(kind, parentId, thisValue) }
        this.addStep(astNode, EXEC_STEP_TYPE.PUSH_SCOPE)
    }

    addHoistingStep(astNode: ESTree.BaseNode) {
        this.stepMemoryChange = { type: "declaration", declarations: this.declarations }
        this.addStep(astNode, EXEC_STEP_TYPE.HOISTING)
        this.declarations = []
    }

    addExecutingStep(astNode: ESTree.BaseNode) {
        this.addStep(astNode, EXEC_STEP_TYPE.EXECUTING)
    }

    addExecutedStep(astNode: ESTree.BaseNode, bubbleUp?: BubbleUp) {
        this.addStep(astNode, EXEC_STEP_TYPE.EXECUTED, bubbleUp)
    }

    // False when the step of a line already says that this expression starts: then it gets no step.
    // `isQuiet`: the expression has nothing to work out first, so its end step says it all.
    // The first part of a line, or of a part that has just started, gets no step either: the
    // step before has said that the work starts here. So "Work out b * c." is said in the
    // middle of a line only, where it shows which part comes next.
    addEvaluatingStep(astNode: ESTree.BaseNode, isQuiet = false): boolean {
        const isLoud = astNode === this.loudStart
        if (isLoud) this.loudStart = undefined
        if (astNode === this.lineStart) {
            this.lineStart = undefined
            this.startedAt = this.steps.length
            return false
        }
        if (isQuiet) return false
        const last = this.steps[this.steps.length - 1]
        const isFirst = last?.type === EXEC_STEP_TYPE.EXECUTING || last?.type === EXEC_STEP_TYPE.EVALUATING || this.startedAt === this.steps.length
        if (isFirst && !isLoud && !SAYS_ITS_START.includes(astNode.type)) return false
        this.addStep(astNode, EXEC_STEP_TYPE.EVALUATING)
        return true
    }

    // Whether the step of a line has said already that this expression starts.
    startsLine(astNode: ESTree.BaseNode): boolean {
        return astNode === this.lineStart
    }

    // The expression that is a whole line, like `total += 5` or `greet()`, starts without a
    // step of its own: the step of the line says the same.
    startLine(expression: ESTree.Expression) {
        this.lineStart = LINE_STARTS.includes(expression.type) ? expression : undefined
    }

    // The same for the one value a statement is about: `Next: put the value of a + b in total.`
    // needs no "Work out a + b." after it.
    startValue(expression: ESTree.Expression) {
        this.lineStart = VALUE_STARTS.includes(expression.type) ? expression : undefined
    }

    addEvaluatedStep(astNode: ESTree.BaseNode, bubbleUp?: BubbleUp) {
        this.addStep(astNode, EXEC_STEP_TYPE.EVALUATED, bubbleUp)
    }

    // Throws the value on top of memval from here.
    addThrownStep(astNode: ESTree.BaseNode): never {
        this.thrownValue = this.popMemval()
        this.addStep(astNode, EXEC_STEP_TYPE.EXECUTED, BUBBLE_UP_TYPE.THROW)
        throw BUBBLE_UP_TYPE.THROW
    }

    // An error thrown further in passes through here on its way out.
    addRethrownStep(astNode: ESTree.BaseNode): never {
        this.addStep(astNode, EXEC_STEP_TYPE.EXECUTED, BUBBLE_UP_TYPE.THROW)
        throw BUBBLE_UP_TYPE.THROW
    }

    throwError(astNode: ESTree.BaseNode, errorType: string, message: string): never {
        this.createErrorObject(errorType, message)
        return this.addThrownStep(astNode)
    }

    addPopScopeStep(astNode: ESTree.BaseNode, kind: ScopeKind, bubbleUp?: BubbleUp) {
        const [scope] = this.scopes.splice(this.lastScopeIndex, 1)
        this.scopesChanged = true
        this.endScope(scope)
        this.stepMemoryChange = { type: "pop_scope", kind, scopeIndex: this.lastScopeIndex }
        this.addStep(astNode, EXEC_STEP_TYPE.POP_SCOPE, bubbleUp)
        this.lastScopeIndex--
    }

    addScriptExecutionStep(astNode: ESTree.BaseNode) {
        this.addStep(astNode, EXEC_STEP_TYPE.SCRIPT_EXECUTION)
    }

    addScriptExecutedStep(astNode: ESTree.BaseNode, bubbleUp?: BubbleUp) {
        this.lastScopeIndex = 0
        this.addStep(astNode, EXEC_STEP_TYPE.SCRIPT_EXECUTED, bubbleUp)
    }

    /* Scope */
    getLastScopeIndex(): number {
        return this.lastScopeIndex
    }

    getCurrentScope(): Scope {
        return this.scopes[this.lastScopeIndex]
    }

    getScopeById(id: number): Scope | undefined {
        return this.scopesById[id]
    }

    // Where a scope is in the list of running scopes, or -1 when it has ended.
    getScopeIndex(scope: Scope): number {
        return this.scopes.indexOf(scope)
    }

    // How many scopes are running now.
    getScopeCount(): number {
        return this.scopes.length
    }

    newScope(type: ScopeType, parentId: number | null): Scope {
        const scope: Scope = { id: ++this.lastScopeId, parentId, type, variables: {} }
        this.scopes.push(scope)
        this.scopesChanged = true
        this.scopesById[scope.id] = scope
        return scope
    }

    // Opens a scope, sets up its names, runs the code in it and closes it again, also when the code
    // leaves early (return, break, an error). The main program's scope stays open.
    // `hoist` and `run` are given this simulator as `this`. Each can be a plain function, or a
    // generator when it runs code that can pause.
    // A loop or a block opens and sets up its names in ONE step: its names are only made room
    // for, which takes no code of their own. A call, the main program and a catch take two steps:
    // the second one shows the values that come in (the inputs, the functions, the error).
    *runInScope(astNode: ESTree.BaseNode, kind: ScopeKind, parentId: number | null, hoist: (this: Simulator) => Run | void, run: (this: Simulator) => Run | void, thisValue?: JSValue): Run {
        this.lastScopeIndex++
        const isOneStep = kind === SCOPE_KIND.LOOP || kind === SCOPE_KIND.BLOCK
        const scope = isOneStep ? this.openScope(kind, parentId, thisValue) : null
        if (!scope) this.addPushScopeStep(astNode, kind, parentId, thisValue)
        try {
            const hoisting = hoist.call(this)
            if (hoisting) yield* hoisting
            if (scope) {
                this.stepMemoryChange = { type: "push_scope", kind, scope, ...(this.declarations.length ? { declarations: this.declarations } : null) }
                this.addStep(astNode, EXEC_STEP_TYPE.PUSH_SCOPE)
                this.declarations = []
            } else if (kind === SCOPE_KIND.PROGRAM || this.declarations.length) {
                // A scope with no names of its own has nothing to set up: no step for that.
                this.addHoistingStep(astNode)
            }
            const running = run.call(this)
            if (running) yield* running
        } catch (bubbleUp) {
            if (kind !== SCOPE_KIND.PROGRAM && isBubbleUp(bubbleUp)) this.addPopScopeStep(astNode, kind, bubbleUp)
            throw bubbleUp
        }
        if (kind !== SCOPE_KIND.PROGRAM) this.addPopScopeStep(astNode, kind)
    }

    // A loop with `let i` gets a fresh copy of i for each round, so a function made in one round
    // keeps that round's i. The copy takes the old scope's place without a step: nothing visible changes.
    renewCurrentScope() {
        const scope = this.getCurrentScope()
        const copy: Scope = { ...copyScope(scope), id: ++this.lastScopeId }
        this.scopes[this.lastScopeIndex] = copy
        this.scopesChanged = true
        this.scopesById[copy.id] = copy
        this.endScope(scope)
    }

    // A function was written in this scope. It can use the scope, and the scopes around it,
    // after they have ended.
    private noteCapture(scope: Scope | undefined) {
        while (scope && !this.captured.has(scope.id)) {
            this.captured.add(scope.id)
            scope = scope.parentId === null ? undefined : this.scopesById[scope.parentId]
        }
    }

    // A scope that has just ended stays in memory when the program can still reach a function
    // that was written in it. Only a scope a function was written in is checked, so a program
    // without such functions pays nothing.
    private endScope(scope: Scope) {
        if (!this.captured.has(scope.id)) return
        this.ended[scope.id] = scope
        const kept = findKeptScopes({ scopes: this.scopes, ended: this.ended, paused: this.paused, heap: this.heap, memval: this.memval, queues: describeQueues(this.loop) }, [this.thrownValue])
        if (!kept.has(scope.id)) {
            delete this.ended[scope.id]
            return
        }
        this.endedCount++
        this.endedChanged = true
    }

    /* Heap */
    getLastRef(): HeapRef {
        return this.lastRef
    }

    getHeapObject(ref: HeapRef): HeapObject {
        return this.heap[ref]
    }

    createHeapObject({ properties, elements, node, strict, proto }: {
        properties?: Record<string, JSValue>,
        elements?: JSValue[],
        node?: ESTree.Function,
        strict?: boolean,
        proto?: HeapRef | null,
    }): HeapObject {
        let object: HeapObject
        const commonProperties = properties || {}

        if (elements) {
            object = { type: HEAP_OBJECT_TYPE.ARRAY, properties: commonProperties, elements: elements }
        } else if (node) {
            object = { type: HEAP_OBJECT_TYPE.FUNCTION, properties: commonProperties, node, scopeId: this.getCurrentScope().id, strict: Boolean(strict) }
            this.noteCapture(this.getCurrentScope())
        } else {
            object = { type: HEAP_OBJECT_TYPE.OBJECT, properties: commonProperties }
        }
        if (proto !== undefined) object.proto = proto

        this.heap[++this.lastRef] = object
        this.touchObject(this.lastRef)
        this.stepMemoryChange = { type: "create_heap_object", ref: this.lastRef, value: object }
        return object
    }

    // A function written at this point of the code. It remembers the scope it is written in.
    // `memberOf` is the class a method, getter or setter is written in.
    createFunction(node: ESTree.Function, strict = false, homeObject?: HeapRef, memberOf?: HeapRef): JSValueReference {
        const fn = this.createHeapObject({ node, strict: strict || this.hasUseStrict(node.body.type === 'BlockStatement' ? node.body.body : []) }) as FunctionObject
        if (homeObject !== undefined) fn.homeObject = homeObject
        if (memberOf !== undefined) fn.memberOf = memberOf
        return { type: 'reference', ref: this.lastRef }
    }

    // Says which object a method like `greet() { … }` belongs to: there `super` starts looking.
    setHomeObject(fnRef: HeapRef, homeObject: HeapRef) {
        (this.heap[fnRef] as FunctionObject).homeObject = homeObject
        this.touchObject(fnRef)
    }

    // The object that the instances of a function share, made the first time it is needed, as
    // with new or Dog.prototype. Like a class's prototype, it is not drawn as the program's own.
    createFunctionPrototype(fnRef: JSValueReference): JSValueReference {
        const fn = this.heap[fnRef.ref] as FunctionObject
        const name = fn.node && 'id' in fn.node && fn.node.id ? fn.node.id.name : 'function'
        const prototype = this.createObject({ constructor: fnRef })
        this.heap[prototype.ref].builtin = `${name}.prototype`
        fn.properties.prototype = prototype
        fn.flags = { ...fn.flags, prototype: { hidden: true } }
        this.heap[prototype.ref].flags = { constructor: { hidden: true } }
        this.touchObject(prototype.ref)
        this.touchObject(fnRef.ref)
        return prototype
    }

    // A class: a function object whose code is its constructor (if it has one). Its methods go on
    // its prototype object, and static ones on the class itself.
    // `extendsNull`: written as `class A extends null`, so its prototype takes nothing from Object.
    createClass(classNode: ESTree.Class, parent: JSValueReference | null, extendsNull = false): JSValueReference {
        const parentPrototype = parent ? this.readProperty(parent, 'prototype') : null
        const prototype = this.createObject({}, extendsNull ? null : parentPrototype?.type === 'reference' ? parentPrototype.ref : undefined)
        this.heap[prototype.ref].builtin = `${classNode.id?.name ?? 'class'}.prototype`
        const constructor = classNode.body.body.find((member): member is ESTree.MethodDefinition => member.type === 'MethodDefinition' && member.kind === 'constructor')
        const classObject: FunctionObject = {
            type: HEAP_OBJECT_TYPE.FUNCTION,
            node: constructor?.value ?? null,
            classNode,
            scopeId: this.getCurrentScope().id,
            strict: true,
            homeObject: prototype.ref,
            properties: { prototype },
            flags: { prototype: { hidden: true, readonly: true, fixed: true } },
        }
        const privateNames = classNode.body.body.flatMap(member => 'key' in member && member.key.type === 'PrivateIdentifier' ? [member.key.name] : [])
        if (privateNames.length) classObject.privateNames = privateNames
        if (extendsNull) classObject.extendsNull = true
        if (parent) classObject.proto = parent.ref
        this.noteCapture(this.getCurrentScope())
        this.heap[++this.lastRef] = classObject
        this.touchObject(this.lastRef)
        this.stepMemoryChange = { type: "create_heap_object", ref: this.lastRef, value: classObject }
        const classRef: JSValueReference = { type: 'reference', ref: this.lastRef }
        Object.assign(this.heap[prototype.ref].properties, { constructor: classRef })
        this.heap[prototype.ref].flags = { constructor: { hidden: true } }
        this.touchObject(prototype.ref)
        return classRef
    }

    // A new array of these items. An empty position among them becomes undefined, unless
    // `keepsHoles`: a copy like slice() keeps the empty positions of the array it copies.
    createArray(elements: JSValue[], keepsHoles = false): JSValueReference {
        this.createHeapObject({ elements: keepsHoles ? elements : elements.map(item => isHole(item) ? JS_VALUE_UNDEFINED : item) })
        return { type: 'reference', ref: this.lastRef }
    }

    createObject(properties: Record<string, JSValue>, proto?: HeapRef | null): JSValueReference {
        this.createHeapObject({ properties, proto })
        return { type: 'reference', ref: this.lastRef }
    }

    // The object around a plain value, as `new Number(5)` and `Object("a")` make it: it takes its
    // methods from the same place as the plain value does, but it is an object, with all that
    // follows (typeof says "object", it counts as true, two of them are never equal).
    createWrapper(value: Wrapped): JSValueReference {
        const made = this.createObject({}, this.getPrototypeRef(primitive(value)) ?? undefined)
        this.heap[made.ref].wraps = value
        return made
    }

    // What a tagged template like tag`a${1}b` gives its function first: the pieces of text, with
    // the same pieces as they are written in `.raw`. Both are read-only. The raw pieces stay off
    // the stage: they would be a second list that looks the same. For a built-in tag like
    // String.raw both are part of JavaScript's own work, so `hidden` keeps the pieces off it too.
    createTemplateTexts(cooked: (string | undefined)[], raw: string[], hidden: boolean): JSValueReference {
        const rawTexts = this.createArray(raw.map(text => primitive(text)))
        const texts = this.createArray(cooked.map(text => primitive(text)))
        const pieces = this.heap[texts.ref]
        pieces.properties.raw = rawTexts
        pieces.locked = 'frozen'
        if (hidden) pieces.builtin = 'template texts'
        this.heap[rawTexts.ref].locked = 'frozen'
        this.heap[rawTexts.ref].builtin = 'raw texts'
        return texts
    }

    // A deep copy, as structuredClone() makes: every object and array inside is copied too, so
    // the copy shares nothing with the original. A function cannot be copied.
    cloneDeep(node: ESTree.Node, value: JSValue, copies = new Map<HeapRef, JSValueReference>()): JSValue {
        if (value.type === 'primitive') return value
        const known = copies.get(value.ref)
        if (known) return known
        const object = this.heap[value.ref]
        if (object.type === HEAP_OBJECT_TYPE.FUNCTION) {
            return this.throwError(node, 'DataCloneError', `${this.toString(value)} could not be cloned.`)
        }
        // The copy is made empty and filled after, so an object that holds itself ends up holding its copy.
        const copy = object.type === HEAP_OBJECT_TYPE.ARRAY ? this.createArray([]) : this.createObject({})
        copies.set(value.ref, copy)
        const made = this.heap[copy.ref]
        if (object.regex) made.regex = { ...object.regex }
        if (object.date !== undefined) made.date = object.date
        if (object.wraps !== undefined) {
            if (typeof object.wraps === 'symbol') return this.throwError(node, 'DataCloneError', `${this.describeReceiver(value)} could not be cloned.`)
            made.wraps = object.wraps
        }
        if (object.regex || object.date !== undefined || object.wraps !== undefined || this.isError(value)) made.proto = this.getPrototypeRef(value)
        if (object.type === HEAP_OBJECT_TYPE.ARRAY && made.type === HEAP_OBJECT_TYPE.ARRAY) {
            made.elements = object.elements.map(item => this.cloneDeep(node, item, copies))
        }
        // An error keeps its name and message, a date and a regular expression only what they are.
        // What is named by a symbol or a #private name is not copied.
        if (!object.regex && object.date === undefined) {
            for (const key of Object.keys(object.properties)) {
                if (!isSpecialKey(key)) made.properties[key] = this.cloneDeep(node, object.properties[key], copies)
            }
        }
        // A Map or a Set is copied entry by entry.
        if (object.type === HEAP_OBJECT_TYPE.OBJECT && object.kind) {
            const kind = object.kind
            this.createCollection(kind, copy)
            for (const [key, item] of this.getEntries(value.ref)) {
                this.setEntry(copy.ref, this.cloneDeep(node, key, copies), kind === 'map' ? this.cloneDeep(node, item, copies) : undefined)
            }
        }
        this.touchObject(copy.ref)
        return copy
    }

    // An error like JavaScript makes: new TypeError("...") has its message, and its name comes
    // from the kind of error it is. A loop over its properties finds none, as in JavaScript.
    createError(errorType: string, message?: string): JSValueReference {
        const proto = this.prototypes[`${errorType}.prototype`] ?? this.prototypes['Error.prototype']
        const error = this.createObject(message === undefined ? {} : { message: primitive(message) }, proto)
        const object = this.heap[error.ref]
        if (message !== undefined) object.flags = { message: { hidden: true } }
        // A kind of error without a prototype of its own here keeps its name itself.
        if (!this.prototypes[`${errorType}.prototype`]) {
            object.properties.name = primitive(errorType)
            object.flags = { ...object.flags, name: { hidden: true } }
        }
        object.trace = this.listOpenCalls()
        return error
    }

    // The names of the functions whose calls are open now, the innermost first.
    private listOpenCalls(): string[] {
        const names: string[] = []
        for (let index = this.scopes.length - 1; index >= 0; index--) {
            const ref = this.scopeCallees[this.scopes[index].id]
            if (ref !== undefined) names.push(this.getFunctionName(this.heap[ref] as FunctionObject) || '<anonymous>')
        }
        return names
    }

    createErrorObject(errorType: string, message: string) {
        this.pushMemval(this.createError(errorType, message))
    }

    // Changes all items of an array at once, as sort() or splice() do.
    replaceElements(ref: HeapRef, elements: JSValue[]) {
        const array = this.heap[ref]
        if (array.type !== HEAP_OBJECT_TYPE.ARRAY || array.locked === 'frozen') return
        array.elements = elements
        this.touchObject(ref)
        this.stepMemoryChange = { type: "write_property", ref, property: 'length', value: primitive(elements.length) }
    }

    // How JavaScript names a value that is not a function, in "... is not a function".
    describeValue(value: JSValue): string {
        if (value.type === 'reference') return 'object'
        if (value.value === undefined) return 'undefined'
        if (value.value === null) return 'object null'
        if (typeof value.value === 'string') return `string "${value.value}"`
        return `${typeof value.value} ${String(value.value)}`
    }

    // The value as JavaScript's own data, for JSON.stringify. Functions are left out, as JSON does.
    toRaw(value: JSValue, seen: HeapRef[] = []): unknown {
        if (value.type === 'primitive') return value.value
        if (seen.includes(value.ref)) throw new Error('Converting circular structure to JSON')
        const object = this.heap[value.ref]
        if (object.type === HEAP_OBJECT_TYPE.FUNCTION) return undefined
        if (object.date !== undefined) return new Date(object.date)
        if (object.wraps !== undefined) return object.wraps
        const inner = [...seen, value.ref]
        if (object.type === HEAP_OBJECT_TYPE.ARRAY) return object.elements.map(item => this.toRaw(item, inner))
        // A getter runs, so its answer is written out like any other value.
        return Object.fromEntries(this.getKeys(value).map(key => [key, this.toRaw(this.readProperty(value, key), inner)]))
    }

    // An object as error messages name it: #<Person> for one made by the class Person.
    describeObject(value: JSValue): string {
        if (value.type !== 'reference') return this.toString(value)
        const object = this.heap[value.ref]
        if (object.type === HEAP_OBJECT_TYPE.ARRAY) return '[object Array]'
        const maker = this.readPlain(value, 'constructor')
        const fn = maker?.type === 'reference' ? this.heap[maker.ref] : undefined
        let name = 'Object'
        if (fn?.type === HEAP_OBJECT_TYPE.FUNCTION) {
            name = fn.native ?? fn.classNode?.id?.name ?? (fn.node && 'id' in fn.node && fn.node.id ? fn.node.id.name : 'Object')
        }
        return `#<${name}>`
    }

    // JavaScript's own data as values: arrays and objects are made in the heap.
    fromRaw(raw: unknown): JSValue {
        if (Array.isArray(raw)) return this.createArray(raw.map(item => this.fromRaw(item)))
        if (raw !== null && typeof raw === 'object') {
            const properties: Record<string, JSValue> = {}
            for (const [key, item] of Object.entries(raw)) if (key !== '__proto__') properties[key] = this.fromRaw(item)
            return this.createObject(properties)
        }
        return primitive(raw as PrimitiveValue)
    }

    // How the console shows a value that nobody caught, like `TypeError: x is not a function`.
    describeThrown(value: JSValue): string {
        if (value.type === 'reference' && this.isError(value)) {
            return `${this.toString(this.readProperty(value, 'name'))}: ${this.toString(this.readProperty(value, 'message'))}`
        }
        return this.toString(value)
    }

    isError(value: JSValue): boolean {
        return this.isInstanceOf(value, this.prototypes['Error.prototype'])
    }

    // The time on the simulator's own clock, in milliseconds. It moves only when a timer is waited for.
    getClock(): number {
        return this.loop.clock
    }

    /* Boxes of the browser */
    // alert, prompt and confirm: the box lands in the list of printed lines, and what the person
    // answered is what the call gives back.
    showDialog(kind: 'alert' | 'prompt' | 'confirm', message: string, suggested = ''): JSValue {
        const canAsk = this.questionsLeft > 0
        // What the person answers is not in memory. Once no box is left, the answer is always the same.
        if (canAsk) this.unseen++
        let answer: JSValue | undefined
        if (kind === 'prompt') {
            const ask = canAsk ? this.host.prompt : undefined
            if (ask) this.questionsLeft--
            answer = primitive(ask ? ask(message, suggested) : suggested)
        } else if (kind === 'confirm') {
            const ask = canAsk ? this.host.confirm : undefined
            if (ask) this.questionsLeft--
            answer = primitive(ask ? ask(message) : true)
        }
        const values = [primitive(message), primitive(kind), ...(answer ? [answer] : [])]
        this.noteExtra({ consoleAdded: [...this.stepExtra?.consoleAdded ?? [], { type: 'dialog', values }] })
        return answer ?? JS_VALUE_UNDEFINED
    }

    /* Console */
    addConsoleOutput(type: ConsoleEntry['type'], values: JSValue[]) {
        const consoleEntry: ConsoleEntry = this.consoleState.groups > 0 ? { type, values, indent: this.consoleState.groups } : { type, values }
        this.noteExtra({ consoleAdded: [...this.stepExtra?.consoleAdded ?? [], consoleEntry] })
        return consoleEntry
    }

    /* Declaration */
    newDeclaration(name: string, initialValue: JSValue, declarationType: DeclarationType, scopeIndex: number) {
        this.scopes[scopeIndex].variables[name] = { declarationType, value: initialValue }
        this.touchScope(this.scopes[scopeIndex])
        this.declarations.push({ declarationType, variableName: name, initialValue, scopeIndex })
    }

    // Puts a value in the variable `name` that the code can see from here.
    // A name that is not declared anywhere becomes a global variable (outside strict mode).
    writeVariable(name: string, value: JSValue) {
        const lookupResult = this.lookupVariable(name)
        if (lookupResult) {
            const { scope, scopeIndex, variable } = lookupResult
            scope.variables[name] = { declarationType: variable.declarationType, value }
            this.touchScope(scope)
            this.stepMemoryChange = { type: "write_variable", scopeIndex, scopeId: scope.id, variableName: name, value }
        } else {
            this.scopes[0].variables[name] = { declarationType: DECLARATION_TYPE.GLOBAL, value }
            this.touchScope(this.scopes[0])
            this.stepMemoryChange = { type: "write_variable", scopeIndex: 0, scopeId: this.scopes[0].id, variableName: name, value }
        }
    }

    // Takes a name out of a scope, as `delete` does with a variable made without let, const or var.
    deleteVariable(scope: Scope, name: string) {
        delete scope.variables[name]
        this.touchScope(scope)
    }

    // Finds a name the way JavaScript does: in the scope the code runs in, then in the scope around
    // it where the code is written, and so on out to the main program. Not in the scopes of callers.
    lookupVariable(name: string): { variable: VariableValue, scope: Scope, scopeIndex: number } | undefined {
        let scope: Scope | undefined = this.getCurrentScope()
        while (scope) {
            if (hasOwn(scope.variables, name)) {
                return { variable: scope.variables[name], scope, scopeIndex: this.scopes.indexOf(scope) }
            }
            scope = scope.parentId === null ? undefined : this.scopesById[scope.parentId]
        }
        return undefined
    }

    // Remembers where the name read in this step was found, for the views.
    noteLookup(name: string, scopeIndex: number, scopeId: number) {
        this.noteExtra({ lookup: { name, scopeIndex, scopeId } })
    }

    // Remembers the name a function is called by when no code writes the call, like the
    // next() a for...of loop calls. Only for a function with code: its call is the next step.
    noteCalledAs(name: string) {
        this.noteExtra({ calledAs: name })
    }

    // Remembers which built-in function the call in the next step ran.
    noteNativeCall(name: string) {
        this.noteExtra({ nativeCall: name })
    }

    // The function (not an arrow function) whose code runs here, and its scope.
    getCurrentFunction(): FunctionObject | undefined {
        let scope: Scope | undefined = this.getCurrentScope()
        while (scope) {
            const ref = this.scopeFunctions[scope.id]
            if (ref !== undefined) return this.heap[ref] as FunctionObject
            scope = scope.parentId === null ? undefined : this.scopesById[scope.parentId]
        }
        return undefined
    }

    // The scope of the function (not an arrow function) whose code runs here.
    private getFunctionScope(): Scope | undefined {
        let scope: Scope | undefined = this.getCurrentScope()
        while (scope) {
            if (this.scopeFunctions[scope.id] !== undefined) return scope
            scope = scope.parentId === null ? undefined : this.scopesById[scope.parentId]
        }
        return undefined
    }

    // new.target: what `new` was used on when the function that runs here was called with new,
    // or undefined when it was called without.
    lookupNewTarget(): JSValue {
        const scope = this.getFunctionScope()
        const ref = scope ? this.scopeNewTargets[scope.id] : undefined
        return ref === undefined ? JS_VALUE_UNDEFINED : { type: 'reference', ref }
    }

    // Whether the code here is in the constructor of a class that extends another, before its
    // super() call: there is no `this` yet.
    isAwaitingSuper(): boolean {
        const scope = this.getFunctionScope()
        return scope !== undefined && this.awaitingSuper.has(scope.id)
    }

    // super() has run: from here on the constructor can use `this`.
    noteSuperCalled() {
        const scope = this.getFunctionScope()
        if (scope) this.awaitingSuper.delete(scope.id)
    }

    // The value of `this` here: arrow functions and blocks use the one around them.
    lookupThis(): JSValue {
        let scope: Scope | undefined = this.getCurrentScope()
        let found: JSValue | undefined
        while (scope && !found) {
            found = scope.thisValue
            scope = scope.parentId === null ? undefined : this.scopesById[scope.parentId]
        }
        if (found && !(found.type === 'primitive' && (found.value === undefined || found.value === null))) return found
        // Without an object to work on, `this` is the global object: in the main program, and in
        // a function called on its own. Strict code (a class, "use strict") gets undefined there.
        const fn = this.getCurrentFunction()
        // The main program of a module (code with an import or an export) has no `this` either.
        if (!fn && this.isModule) return JS_VALUE_UNDEFINED
        return fn?.strict ? found ?? JS_VALUE_UNDEFINED : this.getGlobalObject()
    }

    /* Properties */
    isArrayIndex(key: string): boolean {
        const index = Number(key)
        return Number.isInteger(index) && index >= 0 && String(index) === key
    }

    // The object a value takes missing properties from, or null at the end of the chain.
    getPrototypeRef(value: JSValue): HeapRef | null {
        if (value.type === 'primitive') {
            const type = typeof value.value
            if (type === 'string') return this.prototypes['String.prototype']
            if (type === 'number') return this.prototypes['Number.prototype']
            if (type === 'boolean') return this.prototypes['Boolean.prototype']
            if (type === 'symbol') return this.prototypes['Symbol.prototype'] ?? null
            if (type === 'bigint') return this.prototypes['BigInt.prototype']
            return null
        }
        const object = this.heap[value.ref]
        if (object.proto !== undefined) return object.proto
        if (object.type === HEAP_OBJECT_TYPE.ARRAY) return this.prototypes['Array.prototype']
        if (object.type === HEAP_OBJECT_TYPE.FUNCTION) return this.prototypes['Function.prototype']
        if (object.type === HEAP_OBJECT_TYPE.OBJECT && object.kind) return this.prototypes[`${COLLECTION_NAMES[object.kind]}.prototype`]
        return this.prototypes['Object.prototype']
    }

    getPrototypeByName(name: string): HeapRef {
        return this.prototypes[name]
    }

    // Whether `value` has its own property `key` (not one it takes from its prototype).
    hasOwnKey(value: JSValue, key: string): boolean {
        if (value.type === 'primitive') {
            return typeof value.value === 'string' && (key === 'length' || (this.isArrayIndex(key) && Number(key) < value.value.length))
        }
        const heapObj = this.heap[value.ref]
        if (heapObj.builtin === GLOBAL_OBJECT && this.readGlobalName(key) !== undefined) return true
        if (heapObj.type === HEAP_OBJECT_TYPE.ARRAY && (key === 'length' || (this.isArrayIndex(key) && Number(key) < heapObj.elements.length && !isHole(heapObj.elements[Number(key)])))) return true
        if (heapObj.regex && key === 'lastIndex') return true
        if (typeof heapObj.wraps === 'string' && (key === 'length' || (this.isArrayIndex(key) && Number(key) < heapObj.wraps.length))) return true
        return hasOwn(heapObj.properties, key)
    }

    // The flags of an own property, when it is not a plain one.
    getFlags(ref: HeapRef, key: string): PropertyFlags | undefined {
        return this.heap[ref].flags?.[key]
    }

    // Gives an own property its flags, or makes it a plain property again.
    setFlags(ref: HeapRef, key: string, flags: PropertyFlags | undefined) {
        const object = this.heap[ref]
        const isPlain = !flags || Object.keys(flags).length === 0
        if (isPlain && !object.flags?.[key]) return
        const all = { ...object.flags }
        if (isPlain) delete all[key]
        else all[key] = flags
        object.flags = Object.keys(all).length ? all : undefined
        if (!object.flags) delete object.flags
        this.touchObject(ref)
    }

    // Makes `key` a getter or a setter of an object: `fn` runs when the property is read or written.
    defineAccessor(ref: HeapRef, key: string, kind: 'get' | 'set', fn: HeapRef, hidden = false) {
        const old = this.getFlags(ref, key)
        const flags: PropertyFlags = old?.accessor ? { ...old, [kind]: fn } : { accessor: true, [kind]: fn }
        if (hidden) flags.hidden = true
        // The property keeps its place among the others. Its value comes from the getter.
        this.heap[ref].properties[key] = JS_VALUE_UNDEFINED
        this.setFlags(ref, key, flags)
        this.touchObject(ref)
    }

    // The object that holds the property `key` for `value`: the value itself, or the first of its prototypes that has it.
    private findHolder(value: JSValue, key: string): HeapRef | null {
        let ref = value.type === 'reference' ? value.ref : this.getPrototypeRef(value)
        while (ref !== null) {
            if (hasOwn(this.heap[ref].properties, key)) return ref
            ref = this.getPrototypeRef({ type: 'reference', ref })
        }
        return null
    }

    // Reads a property as it is kept, without running a getter.
    private readPlain(value: JSValue, key: string): JSValue | undefined {
        const holder = this.findHolder(value, key)
        return holder === null ? undefined : this.heap[holder].properties[key]
    }

    // Reads a property of any value: its own, or else one from its prototypes, like list.push.
    // A property that is not there is undefined. A getter runs, with `receiver` as its `this`:
    // `node` is where in the code the read happens, for the steps of that call.
    readProperty(value: JSValue, key: string, node?: ESTree.Node, receiver: JSValue = value): JSValue {
        // object.__proto__ is the object it takes its missing properties from.
        if (key === '__proto__') {
            const proto = this.getPrototypeRef(value)
            return proto === null ? primitive(value.type === 'reference' ? null : undefined) : { type: 'reference', ref: proto }
        }
        if (value.type === 'primitive' && typeof value.value === 'string') {
            if (key === 'length') return primitive(value.value.length)
            if (this.isArrayIndex(key) && Number(key) < value.value.length) return primitive(value.value[Number(key)])
        }
        if (value.type === 'reference') {
            const heapObj = this.heap[value.ref]
            if (heapObj.builtin === GLOBAL_OBJECT) {
                const known = this.readGlobalName(key)
                if (known) return known
            }
            // new String("abc") has the letters and the length of its text.
            if (typeof heapObj.wraps === 'string') {
                if (key === 'length') return primitive(heapObj.wraps.length)
                if (this.isArrayIndex(key) && Number(key) < heapObj.wraps.length) return primitive(heapObj.wraps[Number(key)])
            }
            if (heapObj.type === HEAP_OBJECT_TYPE.ARRAY) {
                if (key === 'length') return primitive(heapObj.elements.length)
                if (this.isArrayIndex(key)) {
                    const item = heapObj.elements[Number(key)]
                    return !item || isHole(item) ? JS_VALUE_UNDEFINED : item
                }
            }
            if (hasOwn(heapObj.properties, key)) return this.readOwn(value.ref, key, node, receiver)
            if (key === 'prototype' && heapObj.type === HEAP_OBJECT_TYPE.FUNCTION && !heapObj.native && !heapObj.bound && this.isConstructor(value)) {
                return this.createFunctionPrototype(value)
            }
            if (heapObj.type === HEAP_OBJECT_TYPE.FUNCTION && key === 'name') return primitive(this.getFunctionName(heapObj))
            if (heapObj.type === HEAP_OBJECT_TYPE.FUNCTION && key === 'length') return primitive(this.getFunctionLength(heapObj))
            const known = heapObj.regex ? readRegExpProperty(heapObj.regex, key) : undefined
            if (known) return known
        }
        let proto = this.getPrototypeRef(value)
        while (proto !== null) {
            if (hasOwn(this.heap[proto].properties, key)) return this.readOwn(proto, key, node, receiver)
            proto = this.getPrototypeRef({ type: 'reference', ref: proto })
        }
        return JS_VALUE_UNDEFINED
    }

    private readOwn(holder: HeapRef, key: string, node: ESTree.Node | undefined, receiver: JSValue): JSValue {
        const object = this.heap[holder]
        const flags = object.flags?.[key]
        if (!flags?.accessor) return object.properties[key]
        if (flags.get === undefined) return JS_VALUE_UNDEFINED
        return this.callAccessor('get', key, flags.get, receiver, [], node)
    }

    // Runs a getter or a setter. A built-in one runs without steps of its own. One the program
    // wrote is a call like any other, made at `node`, or by the built-in that runs now.
    callAccessor(kind: 'get' | 'set', key: string, fnRef: HeapRef, receiver: JSValue, args: JSValue[], node?: ESTree.Node): JSValue {
        const fn: JSValueReference = { type: 'reference', ref: fnRef }
        const lastStep = this.steps[this.steps.length - 1]
        const site = node ?? this.nativeSite?.node ?? lastStep.node as ESTree.Node
        if ((this.heap[fnRef] as FunctionObject).native) return this.callNative(site, fn, args, receiver, false)
        const accessor = { kind, name: keyLabel(key) }
        this.noteExtra({ accessor })
        const answer = this.callValue(site, fn, args, receiver, node || !this.nativeSite ? undefined : shortNative(this.nativeSite.name))
        // The step that ends the read or write says that a getter or setter ran for it.
        this.noteExtra({ accessor })
        return answer
    }

    // Changes the object that `ref` takes its missing properties from.
    setPrototype(ref: HeapRef, proto: HeapRef | null) {
        this.heap[ref].proto = proto
        this.touchObject(ref)
    }

    // A value as Object.prototype.toString names it: [object Array], [object Map], [object Object].
    describeReceiver(value: JSValue): string {
        if (value.type === 'primitive') {
            if (value.value === undefined) return '[object Undefined]'
            if (value.value === null) return '[object Null]'
            const type = typeof value.value
            return `[object ${type[0].toUpperCase()}${type.slice(1)}]`
        }
        // An object can name itself: get [Symbol.toStringTag]() { return 'Money' }
        const tag = this.readProperty(value, TO_STRING_TAG_KEY)
        if (tag.type === 'primitive' && typeof tag.value === 'string') return `[object ${tag.value}]`
        const object = this.heap[value.ref]
        if (object.type === HEAP_OBJECT_TYPE.ARRAY) return '[object Array]'
        if (object.type === HEAP_OBJECT_TYPE.FUNCTION) return '[object Function]'
        if (object.kind) return `[object ${COLLECTION_NAMES[object.kind]}]`
        if (object.date !== undefined) return '[object Date]'
        if (object.intl) return `[object Intl.${object.intl.kind}]`
        if (object.wraps !== undefined) return `[object ${WRAPPER_NAMES[typeof object.wraps]}]`
        if (object.regex) return '[object RegExp]'
        if (object.promise) return '[object Promise]'
        if (this.asyncIterators.has(value.ref)) return '[object AsyncGenerator]'
        if (object.made) return object.made === 'generator' ? '[object Generator]' : '[object Array Iterator]'
        if (object.builtin === 'Math' || object.builtin === 'JSON' || object.builtin === 'Intl') return `[object ${object.builtin}]`
        return this.isError(value) ? '[object Error]' : '[object Object]'
    }

    // Whether `prototype` is on the chain of prototypes of `value`, as instanceof checks.
    isInstanceOf(value: JSValue, prototype: HeapRef): boolean {
        if (value.type !== 'reference') return false
        let proto = this.getPrototypeRef(value)
        while (proto !== null) {
            if (proto === prototype) return true
            proto = this.getPrototypeRef({ type: 'reference', ref: proto })
        }
        return false
    }

    // An array keeps every place, also the empty ones, in the memory of each step: a huge one
    // like `list[1e9] = 1` cannot be kept.
    checkArrayLength(length: number) {
        if (length <= MAX_ARRAY_LENGTH) return
        throw new LimitError('memory', `This code makes an array with ${length.toLocaleString('en-US')} places. That is more than the simulator can keep, so it was stopped. Try it with a smaller number.`)
    }

    // Puts a value in an object, whatever was there. Code that changes a property with `=`
    // goes through setProperty, which asks the object first.
    writeProperty(ref: number, property: string, value: JSValue) {
        const heapObj = this.heap[ref]
        // No property is kept under this name: it would change the record that holds the others.
        if (property === '__proto__') return
        if (heapObj.builtin === GLOBAL_OBJECT) return this.writeGlobalName(property, value)
        if (heapObj.regex && property === 'lastIndex') {
            heapObj.regex = { ...heapObj.regex, lastIndex: this.toNumber(value) }
        } else if (heapObj.type === HEAP_OBJECT_TYPE.ARRAY && this.isArrayIndex(property)) {
            const index = Number(property)
            this.checkArrayLength(index + 1)
            // A write past the end leaves the positions in between empty.
            while (heapObj.elements.length < index) heapObj.elements.push(JS_VALUE_HOLE)
            heapObj.elements[index] = isHole(value) ? JS_VALUE_UNDEFINED : value
        } else if (heapObj.type === HEAP_OBJECT_TYPE.ARRAY && property === 'length') {
            const length = this.toNumber(value)
            this.checkArrayLength(length)
            heapObj.elements.length = Math.min(heapObj.elements.length, length)
            while (heapObj.elements.length < length) heapObj.elements.push(JS_VALUE_HOLE)
        } else {
            heapObj.properties[property] = value
        }
        this.touchObject(ref)
        this.stepMemoryChange = { type: "write_property", ref, property, value }
    }

    // Changes a property the way `=` does. A setter on the object or on one of its prototypes
    // runs in place of the write. A read-only property, or a new property on an object that
    // takes no new ones, stays as it is: in strict mode that is an error, elsewhere nothing happens.
    setProperty(target: JSValue, key: string, value: JSValue, node: ESTree.Node, strict: boolean) {
        const fail = (message: string) => {
            if (strict) this.throwError(node, 'TypeError', message)
        }
        if (key === '__proto__') {
            // object.__proto__ = base: only an object or null can take that place.
            if (target.type !== 'reference' || (value.type !== 'reference' && value.value !== null)) return
            if (this.heap[target.ref].locked) return fail(`${this.describeObject(target)} is not extensible`)
            this.setPrototype(target.ref, value.type === 'reference' ? value.ref : null)
            return
        }
        const holder = this.findHolder(target, key)
        const isOwn = target.type === 'reference' && holder === target.ref
        if (holder !== null) {
            const flags = this.heap[holder].flags?.[key]
            if (flags?.accessor) {
                if (flags.set === undefined) return fail(`Cannot set property ${keyLabel(key)} of ${this.describeObject(target)} which has only a getter`)
                this.callAccessor('set', key, flags.set, target, [value], node)
                return
            }
            if (flags?.readonly) return fail(`Cannot assign to read only property '${keyLabel(key)}' of object '${this.describeObject(target)}'`)
        }
        // A property of a text or a number cannot be changed.
        if (target.type !== 'reference') return
        const object = this.heap[target.ref]
        if (object.type === HEAP_OBJECT_TYPE.ARRAY && key === 'length') {
            const length = this.toNumber(value)
            if (!Number.isInteger(length) || length < 0 || length > MAX_LENGTH) return this.throwError(node, 'RangeError', 'Invalid array length')
        }
        const has = isOwn || this.hasOwnKey(target, key)
        // The letters and the length of new String("abc") are fixed, as the text itself is.
        if (has && typeof object.wraps === 'string' && !hasOwn(object.properties, key)) {
            return fail(`Cannot assign to read only property '${keyLabel(key)}' of object '[object String]'`)
        }
        if (has && object.locked === 'frozen') return fail(`Cannot assign to read only property '${keyLabel(key)}' of object '${this.describeObject(target)}'`)
        if (!has && object.locked) return fail(`Cannot add property ${keyLabel(key)}, object is not extensible`)
        this.writeProperty(target.ref, key, value)
    }

    deleteProperty(ref: number, property: string) {
        const heapObj = this.heap[ref]
        if (heapObj.type === HEAP_OBJECT_TYPE.ARRAY && this.isArrayIndex(property)) {
            // The array keeps its length: the position is empty from now on.
            if (Number(property) < heapObj.elements.length) heapObj.elements[Number(property)] = JS_VALUE_HOLE
        } else {
            delete heapObj.properties[property]
            this.setFlags(ref, property, undefined)
        }
        this.touchObject(ref)
        this.stepMemoryChange = { type: "delete_property", ref, property }
    }

    // The name of a function, as fn.name gives it.
    getFunctionName(fn: FunctionObject): string {
        if (fn.bound) return `bound ${this.getFunctionName(this.heap[fn.bound.target] as FunctionObject)}`
        if (fn.name !== undefined) return fn.name
        if (fn.classNode?.id) return fn.classNode.id.name
        if (fn.native) return fn.native.split('.').pop() as string
        return fn.node && 'id' in fn.node && fn.node.id ? fn.node.id.name : ''
    }

    // How many arguments a function expects, as fn.length gives it: the parameters before the
    // first one with a default value or `...`.
    getFunctionLength(fn: FunctionObject): number {
        if (fn.bound) return Math.max(0, this.getFunctionLength(this.heap[fn.bound.target] as FunctionObject) - fn.bound.args.length)
        const params = fn.node?.params ?? []
        const end = params.findIndex(param => param.type !== 'Identifier' && param.type !== 'ObjectPattern' && param.type !== 'ArrayPattern')
        return end === -1 ? params.length : end
    }

    // const add = () => …: a function written without a name takes the name of its variable.
    nameFunction(value: JSValue, name: string) {
        if (!this.isCallable(value)) return
        const fn = this.heap[value.ref] as FunctionObject
        if (fn.name !== undefined || fn.classNode?.id || (fn.node && 'id' in fn.node && fn.node.id)) return
        fn.name = name
        this.touchObject(value.ref)
    }

    // greet.bind(user): a function that calls greet with this `this` and these first arguments.
    createBoundFunction(target: JSValueReference, thisValue: JSValue, args: JSValue[]): JSValueReference {
        const fn: FunctionObject = { type: HEAP_OBJECT_TYPE.FUNCTION, node: null, scopeId: -1, strict: true, properties: {}, bound: { target: target.ref, thisValue, args } }
        this.heap[++this.lastRef] = fn
        this.touchObject(this.lastRef)
        this.stepMemoryChange = { type: "create_heap_object", ref: this.lastRef, value: fn }
        return { type: 'reference', ref: this.lastRef }
    }

    // What a call really runs: for a function made by bind(), the function it was made from,
    // with the `this` and the first arguments it was given then.
    resolveBound(fnValue: JSValueReference, args: JSValue[], thisValue: JSValue): { fnValue: JSValueReference, args: JSValue[], thisValue: JSValue } {
        let bound = (this.heap[fnValue.ref] as FunctionObject).bound
        while (bound) {
            fnValue = { type: 'reference', ref: bound.target }
            args = [...bound.args, ...args]
            thisValue = bound.thisValue
            bound = (this.heap[fnValue.ref] as FunctionObject).bound
        }
        return { fnValue, args, thisValue }
    }

    // Removes a property the way `delete` does, and says whether it is gone. A property that is
    // fixed, or one of a sealed or frozen object, stays: in strict mode that is an error.
    removeProperty(target: JSValueReference, key: string, node: ESTree.Node, strict: boolean): boolean {
        if (!this.hasOwnKey(target, key)) return true
        const object = this.heap[target.ref]
        if (object.builtin === GLOBAL_OBJECT && hasOwn(this.scopes[0].variables, key)) {
            // Only a variable made without declaring it can be taken away again.
            if (this.scopes[0].variables[key].declarationType === DECLARATION_TYPE.GLOBAL) {
                this.deleteVariable(this.scopes[0], key)
                return true
            }
            if (strict) this.throwError(node, 'TypeError', `Cannot delete property '${key}' of ${this.describeObject(target)}`)
            return false
        }
        const isLength = object.type === HEAP_OBJECT_TYPE.ARRAY && key === 'length'
        if (isLength || object.flags?.[key]?.fixed || object.locked === 'sealed' || object.locked === 'frozen') {
            if (strict) this.throwError(node, 'TypeError', `Cannot delete property '${keyLabel(key)}' of ${this.describeObject(target)}`)
            return false
        }
        this.deleteProperty(target.ref, key)
        return true
    }

    // Closes an object for changes: see Locked. An object never opens again.
    lockObject(ref: HeapRef, locked: 'closed' | 'sealed' | 'frozen') {
        const order = ['closed', 'sealed', 'frozen']
        const object = this.heap[ref]
        if (order.indexOf(locked) <= order.indexOf(object.locked ?? '')) return
        object.locked = locked
        this.touchObject(ref)
    }

    // The names of an object's own properties, in the order JavaScript lists them: array
    // indexes first, then the others. Properties named by a symbol and #private ones are left
    // out, and so are hidden ones (see PropertyFlags) unless `withHidden`.
    getOwnKeys(value: JSValue, withHidden = false): string[] {
        if (value.type === 'primitive') {
            if (typeof value.value !== 'string') return []
            const indexes = Array.from({ length: value.value.length }, (_, index) => String(index))
            return withHidden ? [...indexes, 'length'] : indexes
        }
        const heapObj = this.heap[value.ref]
        const indexes = heapObj.type === HEAP_OBJECT_TYPE.ARRAY ? heapObj.elements.flatMap((item, index) => isHole(item) ? [] : [String(index)])
            : typeof heapObj.wraps === 'string' ? Array.from(heapObj.wraps, (_, index) => String(index)) : []
        const flags = heapObj.flags
        const names = Object.keys(heapObj.properties).filter(key => !isSpecialKey(key) && (withHidden || !flags?.[key]?.hidden))
        if (withHidden && (heapObj.type === HEAP_OBJECT_TYPE.ARRAY || typeof heapObj.wraps === 'string')) names.unshift('length')
        return [...indexes, ...names]
    }

    // The keys Object.keys lists: the object's own.
    getKeys(value: JSValue): string[] {
        return this.getOwnKeys(value)
    }

    // The keys a for...in loop visits: the object's own, then the ones of the objects it takes
    // its missing properties from. A name that is hidden by one nearer is not visited again.
    // What JavaScript itself provides, like the methods of every array, is never listed.
    getLoopKeys(value: JSValue): string[] {
        const keys = this.getOwnKeys(value)
        const seen = new Set(this.getOwnKeys(value, true))
        let proto = this.getPrototypeRef(value)
        while (proto !== null && proto >= 0) {
            const holder: JSValueReference = { type: 'reference', ref: proto }
            for (const key of this.getOwnKeys(holder)) if (!seen.has(key)) keys.push(key)
            for (const key of this.getOwnKeys(holder, true)) seen.add(key)
            proto = this.getPrototypeRef(holder)
        }
        return keys
    }

    // The keys of the own properties that are named by a symbol.
    getSymbolKeys(value: JSValue, withHidden = false): string[] {
        if (value.type !== 'reference') return []
        const { properties, flags } = this.heap[value.ref]
        return Object.keys(properties).filter(key => isSymbolKey(key) && (withHidden || !flags?.[key]?.hidden))
    }

    // What `{ ...object }` and Object.assign copy: the listed properties, and the ones named by a symbol.
    getCopiedKeys(value: JSValue): string[] {
        return [...this.getKeys(value), ...this.getSymbolKeys(value)]
    }

    /* Symbols */
    // The key a symbol has as the name of a property. Every symbol gets its own.
    getSymbolKey(symbol: symbol): string {
        let key = this.symbolKeys.get(symbol)
        if (!key) {
            key = symbolKey(this.symbolKeys.size, symbol.description)
            this.symbolKeys.set(symbol, key)
            this.symbolsByKey.set(key, symbol)
        }
        return key
    }

    getSymbolOfKey(key: string): symbol | undefined {
        return this.symbolsByKey.get(key)
    }

    /* Maps and Sets */
    // The key under which a Map or a Set keeps an entry: by what the value is, as they compare keys.
    getEntryId(value: JSValue): string {
        if (value.type === 'reference') return `r${value.ref}`
        const raw = value.value
        if (typeof raw === 'symbol') return `y${this.getSymbolKey(raw)}`
        if (typeof raw === 'number') return `n${raw === 0 ? 0 : raw}`
        return `${(typeof raw)[0]}${String(raw)}`
    }

    // The entries of a Map (key and value) or a Set (the value twice), in the order they were added.
    getEntries(ref: HeapRef): [JSValue, JSValue][] {
        const { properties } = this.heap[ref]
        const entries: [JSValue, JSValue][] = []
        for (const key in properties) {
            if (!key.startsWith(ENTRY_KEY)) continue
            entries.push([properties[key], properties[ENTRY_VALUE + key.slice(ENTRY_KEY.length)] ?? properties[key]])
        }
        return entries
    }

    // A new Map, Set, WeakMap or WeakSet, or an object that becomes one (class Stack extends Map).
    createCollection(kind: CollectionKind, target?: JSValueReference): JSValueReference {
        const made = target ?? this.createObject({})
        const object = this.heap[made.ref]
        if (object.type === HEAP_OBJECT_TYPE.OBJECT) object.kind = kind
        this.touchObject(made.ref)
        return made
    }

    hasEntry(ref: HeapRef, key: JSValue): boolean {
        return hasOwn(this.heap[ref].properties, ENTRY_KEY + this.getEntryId(key))
    }

    getEntry(ref: HeapRef, key: JSValue): JSValue | undefined {
        const id = this.getEntryId(key)
        return hasOwn(this.heap[ref].properties, ENTRY_VALUE + id) ? this.heap[ref].properties[ENTRY_VALUE + id] : undefined
    }

    // Puts an entry in a Map (a key and its value) or a Set (the value alone). An entry that is
    // there already keeps its place.
    setEntry(ref: HeapRef, key: JSValue, value?: JSValue) {
        const id = this.getEntryId(key)
        const { properties } = this.heap[ref]
        // -0 is kept as 0, as Map and Set do.
        properties[ENTRY_KEY + id] = key.type === 'primitive' && key.value === 0 ? primitive(0) : key
        if (value) properties[ENTRY_VALUE + id] = value
        this.touchObject(ref)
        this.stepMemoryChange = { type: "write_property", ref, property: ENTRY_KEY + id, value: value ?? key }
    }

    // Takes an entry out, and says whether it was there.
    deleteEntry(ref: HeapRef, key: JSValue): boolean {
        const id = this.getEntryId(key)
        const { properties } = this.heap[ref]
        if (!hasOwn(properties, ENTRY_KEY + id)) return false
        delete properties[ENTRY_KEY + id]
        delete properties[ENTRY_VALUE + id]
        this.touchObject(ref)
        this.stepMemoryChange = { type: "delete_property", ref, property: ENTRY_KEY + id }
        return true
    }

    /* #private names */
    // The class whose #name is meant here: the nearest class around this code that declares it.
    resolvePrivate(name: string): HeapRef {
        let scope: Scope | undefined = this.getCurrentScope()
        while (scope) {
            const classRef = this.scopeClasses[scope.id]
            if (classRef !== undefined && (this.heap[classRef] as FunctionObject).privateNames?.includes(name)) return classRef
            scope = scope.parentId === null ? undefined : this.scopesById[scope.parentId]
        }
        throw new Error(`#${name} can only be used inside the class that declares it.`)
    }

    // Says that the code of a scope belongs to a class, so it can use the class's #private names.
    noteClassScope(classRef: HeapRef) {
        this.scopeClasses[this.getCurrentScope().id] = classRef
    }

    // The class a name means inside a class expression with a name of its own: the code of
    // `const A = class B { … }` can use B, and only that code. A variable declared nearer wins.
    lookupClassName(name: string): JSValueReference | undefined {
        let scope: Scope | undefined = this.getCurrentScope()
        while (scope) {
            if (hasOwn(scope.variables, name)) return undefined
            const classRef = this.scopeClasses[scope.id]
            const node = classRef === undefined ? undefined : (this.heap[classRef] as FunctionObject).classNode
            if (node?.type === 'ClassExpression' && node.id?.name === name) return { type: 'reference', ref: classRef }
            scope = scope.parentId === null ? undefined : this.scopesById[scope.parentId]
        }
        return undefined
    }

    // Whether an object has the #private name, as `#name in object` asks.
    hasPrivate(object: JSValue, name: string): boolean {
        return object.type === 'reference' && hasOwn(this.heap[object.ref].properties, privateKey(this.resolvePrivate(name), name))
    }

    // Reads this.#name. Only an object made by the class has it.
    readPrivate(object: JSValue, name: string, node: ESTree.Node): JSValue {
        const key = privateKey(this.resolvePrivate(name), name)
        if (object.type !== 'reference' || !hasOwn(this.heap[object.ref].properties, key)) {
            return this.throwError(node, 'TypeError', `Cannot read private member #${name} from an object whose class did not declare it`)
        }
        const flags = this.heap[object.ref].flags?.[key]
        if (!flags?.accessor) return this.heap[object.ref].properties[key]
        if (flags.get === undefined) return this.throwError(node, 'TypeError', `'#${name}' was defined without a getter`)
        return this.callAccessor('get', key, flags.get, object, [], node)
    }

    // Changes this.#name. A frozen object can still change its #private fields.
    writePrivate(object: JSValue, name: string, value: JSValue, node: ESTree.Node) {
        const key = privateKey(this.resolvePrivate(name), name)
        if (object.type !== 'reference' || !hasOwn(this.heap[object.ref].properties, key)) {
            return this.throwError(node, 'TypeError', `Cannot write private member #${name} to an object whose class did not declare it`)
        }
        const flags = this.heap[object.ref].flags?.[key]
        if (flags?.accessor) {
            if (flags.set === undefined) return this.throwError(node, 'TypeError', `'#${name}' was defined without a setter`)
            this.callAccessor('set', key, flags.set, object, [value], node)
            return
        }
        if (flags?.readonly) return this.throwError(node, 'TypeError', `Private method '#${name}' is not writable`)
        this.writeProperty(object.ref, key, value)
    }

    // The class a running constructor or method belongs to, and the object `super` starts from.
    getSuperTarget(): { fn: FunctionObject, homeObject: HeapRef } | undefined {
        const fn = this.getCurrentFunction()
        if (!fn || fn.homeObject === undefined) return undefined
        return { fn, homeObject: fn.homeObject }
    }

    // Whether a value is a function built into JavaScript.
    isNativeFunction(value: JSValue): boolean {
        if (value.type !== 'reference') return false
        const object = this.getHeapObject(value.ref)
        return object.type === HEAP_OBJECT_TYPE.FUNCTION && Boolean(object.native)
    }

    isCallable(value: JSValue): value is JSValueReference {
        return value.type === 'reference' && this.heap[value.ref]?.type === HEAP_OBJECT_TYPE.FUNCTION
    }

    /* Memval */
    // An empty position of an array is no value: what code gets from it is undefined.
    pushMemval(given: Memval) {
        const value = isHole(given) ? JS_VALUE_UNDEFINED : given
        this.memval.push(value)
        this.noteMemvalChange({ type: "push", value })
    }

    popMemval(): Memval {
        const value = this.memval.pop()
        if (value) {
            this.noteMemvalChange({ type: "pop", value })
        }
        return value as Memval
    }

    private noteMemvalChange(change: MemvalChange) {
        if (this.stepMemvalChanges === NO_MEMVAL_CHANGES) this.stepMemvalChanges = []
        this.stepMemvalChanges.push(change)
        this.memvalChanged = true
    }

    readMemval(shift?: number): Memval {
        return shift ? this.memval[this.memval.length - 1 - shift] : this.memval[this.memval.length - 1]
    }

    getMemvalHeight(): number {
        return this.memval.length
    }

    // Drops what an interrupted expression left behind, down to `height` values.
    clearMemval(height: number) {
        while (this.memval.length > height) this.popMemval()
    }

    // How many values the call that runs now has on memval. A call that can pause (a generator,
    // an async function) comes back at another height each time it wakes up, so code that
    // remembers a height across a pause, like a try around a yield, remembers this instead.
    getMemvalOffset(): number {
        return this.memval.length - this.memvalBase
    }

    // Drops what an interrupted expression left behind, down to `offset` values of this call.
    clearMemvalTo(offset: number) {
        this.clearMemval(this.memvalBase + offset)
    }

    // Runs a piece of a call that can pause, whose values start at `base` on memval.
    runAtBase<T>(base: number, run: () => T): T {
        const outer = this.memvalBase
        this.memvalBase = base
        try {
            return run()
        } finally {
            this.memvalBase = outer
        }
    }

    /* Traverse */
    // The run of a part of the code. It does nothing until it is run: `yield* this.traverseExec(…)`
    // inside code that can pause, `this.runToEnd(this.traverseExec(…))` where it cannot.
    traverseExec(astNode: ESTree.Node, options: TraverseASTOptions): Run {
        const handler = this.execHandlers[astNode.type] as NodeHandler<typeof astNode> | undefined
        if (!handler) return throwCannotRun(astNode)
        return handler.call(this, astNode, options)
    }

    // Whether reading this code takes no step: a value written out, or a name built into
    // JavaScript, like console, Math or undefined. There is nothing to work out or to look up.
    // globalThis is the one built-in name with a step: its sentence says what it is.
    takesNoStep(astNode: ESTree.Node): boolean {
        if (isWrittenValue(astNode)) return true
        if (astNode.type !== 'Identifier' || astNode.name === GLOBAL_OBJECT) return false
        if (this.hasNamedClassExpression && this.lookupClassName(astNode.name)) return false
        return !this.lookupVariable(astNode.name) && this.getGlobal(astNode.name) !== undefined
    }

    // The run of code whose value must be seen even when reading it takes no step: the test of
    // an if, a loop, a `? :` or a case, which decides what runs next, and the answer of an arrow
    // function without { }. Such code gets its two steps there, unlike anywhere else.
    *traverseShown(astNode: ESTree.Node, options: TraverseASTOptions, isLoud = false): Run {
        const isSilent = this.takesNoStep(astNode)
        // The test of a loop starts with a step in every round: it says that the round is checked.
        if (isLoud) this.loudStart = astNode
        if (isSilent) this.addStep(astNode, EXEC_STEP_TYPE.EVALUATING)
        yield* this.traverseExec(astNode, options)
        if (isSilent) this.addEvaluatedStep(astNode)
    }

    *runStatements(statements: (ESTree.Statement | ESTree.Directive | ESTree.ModuleDeclaration)[], options: TraverseASTOptions): Run {
        for (const statement of statements) {
            // Functions are made before the code runs, when the scope opens.
            if (statement.type === "FunctionDeclaration") continue
            yield* this.traverseExec(statement, options)
        }
    }

    // Runs a block of code in its own scope. A block that declares no names needs no scope:
    // its code runs right in the scope around it, without steps for going in and out.
    *runBlock(block: ESTree.BlockStatement, options: TraverseASTOptions): Run {
        if (!declaresNames(block.body)) {
            yield* this.runStatements(block.body, options)
            return
        }
        yield* this.runInScope(block, SCOPE_KIND.BLOCK, this.getCurrentScope().id, () => {
            hoistDeclarations.call(this, block.body, { isFunctionScope: false, strict: Boolean(options.strict) })
        }, function* () {
            yield* this.runStatements(block.body, options)
        })
    }

    /* Pausing */
    // Runs code that cannot pause to its end and gives back its answer: the main program, the
    // body of a plain function, the value of a class field.
    runToEnd<T>(run: Run<T>): T {
        const result = this.drive(run)
        if (!result.done) {
            throw new Error(`This code uses ${result.value.kind} in a place where the simulator can't pause yet.`)
        }
        return result.value
    }

    // Runs code up to its end, or up to where it pauses at an await or a yield. `sent` is what
    // a paused body goes on with. A call the code makes of a function the program wrote does
    // not run inside the caller: the caller hands the body over (a 'call' pause) and waits in
    // `waiting` until the body is over. So the program's calls can go deep without using up
    // the stack the simulator itself runs on.
    drive<T>(run: Run<T>, sent?: Resume): IteratorResult<WaitPause, T> {
        const waiting: Run<unknown>[] = []
        let current: Run<unknown> = run
        let input: { resume?: Resume } | { error: unknown } = { resume: sent }
        this.nestedRuns++
        try {
            for (;;) {
                let result: IteratorResult<Pause, unknown>
                try {
                    result = 'error' in input ? current.throw(input.error) : input.resume ? current.next(input.resume) : current.next()
                } catch (error) {
                    // The body ended with an error: it goes on in the code that called it.
                    const caller = waiting.pop()
                    if (!caller) throw error
                    current = caller
                    input = { error }
                    continue
                }
                if (result.done) {
                    const caller = waiting.pop()
                    if (!caller) return result as IteratorResult<WaitPause, T>
                    current = caller
                    input = { resume: { kind: 'value', value: JS_VALUE_UNDEFINED, completion: result.value as BubbleUp | undefined } }
                } else if (result.value.kind === 'call') {
                    waiting.push(current)
                    current = result.value.run
                    input = {}
                } else {
                    // Only the body that runs first can pause: a function called from it is a plain one.
                    if (waiting.length > 0) throw new Error(`This code uses ${result.value.kind} in a place where the simulator can't pause yet.`)
                    return result as IteratorResult<WaitPause, T>
                }
            }
        } finally {
            this.nestedRuns--
        }
    }

    // Takes a running call off the stacks, to go on with it later: its scopes, from the one at
    // `scopeIndex` up, and the values it was working on, from `memvalHeight` up. The code that
    // called it runs on. No step is made here.
    pauseCall(scopeIndex: number, memvalHeight: number): PausedCall {
        const scopes = this.scopes.splice(scopeIndex)
        this.scopesChanged = true
        this.lastScopeIndex = scopeIndex - 1
        const memval: Memval[] = []
        while (this.memval.length > memvalHeight) memval.unshift(this.popMemval())
        return { scopes, memval }
    }

    // Puts a paused call back on top of the stacks, as it was. Says where it sits now, which
    // can be another place than before: the index of its first scope and the height of memval
    // under its values. No step is made here.
    resumeCall({ scopes, memval }: PausedCall): { scopeIndex: number, memvalHeight: number } {
        const place = { scopeIndex: this.scopes.length, memvalHeight: this.memval.length }
        this.scopes.push(...scopes)
        this.scopesChanged = true
        this.lastScopeIndex = this.scopes.length - 1
        for (const value of memval) this.pushMemval(value)
        return place
    }

    // Pauses the call that runs on top and says so in a step: the call leaves the stacks
    // (pauseCall) and stays in memory under `id`, a number of its own, until addResumeStep puts
    // it back. `scopeIndex` and `memvalHeight` say where the call sits. `value` is what it hands
    // to the code that goes on: it is on top of memval in the step, and left there.
    addPauseStep(astNode: ESTree.BaseNode, id: number, kind: PausedKind, at: 'start' | 'yield' | 'await', scopeIndex: number, memvalHeight: number, value: JSValue) {
        this.unseen++
        if (at === 'yield') this.yields++
        const { scopes, memval } = this.pauseCall(scopeIndex, memvalHeight)
        this.paused[id] = { kind, scopes, memval }
        scopes.forEach(scope => this.pausedScopes.add(scope))
        this.pausedChanged = true
        this.pushMemval(value)
        this.stepMemoryChange = { type: "pause_call", id, kind, at }
        this.addStep(astNode, EXEC_STEP_TYPE.PAUSE)
    }

    // Puts the paused call `id` back on top of the stacks and says so in a step. `how` is what
    // it goes on with. `calledBy` names who wakes it when no code writes the call, like the
    // loop of a for...of. Gives back where the call sits now. `wokenAs` says that the event loop
    // wakes it, like an async call, when it paused as a generator does: at a yield.
    addResumeStep(astNode: ESTree.BaseNode, id: number, how: Resume['kind'], isStart: boolean, calledBy?: string, wokenAs?: PausedKind): { scopeIndex: number, memvalHeight: number } {
        const { scopes, memval } = this.paused[id]
        const kind = wokenAs ?? this.paused[id].kind
        delete this.paused[id]
        scopes.forEach(scope => this.pausedScopes.delete(scope))
        this.pausedChanged = true
        const place = this.resumeCall({ scopes, memval })
        if (calledBy) this.noteExtra({ calledBy })
        this.stepMemoryChange = { type: "resume_call", id, kind, how, isStart }
        this.addStep(astNode, EXEC_STEP_TYPE.RESUME)
        return place
    }

    // Says in a step that the main program pauses at an await of its own, or goes on from it
    // (`how`). Nothing leaves the stacks: see MAIN_PAUSE_ID.
    addMainStep(astNode: ESTree.BaseNode, how: 'pause' | Resume['kind']) {
        this.stepMemoryChange = how === 'pause'
            ? { type: "pause_call", id: MAIN_PAUSE_ID, kind: 'main', at: 'await' }
            : { type: "resume_call", id: MAIN_PAUSE_ID, kind: 'main', how, isStart: false }
        this.addStep(astNode, how === 'pause' ? EXEC_STEP_TYPE.PAUSE : EXEC_STEP_TYPE.RESUME)
    }

    // Calls any function, the program's own or a built-in one, and gives back its answer.
    // `calledBy` names the built-in that makes the call, like 'map', for the views.
    callValue(callNode: ESTree.Node, called: JSValueReference, given: JSValue[], givenThis: JSValue = JS_VALUE_UNDEFINED, calledBy?: string): JSValue {
        const { fnValue: fnRef, args, thisValue } = this.resolveBound(called, given, givenThis)
        const fn = this.getHeapObject(fnRef.ref) as FunctionObject
        if (fn.native) return this.callNative(callNode, fnRef, args, thisValue, false)
        if (fn.classNode) this.throwClassCall(callNode, fn)
        this.callFunction(callNode, fnRef, args, thisValue, calledBy)
        return this.popMemval()
    }

    callNative(callNode: ESTree.Node, fnRef: JSValueReference, args: JSValue[], thisValue: JSValue, isNew: boolean): JSValue {
        const fn = this.getHeapObject(fnRef.ref) as FunctionObject
        const outer = this.nativeSite
        const conversionSite = this.conversionSite
        this.nativeSite = { node: callNode, name: fn.native as string }
        this.conversionSite = null
        // A method of texts, numbers and the like works on the plain value inside a wrapper object.
        const wraps = thisValue.type === 'reference' ? this.heap[thisValue.ref].wraps : undefined
        if (wraps !== undefined && (fn.native as string).startsWith(`${WRAPPER_NAMES[typeof wraps]}.prototype.`)) thisValue = primitive(wraps)
        try {
            return NATIVES[fn.native as string].call(this, { args, thisValue, node: callNode, isNew, callee: fnRef })
        } finally {
            this.nativeSite = outer
            this.conversionSite = conversionSite
        }
    }

    // A class that extends null has no class to set its objects up, so `new` on it fails.
    throwNullSuper(callNode: ESTree.Node, fn: FunctionObject): never {
        const name = fn.classNode?.id?.name
        return this.throwError(callNode, 'TypeError', name ? `Super constructor null of ${name} is not a constructor` : 'Super constructor null of anonymous class')
    }

    throwClassCall(callNode: ESTree.Node, fn: FunctionObject): never {
        return this.throwError(callNode, 'TypeError', `Class constructor ${fn.classNode?.id?.name ?? ''} cannot be invoked without 'new'`)
    }

    // Calls a function the program wrote. Its arguments go on memval for the views to see, the new
    // scope takes them as its parameters, and the answer is left on top of memval.
    // Says 'return' when the answer came from a return statement.
    // `beforeBody` runs once the parameters are set, before the code of the function: a class
    // constructor sets up the fields of the new object there.
    // `atEnd` runs when the code of the function is over, while its scope is still open.
    callFunction(callNode: ESTree.BaseNode, fnRef: JSValueReference, args: JSValue[], thisValue: JSValue = JS_VALUE_UNDEFINED, calledBy?: string, beforeBody?: () => void, atEnd?: () => void): BubbleUp | undefined {
        const fn = this.getHeapObject(fnRef.ref) as FunctionObject
        const node = fn.node
        if (!node) throw new Error('Only functions with code can be called this way.')
        const height = this.getMemvalHeight()
        this.openCall(callNode, fnRef, args, calledBy)

        // A generator function does not run its code now: it gives a generator to run it with.
        if (node.generator && node.async) return startAsyncGenerator.call(this, node, fnRef, thisValue, args.length)
        if (node.generator) return startGenerator.call(this, node, fnRef, thisValue, args.length)
        // The code of the function runs on its own, not as a part of the built-in that called it.
        const nativeSite = this.nativeSite
        const conversionSite = this.conversionSite
        this.nativeSite = null
        this.conversionSite = null
        try {
            // An async function runs up to its first await. Its answer is a promise.
            if (node.async) {
                callAsync.call(this, callNode as ESTree.Node, this.runBody(node, fnRef, thisValue, beforeBody), height)
                return undefined
            }
            // A plain function runs to its end before the code that called it goes on.
            this.callDepth++
            try {
                return this.runToEnd(this.runBody(node, fnRef, thisValue, beforeBody, atEnd))
            } finally {
                this.callDepth--
            }
        } finally {
            this.nativeSite = nativeSite
            this.conversionSite = conversionSite
        }
    }

    // A call written in the code, like add(1, 2) or user.greet(), of a function the program
    // wrote. Like callFunction, but the body does not run inside this call: it is handed to
    // whoever runs the code (see drive), which sends back how it ended.
    *callDirect(callNode: ESTree.BaseNode, fnRef: JSValueReference, args: JSValue[], thisValue: JSValue): Run<BubbleUp | undefined> {
        const node = (this.getHeapObject(fnRef.ref) as FunctionObject).node
        // A generator or an async function gives its answer back at once, and runs on its own later.
        if (!node || node.generator || node.async) return this.callFunction(callNode, fnRef, args, thisValue)
        this.openCall(callNode, fnRef, args)
        this.callDepth++
        try {
            const answer = yield { kind: 'call', run: this.runBody(node, fnRef, thisValue) }
            return answer.completion
        } finally {
            this.callDepth--
        }
    }

    // The step of a call: the arguments are on memval for the views to see, then the function.
    // A call too deep inside other calls fails here, the way JavaScript itself stops a function
    // that calls itself without end.
    private openCall(callNode: ESTree.BaseNode, fnRef: JSValueReference, args: JSValue[], calledBy?: string) {
        if (this.callDepth >= this.limits.maxCallDepth || this.nestedRuns >= MAX_NESTED_RUNS) {
            this.throwError(callNode, 'RangeError', 'Maximum call stack size exceeded')
        }
        args.forEach(arg => this.pushMemval(arg))
        this.pushMemval(primitive(args.length))
        this.pushMemval(fnRef)
        if (calledBy) this.noteExtra({ calledBy })
        this.addStep(callNode, EXEC_STEP_TYPE.FUNCTION_CALL)
        this.popMemval()
    }

    // The run of a function's code in a scope of its own, from its parameters to its answer,
    // which it leaves on top of memval. Says 'return' when the answer came from a return statement.
    // `beforeBody` runs once the parameters are set, as a plain function or as a generator.
    *runBody(node: ESTree.Function, fnRef: JSValueReference, thisValue: JSValue, beforeBody?: (this: Simulator) => Run | void, atEnd?: () => void): Run<BubbleUp | undefined> {
        const fn = this.getHeapObject(fnRef.ref) as FunctionObject
        const body = node.body
        const options: TraverseASTOptions = { strict: fn.strict, ...(node.generator ? { generator: true, asyncGenerator: node.async } : null) }
        const isArrow = node.type === 'ArrowFunctionExpression'
        // Code that is not strict always gets an object as `this`: a plain value is wrapped in one.
        if (!isArrow && !fn.strict && thisValue.type === 'primitive' && thisValue.value !== undefined && thisValue.value !== null) {
            thisValue = this.createWrapper(thisValue.value as Wrapped)
        }
        try {
            yield* this.runInScope(body, SCOPE_KIND.FUNCTION, fn.scopeId, function* () {
                this.scopeCallees[this.getCurrentScope().id] = fnRef.ref
                if (!isArrow) {
                    const scopeId = this.getCurrentScope().id
                    this.scopeFunctions[scopeId] = fnRef.ref
                    if (this.nextNewTarget !== undefined) {
                        this.scopeNewTargets[scopeId] = this.nextNewTarget
                        // A class that extends another has no `this` until its constructor calls super().
                        if (fn.classNode?.superClass) this.awaitingSuper.add(scopeId)
                    }
                }
                this.nextNewTarget = undefined
                const ownClass = fn.classNode ? fnRef.ref : fn.memberOf
                if (ownClass !== undefined) this.noteClassScope(ownClass)
                yield* this.bindParameters(node, fnRef, options)
                if (body.type === 'BlockStatement') {
                    hoistDeclarations.call(this, body.body, { isFunctionScope: true, strict: fn.strict })
                }
            }, function* () {
                const before = beforeBody?.call(this)
                if (before) yield* before
                try {
                    if (body.type === 'BlockStatement') {
                        yield* this.runStatements(body.body, options)
                    } else {
                        // The answer of an arrow function without { } is all its code: its card
                        // has just opened, so no step needs to say that the work starts.
                        if (!this.takesNoStep(body)) this.startValue(body)
                        yield* this.traverseShown(body, options)
                    }
                } catch (bubbleUp) {
                    if (bubbleUp === BUBBLE_UP_TYPE.RETURN) atEnd?.()
                    throw bubbleUp
                }
                atEnd?.()
            }, isArrow ? undefined : thisValue)
            if (body.type === 'BlockStatement') {
                this.pushMemval(JS_VALUE_UNDEFINED)
            }
            return undefined
        } catch (bubbleUp) {
            if (bubbleUp === BUBBLE_UP_TYPE.RETURN) return bubbleUp
            throw bubbleUp
        }
    }

    // Whether `new` works on this value: classes, functions written with `function`, and some built-ins.
    isConstructor(value: JSValue): value is JSValueReference {
        if (!this.isCallable(value)) return false
        const fn = this.heap[value.ref] as FunctionObject
        if (fn.bound) return this.isConstructor({ type: 'reference', ref: fn.bound.target })
        if (fn.native) return CONSTRUCTORS.includes(fn.native)
        if (fn.classNode) return true
        return fn.node?.type !== 'ArrowFunctionExpression' && !fn.node?.generator && fn.homeObject === undefined
    }

    // new F(args): makes a new object that takes its methods from F.prototype, lets F set it up,
    // and gives it back.
    construct(callNode: ESTree.Node, called: JSValueReference, given: JSValue[]): JSValue {
        const { fnValue: fnRef, args } = this.resolveBound(called, given, JS_VALUE_UNDEFINED)
        const fn = this.getHeapObject(fnRef.ref) as FunctionObject
        if (fn.native) return this.callNative(callNode, fnRef, args, JS_VALUE_UNDEFINED, true)
        const prototype = this.readProperty(fnRef, 'prototype')
        const instance = this.createObject({}, prototype.type === 'reference' ? prototype.ref : undefined)
        return this.initializeInstance(callNode, fnRef, instance, args, called.ref)
    }

    // Lets a class (and the classes it extends) or a function set up a new object.
    // `newTarget` is what `new` was used on: the class itself, or one that extends it.
    initializeInstance(callNode: ESTree.Node, fnRef: JSValueReference, instance: JSValueReference, args: JSValue[], newTarget: HeapRef = fnRef.ref): JSValue {
        const fn = this.getHeapObject(fnRef.ref) as FunctionObject
        if (fn.native) {
            // class MyError extends Error: the built-in part gives the object its message.
            const made = this.callNative(callNode, fnRef, args, instance, true)
            if (made.type === 'reference') {
                const source = this.heap[made.ref]
                // class Stack extends Map: the new object is a Map too, with the entries it was given.
                const target = this.heap[instance.ref]
                if (source.type === HEAP_OBJECT_TYPE.OBJECT && source.kind && target.type === HEAP_OBJECT_TYPE.OBJECT) target.kind = source.kind
                for (const key of Object.keys(source.properties)) {
                    this.writeProperty(instance.ref, key, source.properties[key])
                    this.setFlags(instance.ref, key, source.flags?.[key])
                }
                if (source.trace) target.trace = source.trace
            }
            return instance
        }
        const parent = fn.classNode?.superClass && typeof fn.proto === 'number' ? { type: 'reference', ref: fn.proto } as const : null
        if (fn.node) {
            this.nextNewTarget = newTarget
            let leftWithoutSuper = false
            const bubbleUp = this.callFunction(callNode, fnRef, args, instance, undefined, parent ? undefined : () => this.initializeFields(fn, instance), () => {
                leftWithoutSuper = this.isAwaitingSuper()
            })
            const answer = this.popMemval()
            if (bubbleUp === BUBBLE_UP_TYPE.RETURN && answer.type === 'reference') return answer
            if (leftWithoutSuper) {
                this.throwError(callNode, 'ReferenceError', "Must call super constructor in derived class before accessing 'this' or returning from derived constructor")
            }
            return instance
        }
        // A class without a constructor: the class it extends sets the object up first.
        if (fn.extendsNull) this.throwNullSuper(callNode, fn)
        if (parent) this.initializeInstance(callNode, parent, instance, args, newTarget)
        this.runFieldInitializers(fnRef, instance)
        return instance
    }

    // What a class gives a new object before the code of its constructor runs: first its
    // #private methods, then its fields like `count = 0`, in the order they are written.
    // Runs where `this` is the object.
    initializeFields(fn: FunctionObject, instance: JSValueReference) {
        this.installPrivateMethods(fn, instance)
        for (const member of fn.members ?? []) {
            if (member.kind !== 'field') continue
            this.addExecutingStep(member.node)
            let value: JSValue = JS_VALUE_UNDEFINED
            if (member.node.value) {
                // The value of a field cannot pause: JavaScript allows no await or yield there.
                this.runToEnd(this.traverseExec(member.node.value, { strict: true }))
                value = this.popMemval()
            }
            this.writeProperty(instance.ref, member.key, value)
            this.addExecutedStep(member.node)
        }
    }

    // The #private methods, getters and setters of a class belong to each object it makes.
    // They are there from the start, without a step: nothing a beginner sees changes.
    private installPrivateMethods(fn: FunctionObject, instance: JSValueReference) {
        const change = this.stepMemoryChange
        for (const member of fn.members ?? []) {
            if (member.kind === 'field') continue
            if (member.kind === 'method') {
                this.writeProperty(instance.ref, member.key, { type: 'reference', ref: member.fn })
                this.setFlags(instance.ref, member.key, { readonly: true })
            } else {
                this.defineAccessor(instance.ref, member.key, member.kind, member.fn)
            }
        }
        this.stepMemoryChange = change
    }

    // Sets up the fields of a class without a constructor, in a scope of their own where `this`
    // is the new object.
    runFieldInitializers(fnRef: JSValueReference, instance: JSValueReference) {
        const fn = this.getHeapObject(fnRef.ref) as FunctionObject
        const classNode = fn.classNode
        if (!classNode || !fn.members?.some(member => member.kind === 'field')) {
            this.installPrivateMethods(fn, instance)
            return
        }
        this.runToEnd(this.runInScope(classNode.body, SCOPE_KIND.BLOCK, fn.scopeId, () => this.noteClassScope(fnRef.ref), () => this.initializeFields(fn, instance), instance))
    }

    // The name of a method or field that is written out, like `greet` in greet() { … }.
    getMemberKey(member: ESTree.MethodDefinition | ESTree.PropertyDefinition | ESTree.Property): string {
        if (member.key.type === 'Identifier') return member.key.name
        return String((member.key as ESTree.Literal).value)
    }

    // Takes the arguments off memval and gives each parameter its value.
    *bindParameters(node: ESTree.Function, fnRef: JSValueReference, options: TraverseASTOptions): Run {
        const count = this.popMemval()
        const args: JSValue[] = []
        const total = count.type === 'primitive' && typeof count.value === 'number' ? count.value : 0
        for (let i = 0; i < total; i++) args.unshift(this.popMemval())

        // A named function expression can call itself by its name.
        if (node.type === 'FunctionExpression' && node.id) {
            this.newDeclaration(node.id.name, fnRef, DECLARATION_TYPE.FUNCTION, this.lastScopeIndex)
        }
        // `arguments`: every value the function was called with, for a function that asks for them.
        if (node.type !== 'ArrowFunctionExpression' && usesArguments(node)) {
            this.newDeclaration('arguments', this.createArray([...args]), DECLARATION_TYPE.VAR, this.lastScopeIndex)
        }
        for (const [position, param] of node.params.entries()) {
            if (param.type === 'RestElement') {
                this.createHeapObject({ elements: args.slice(position) })
                yield* this.bindPattern(param.argument, { type: 'reference', ref: this.lastRef }, options, this.declareParameter)
                continue
            }
            yield* this.bindPattern(param, args[position] ?? JS_VALUE_UNDEFINED, options, this.declareParameter)
        }
    }

    declareParameter = (name: string, value: JSValue) => {
        this.newDeclaration(name, value, DECLARATION_TYPE.PARAM, this.lastScopeIndex)
    }

    // Gives every name in a pattern its part of `value`: `x`, `x = 1`, `[a, b]`, `{ name, age }`.
    *bindPattern(pattern: ESTree.Pattern, value: JSValue, options: TraverseASTOptions, bind: (name: string, value: JSValue) => void): Run {
        switch (pattern.type) {
            case 'Identifier':
                bind(pattern.name, value)
                return
            case 'AssignmentPattern': {
                let actual = value
                if (value.type === 'primitive' && value.value === undefined) {
                    yield* this.traverseExec(pattern.right, options)
                    actual = this.popMemval()
                }
                yield* this.bindPattern(pattern.left, actual, options, bind)
                return
            }
            case 'ArrayPattern': {
                // Only as many items as the pattern has names are taken, so a generator that
                // never ends can fill one.
                const takesAll = pattern.elements.some(element => element?.type === 'RestElement')
                const items = this.iterate(pattern, value, 'the pattern', takesAll ? Infinity : pattern.elements.length)
                for (const [position, element] of pattern.elements.entries()) {
                    if (!element) continue
                    if (element.type === 'RestElement') {
                        this.createHeapObject({ elements: items.slice(position) })
                        yield* this.bindPattern(element.argument, { type: 'reference', ref: this.lastRef }, options, bind)
                        break
                    }
                    yield* this.bindPattern(element, items[position] ?? JS_VALUE_UNDEFINED, options, bind)
                }
                return
            }
            case 'ObjectPattern': {
                if (value.type === 'primitive' && (value.value === undefined || value.value === null)) {
                    const first = pattern.properties[0]
                    const what = first?.type === 'Property' && !first.computed && first.key.type === 'Identifier' ? `property '${first.key.name}' of ` : ''
                    this.throwError(pattern, 'TypeError', `Cannot destructure ${what}'${this.toString(value)}' as it is ${this.toString(value)}.`)
                }
                const used: string[] = []
                for (const property of pattern.properties) {
                    if (property.type === 'RestElement') {
                        const rest: Record<string, JSValue> = {}
                        for (const key of this.getKeys(value)) {
                            if (!used.includes(key)) rest[key] = this.readProperty(value, key, property)
                        }
                        this.createHeapObject({ properties: rest })
                        yield* this.bindPattern(property.argument, { type: 'reference', ref: this.lastRef }, options, bind)
                        continue
                    }
                    let key: string
                    if (property.computed) {
                        yield* this.traverseExec(property.key, options)
                        key = this.toPropertyKey(this.popMemval())
                    } else {
                        key = property.key.type === 'Identifier' ? property.key.name : String((property.key as ESTree.Literal).value)
                    }
                    used.push(key)
                    yield* this.bindPattern(property.value, this.readProperty(value, key, property), options, bind)
                }
                return
            }
            case 'MemberExpression': {
                // [list[i], list[j]] = [list[j], list[i]]: the value goes into a property.
                yield* this.traverseExec(pattern.object as ESTree.Expression, options)
                let key: string
                if (pattern.computed) {
                    yield* this.traverseExec(pattern.property as ESTree.Expression, options)
                    key = this.toPropertyKey(this.popMemval())
                } else {
                    key = (pattern.property as ESTree.Identifier).name
                }
                const object = this.popMemval()
                if (object.type === 'primitive' && (object.value === undefined || object.value === null)) {
                    this.throwError(pattern, 'TypeError', `Cannot set properties of ${String(object.value)} (setting '${key}')`)
                }
                if (object.type === 'reference') this.writeProperty(object.ref, key, value)
                return
            }
            default:
                throw new Error(`This code uses ${pattern.type}, which the simulator can't run yet.`)
        }
    }

    /* Iteration */
    // Starts going through the items of a value, one at a time: see iteration.ts.
    openIteration(node: ESTree.Node, value: JSValue, calledBy: string): Iteration {
        return openIteration.call(this, node, value, calledBy)
    }

    // The items of an array, the letters of a text or what an iterator hands out, as a list:
    // all of them, or the first `limit`. `calledBy` says who asks, for the views.
    iterate(node: ESTree.Node, value: JSValue, calledBy = 'the spread', limit = Infinity): JSValue[] {
        return collectItems.call(this, node, value, calledBy, limit)
    }

    // An iterator object of JavaScript's own. What it does is kept beside the heap, by its ref.
    // The views name it by `label` and do not draw it as an object with keys.
    createNativeIterator(prototype: string, label: 'iterator' | 'generator', iterator: NativeIterator): JSValueReference {
        const object = this.createObject({}, this.prototypes[prototype])
        this.heap[object.ref].made = label
        this.iterators.set(object.ref, iterator)
        return object
    }

    getNativeIterator(ref: HeapRef): NativeIterator | undefined {
        this.unseen++
        return this.iterators.get(ref)
    }

    // The object of an async generator: what next(), return() and throw() do is kept beside
    // the heap too. The views name it as they name a generator.
    createNativeAsyncIterator(iterator: NativeAsyncIterator): JSValueReference {
        const object = this.createObject({}, this.prototypes['AsyncGenerator.prototype'])
        this.heap[object.ref].made = 'generator'
        this.asyncIterators.set(object.ref, iterator)
        return object
    }

    getNativeAsyncIterator(ref: HeapRef): NativeAsyncIterator | undefined {
        this.unseen++
        return this.asyncIterators.get(ref)
    }

    /* Helper Functions */
    hasUseStrict(statements: (ESTree.Statement | ESTree.Directive | ESTree.ModuleDeclaration)[]): boolean {
        for (const statement of statements) {
            if (statement.type !== 'ExpressionStatement' || statement.expression.type !== 'Literal') return false
            if (statement.expression.value === 'use strict') return true
        }
        return false
    }

    // The key of a property named by `value`: its text, or for a symbol the key of that symbol.
    toPropertyKey(value: JSValue): string {
        if (value.type === 'primitive' && typeof value.value === 'symbol') return this.getSymbolKey(value.value)
        return this.toString(value)
    }

    /* Coercion */
    toBoolean(jsValue: JSValue): boolean {
        return coerceHandlers.toBoolean.call(this, jsValue)
    }
    toNumber(jsValue: JSValue): number {
        return coerceHandlers.toNumber.call(this, jsValue)
    }
    toInt32(jsValue: JSValue): number {
        return coerceHandlers.toInt32.call(this, jsValue)
    }
    toUint32(jsValue: JSValue): number {
        return coerceHandlers.toUint32.call(this, jsValue)
    }
    toString(jsValue: JSValue): string {
        return coerceHandlers.toString.call(this, jsValue)
    }
    toPrimitive(jsValue: JSValue, hint?: 'number' | 'string'): PrimitiveValue {
        return coerceHandlers.toPrimitive.call(this, jsValue, hint)
    }

    // An object as a plain value for the code at `node`: the object's own toString() or
    // valueOf(), when the program wrote one, is called from there. Any other value stays as it is.
    toPrimitiveAt(node: ESTree.Node, value: JSValue, hint?: 'number' | 'string'): JSValue {
        if (value.type === 'primitive') return value
        return this.atSite(node, () => primitive(this.toPrimitive(value, hint)))
    }

    // Does `work` with `node` as the place where a method that JavaScript calls on its own is
    // called from, like toString() for + or [Symbol.hasInstance]() for instanceof.
    atSite<T>(node: ESTree.Node, work: () => T): T {
        const outer = this.conversionSite
        this.conversionSite = node
        try {
            return work()
        } finally {
            this.conversionSite = outer
        }
    }

    // Where a conversion happens: the code that asked for it, or the built-in that runs now.
    private getConversionSite(): ESTree.Node {
        return this.conversionSite ?? this.nativeSite?.node ?? this.steps[this.steps.length - 1].node as ESTree.Node
    }

    // Calls the method an object is turned into a plain value with. No code writes this call:
    // JavaScript makes it, or the built-in that needs the value. The views show it as `name`.
    callConversion(name: string, method: JSValueReference, target: JSValue, args: JSValue[]): JSValue {
        const site = this.getConversionSite()
        const calledBy = this.conversionSite || !this.nativeSite ? 'JavaScript' : shortNative(this.nativeSite.name)
        const fn = this.getHeapObject(method.ref) as FunctionObject
        if (fn.node && !fn.classNode) this.noteCalledAs(name)
        return this.callValue(site, method, args, target, calledBy)
    }

    throwConversionError(message: string): never {
        return this.throwError(this.getConversionSite(), 'TypeError', message)
    }
    binaryOperatorHandler(operator: ESTree.BinaryOperator, left: JSValue, right: JSValue): JSValuePrimitive {
        return coerceHandlers.binaryOperator.call(this, operator, left, right)
    }
    needsRightSide(operator: ESTree.LogicalOperator, left: JSValue): boolean {
        return coerceHandlers.needsRightSide.call(this, operator, left)
    }
    updateOperatorHandler(operator: ESTree.UpdateOperator, operand: JSValue, isPrefix: boolean): { newValue: JSValue, returnValue: JSValue } {
        return coerceHandlers.updateOperator.call(this, operator, operand, isPrefix)
    }
    unaryOperatorHandler(operator: ESTree.UnaryOperator, operand: JSValue): JSValue {
        return coerceHandlers.unaryOperator.call(this, operator, operand)
    }
}

export default Simulator
