import type Simulator from "@/core/simulator"
import * as ESTree from "estree"

// ----- Memory Model -----
export const JS_VALUE_TDZ = { type: "primitive", value: "not_initialized" } as const
export const JS_VALUE_UNDEFINED = { type: "primitive", value: undefined } as const
export const JS_VALUE_NAN = { type: "primitive", value: NaN } as const
// A position of an array that holds no item, as the middle of [1, , 3], the positions of
// Array(3), or what `delete list[1]` leaves. Code that reads it gets undefined, but it is not an
// item: forEach skips it and `1 in list` is false. It lives only in the `elements` of an array.
// A value that leaves the array is plain undefined (see pushMemval and createArray).
export const JS_VALUE_HOLE = { type: "primitive", value: undefined, hole: true } as const

export type PrimitiveValue = ESTree.Literal["value"] | symbol
export type HeapRef = number

// `hole` marks an empty position of an array: see JS_VALUE_HOLE.
export type JSValuePrimitive = { type: "primitive"; value: PrimitiveValue; hole?: true }
export type JSValueReference = { type: "reference"; ref: HeapRef }
export type JSValue = JSValuePrimitive | JSValueReference

export const isHole = (value: JSValue | undefined): boolean => value !== undefined && value.type === 'primitive' && value.hole === true
// Consider adding symbol/bigint if needed by the code you simulate

// ----- Heap Object -----

export const HEAP_OBJECT_TYPE = {
    OBJECT: "object",
    ARRAY: "array",
    FUNCTION: "function",
} as const

// What is special about one property. A property without flags is a plain one: anyone can
// read it, change it, list it and remove it.
export type PropertyFlags = {
    // The property is a getter and/or a setter: functions that run when it is read or written.
    // Its place in `properties` holds undefined.
    accessor?: boolean
    get?: HeapRef
    set?: HeapRef
    // for...in, Object.keys and the like skip it (not enumerable)
    hidden?: boolean
    // its value cannot be changed (not writable)
    readonly?: boolean
    // it cannot be removed or defined again (not configurable)
    fixed?: boolean
}

// How far an object is closed for changes. 'closed': no new properties (Object.preventExtensions).
// 'sealed': also none can be removed. 'frozen': also no value can change.
export type Locked = 'closed' | 'sealed' | 'frozen'

// What a class gives every new object before the code of its constructor runs.
export type ClassMember =
    // a field like `count = 0`, with its name worked out when the class was made
    | { kind: 'field', key: string, node: ESTree.PropertyDefinition }
    // a #private method, getter or setter
    | { kind: 'method' | 'get' | 'set', key: string, fn: HeapRef }

// A plain value that an object can be put around: see `wraps`.
export type Wrapped = string | number | boolean | symbol | bigint

interface BaseObject {
    // Under a text: a property. Under a special key (see keys.ts): a property named by a symbol,
    // a #private field, an entry of a Map or Set.
    properties: Record<string, JSValue>
    // The flags of the properties that are not plain ones. Never changed in place: a change
    // makes a new record, so the steps can share it.
    flags?: Record<string, PropertyFlags>
    locked?: Locked
    // the object it takes missing properties from (its prototype). Left out: the usual one for its
    // type (Array.prototype for arrays, ...). null: none at all.
    proto?: HeapRef | null
    // set on objects JavaScript itself provides, like 'Math' or 'Array.prototype.push'.
    // They live at negative refs and the views leave them out.
    builtin?: string
    // set on an error: the functions that ran when it was made, the innermost first
    trace?: string[]
    // set on a promise: whether it has its value yet
    promise?: PromiseState
    // set on a promise: the code that made it, like the call of then or of an async function
    origin?: ESTree.Node
    // other values this object keeps alive, which are not its properties: the callbacks that
    // wait for a promise, the promise a resolve function belongs to
    holds?: JSValue[]
    // a regular expression like /\d+/g: what it looks for, and where its next search starts
    regex?: RegExpSlot
    // set on the object that `new Number(5)`, `new String("a")`, `new Boolean(false)` or
    // `Object(1)` makes: the plain value it wraps
    wraps?: Wrapped
    // a Date: its moment, in milliseconds since the start of 1970. NaN for a date that is not valid.
    date?: number
    // a formatter of Intl, like new Intl.NumberFormat("en-US"): what it was made with
    intl?: IntlSlot
    // set on an iterator or a generator of JavaScript's own, which a call like list.entries()
    // or a generator function gives. The views show it by this word, not as an object with keys.
    made?: 'iterator' | 'generator'
}

export type IntlKind = 'NumberFormat' | 'DateTimeFormat' | 'Collator' | 'PluralRules' | 'ListFormat' | 'RelativeTimeFormat'

// What a formatter of Intl keeps. It is never changed after it is made.
export type IntlSlot = {
    kind: IntlKind
    // as JavaScript's own data: "en-US" or ["de", "en"], and the options object
    locales: unknown
    options: unknown
    // the language it writes in, as JavaScript read `locales`: "en-US". The one of this computer when none is given.
    locale: string
    // the function its `format` (or `compare`) gives: it works without its formatter in front
    bound?: HeapRef
}

// What a regular expression object holds. It is never changed in place: a new one takes its place.
export type RegExpSlot = {
    source: string
    flags: string
    lastIndex: number
}

interface Object extends BaseObject {
    type: typeof HEAP_OBJECT_TYPE.OBJECT
    // a Map, Set, WeakMap or WeakSet: its entries are in `properties`, under entry keys
    kind?: CollectionKind
}

export type CollectionKind = 'map' | 'set' | 'weakmap' | 'weakset'
export type PlainObject = Object

export interface ArrayObject extends BaseObject {
    type: typeof HEAP_OBJECT_TYPE.ARRAY
    elements: JSValue[]
}

export interface FunctionObject extends BaseObject {
    type: typeof HEAP_OBJECT_TYPE.FUNCTION
    // the code of the function. null for a built-in function, and for a class without a constructor.
    node: ESTree.Function | null
    // the scope the function was written in: it looks up names there, even after that scope has ended
    scopeId: number
    strict: boolean
    // a built-in function: the name of what it runs, like 'Math.max'
    native?: string
    // a class: its code
    classNode?: ESTree.Class
    // a method or constructor: the object it belongs to (a class's prototype, or the class for static
    // methods), where `super` starts looking
    homeObject?: HeapRef
    // a method, getter or setter of a class: that class. Its code can use the class's #private names.
    memberOf?: HeapRef
    // a class: the #private names it declares
    privateNames?: string[]
    // a class: what each new object gets before the constructor's code runs
    members?: ClassMember[]
    // a class written as `class A extends null`
    extendsNull?: boolean
    // the name it got from the variable it was first put in, like `add` in const add = () => …
    name?: string
    // made by bind(): the function it calls, with the `this` and the first arguments it always gets
    bound?: { target: HeapRef, thisValue: JSValue, args: JSValue[] }
}

export type HeapObject = Object | ArrayObject | FunctionObject

export type Heap = Record<HeapRef, HeapObject>

// ----- Promises and queues -----
// A promise stands for a value that comes later. It is pending until it gets that value
// (fulfilled) or an error (rejected). After that it never changes again.
export type PromiseState =
    | { status: 'pending' }
    | { status: 'fulfilled' | 'rejected', value: JSValue }

// Something that waits to run later, in a queue.
export type QueuedJob = {
    id: number
    // then, catch, finally: a callback given to a promise. await: the rest of an async function.
    // timeout, interval: the callback of a timer. microtask: a function given to queueMicrotask.
    // pass: nobody's callback, the value or the error only moves on to the next promise.
    // thenable: a promise that was given another promise asks that one for its value.
    // item: an item of a plain list moves on to the `for await` loop that waits for it.
    // yield: an async generator hands over the item it yielded, to whoever asked for it.
    // close: an async generator that is not running was told to stop, and says that it is done.
    kind: 'then' | 'catch' | 'finally' | 'await' | 'timeout' | 'interval' | 'microtask' | 'pass' | 'thenable' | 'item' | 'yield' | 'close'
    // where in the code it was set up: the call of then or setTimeout, the await
    node: ESTree.Node
    // how the promise it waited for ended, and with what
    status?: 'fulfilled' | 'rejected'
    value?: JSValue
    // the function of the program that will run
    fn?: JSValueReference
    // await: the promise of the async call that goes on (the id of its paused call).
    // yield, close: the async generator (the id of its paused call too)
    promise?: HeapRef
    // item: what the `for await` loop waits for. Its next item, the news that the list has none
    // left, or, when the loop is left early, the list to hear of it. Only an item has a `value`.
    loopWait?: 'item' | 'none' | 'leave'
    // a timer: what its callback is given, the wait that was asked for and the time it runs at,
    // both in milliseconds of the simulator's clock
    args?: JSValue[]
    delay?: number
    time?: number
}

// What waits to run, at a step. Both lists are in the order they will run.
export type Queues = {
    // the microtask queue: promise jobs. They all run before the next timer.
    jobs: QueuedJob[]
    timers: QueuedJob[]
    // what the event loop took from a queue and runs now. Left out while the main program runs.
    running?: QueuedJob
    // the simulator's time in milliseconds. It jumps to the time of the next timer when nothing else is left to run.
    clock: number
}

// ----- Scope -----
export type ScopeType = "global" | "function" | "block"

export const DECLARATION_TYPE = {
    VAR: "var",
    LET: "let",
    CONST: "const",
    FUNCTION: "function",
    CLASS: "class",
    PARAM: "param",
    GLOBAL: "global",
} as const
export type DeclarationType = 'var' | 'let' | 'const' | 'function' | 'class' | 'param' | 'global'

// Represents a single activation record (scope) on the call stack
export type VariableValue = {
    declarationType: DeclarationType,
    value: JSValue,
}

export type Scope = {
    // stays the same while the scope lives, even when other scopes open and close around it
    id: number
    // the scope around it in the code (not the one that called it), where names not found here are looked up
    parentId: number | null
    type: ScopeType
    variables: Record<string, VariableValue> // Maps variable names to their values (primitive or reference)
    thisValue?: JSValue // The 'this' binding for this scope
}

export const SCOPE_KIND = {
    PROGRAM: "program",
    FUNCTION: "function",
    BLOCK: "block",
    TRY: "try",
    CATCH: "catch",
    FINALLY: "finally",
    CONDITIONAL: "conditional",
    LOOP: "loop",
} as const
export type ScopeKind = "program" | "function" | "try" | "catch" | "finally" | "conditional" | "loop" | "block"

export type Declaration = {
    declarationType: DeclarationType,
    variableName: string,
    initialValue: JSValue,
    scopeIndex: number
}

// ----- Memory Change -----
export type MemoryChange =
    | { type: "none" }
    | {
        type: "declaration"
        declarations: Declaration[]
        // Declaration implies an initial JSValue (primitive undefined or a function reference)
    }
    | {
        type: "write_variable"
        scopeIndex: number // Index in the memorySnapshot.scopes array, or -1 for a scope that has ended
        scopeId: number // The id of the scope, also when it has ended
        variableName: string
        value: JSValue // The new JSValue being assigned
    }
    | {
        type: "create_heap_object" // When an object/array/function is allocated
        ref: HeapRef
        value: HeapObject
    }
    | {
        type: "write_property"
        ref: HeapRef
        property: string | number
        value: JSValue // The new JSValue being assigned
    }
    | {
        type: "delete_property"
        ref: HeapRef // Reference to the HeapObject
        property: string | number // Property name or array index being deleted
    }
    | {
        type: "push_scope"
        kind: ScopeKind
        scope: Scope
        // The names a loop or a block sets up as it opens: it does both in this one step.
        declarations?: Declaration[]
    }
    | {
        type: "pop_scope"
        kind: ScopeKind
        scopeIndex: number // Index in the memorySnapshot.scopes array
    }
    | {
        // A call pauses: its scopes leave memorySnapshot.scopes for memorySnapshot.paused[id]
        type: "pause_call"
        id: number
        kind: PausedKind | 'main'
        // where it pauses: before its first line, at a yield, at an await
        at: 'start' | 'yield' | 'await'
    }
    | {
        // A paused call goes on: its scopes are back on top of memorySnapshot.scopes
        type: "resume_call"
        id: number
        kind: PausedKind | 'main'
        // what it goes on with: a value, an error thrown where it paused, or an answer to return from there
        how: Resume['kind']
        // true the first time, when it starts from its first line
        isStart: boolean
    }

// ----- Paused calls -----
// A call that has paused in the middle and can go on later: a generator between two next()
// calls, a function that waits at an await.
// A step also knows 'main': the main program at an await of its own. It stays on the stacks
// while it waits, under MAIN_PAUSE_ID, and what the event loop runs meanwhile sits on top of it.
export type PausedKind = 'generator' | 'async'

// The number the main program pauses under. No promise or generator has it.
export const MAIN_PAUSE_ID = -1

export type Paused = {
    kind: PausedKind
    // its scopes as they were on the stack, the function's own first
    scopes: Scope[]
    // the values of the line it paused in
    memval: Memval[]
}

// ----- Memval -----
export type Memval = JSValue
// kind: "operand" | "evaluated" | "thrown" | "returned"

export type MemvalChange = {
    type: "push" | "pop"
    value: JSValue
}

// ----- Console -----
export type ConsoleEntry = {
    // 'table' is console.table: its values are the rows and, when given, the list of columns.
    // 'dialog' is a box of the browser, alert, prompt or confirm: its values are the message,
    // which of the three it is and, for prompt and confirm, the answer.
    type: "log" | "error" | 'info' | 'warn' | 'debug' | 'table' | 'dialog',
    values: JSValue[]
    // how many groups (console.group) are open around the line: it is moved in that far
    indent?: number
}

// ----- Bubble Up -----
export const BUBBLE_UP_TYPE = {
    RETURN: 'return',
    THROW: 'throw',
    BREAK: 'break',
    CONTINUE: 'continue',
} as const
export type BubbleUp = 'return' | 'throw' | 'break' | 'continue'

// ----- Execution Step -----
export const EXEC_STEP_TYPE = {
    SCRIPT_EXECUTION: 'script_execution',
    PUSH_SCOPE: 'push_scope',
    POP_SCOPE: 'pop_scope',
    FUNCTION_CALL: 'function_call',
    HOISTING: 'hoisting',
    EXECUTING: 'executing',
    EXECUTED: 'executed',
    EVALUATING: 'evaluating',
    EVALUATED: 'evaluated',
    PAUSE: 'pause',
    RESUME: 'resume',
    SCRIPT_EXECUTED: 'script_executed',
    // a job that waited in a queue starts to run
    JOB: 'job',
    // a promise gets its value or its error, or starts to wait for another promise
    SETTLE: 'settle',
} as const
export type ExecStepType =
    | 'script_execution'
    | 'push_scope'
    | 'pop_scope'
    | 'function_call'
    | 'hoisting'
    | 'executing'
    | 'executed'
    | 'evaluating'
    | 'evaluated'
    | 'pause'
    | 'resume'
    | 'script_executed'
    | 'job'
    | 'settle'

// Why the simulator stopped a program in the middle: left alone, it would not end, or not soon.
export type RunStop = {
    // 'same': a loop went around again and again and nothing changed, so it can never end.
    // 'steps': the run got as long as the simulator follows a program.
    // 'memory': the steps keep more of memory than the simulator has room for.
    reason: 'same' | 'steps' | 'memory'
    // the loop that kept the program going, when there is one, and the rounds it had started
    loop?: { node: ESTree.Node, rounds: number }
    // for 'memory', when calls that wait inside each other fill the steps: how many wait
    calls?: number
}

// Represents a single step in the code execution simulation
export type ExecStep = {
    index: number // Sequential step index
    node: ESTree.BaseNode // The primary AST node associated with this step
    type: ExecStepType
    scopeIndex: number // Index into memorySnapshot.scopes for the *active* scope
    // Snapshot of the entire memory state *after* this step's change. Steps share the parts of
    // it that did not change between them, so never change a snapshot: read it only.
    memorySnapshot: {
        scopes: Scope[] // The call stack (array of Scope objects)
        // The scopes that have ended while a function written in them could still be reached,
        // by id: that function can still read and change their variables (a closure).
        ended: Record<number, Scope>
        // The calls that have paused and can go on later, each under a number of its own (for
        // a generator, the ref of its generator object). Their scopes are not in `scopes`.
        paused: Record<number, Paused>
        // The heap storing shared objects/arrays/functions. Its own keys are the program's
        // objects; heap[ref] also finds the built-ins (at negative refs).
        heap: Heap
        memval: Memval[] // TODO: MemValNew
        // What waits to run later: promise jobs and timers.
        queues: Queues
    }
    memoryChange: MemoryChange // Description of the memory effect of this step
    memvalChanges: MemvalChange[] // The memvals that were added or removed in this step
    // What this step printed with console.log and the like. Left out when it printed nothing.
    consoleAdded?: ConsoleEntry[]
    bubbleUp?: BubbleUp
    // where the name read in this step was found: index into memorySnapshot.scopes, or -1 when
    // it lives in a scope that has ended (kept alive by a function written inside it), and the
    // id of that scope
    lookup?: { name: string, scopeIndex: number, scopeId: number }
    // on the last step, when the simulator stopped a timer that renews itself without end, like a
    // setInterval nothing clears: how many times in a row it ran
    timersStopped?: number
    // on the last step, when the simulator stopped the program in the middle: why
    stopped?: RunStop
    // on the 'evaluated' step of a call to a built-in function: which one ran, like 'console.log'
    nativeCall?: string
    // on the 'function_call' step of a function that a built-in calls, like the one given to
    // list.map(): that built-in
    calledBy?: string
    // on the 'function_call' step of a getter or setter, and on the step that ends the read or
    // write that ran it: which one, and the name of the property as the code writes it
    accessor?: { kind: 'get' | 'set', name: string }
    // on the 'function_call' step of a function that no code calls by name, like the next() a
    // for...of loop calls: that name
    calledAs?: string
    // on the 'pause' step of a `for await` loop: what the loop waits for (see QueuedJob)
    loopWait?: QueuedJob['loopWait']
    // on a 'job' step: the job that starts. It is no longer in the queue.
    job?: QueuedJob
    // on a 'settle' step: the promise it is about
    settled?: HeapRef
}

export type TraverseASTOptions = {
    strict?: boolean
    // the name is read by typeof, so a missing name gives "undefined" instead of an error
    typeof?: boolean
    // the labels written right before this loop, for break and continue
    labels?: string[]
    // this if is the `else if` of another if: the first if of the chain ends it, in one step
    chained?: boolean
    // the code of an async generator function: its yield and its return wait for their value
    asyncGenerator?: boolean
    // the code of a generator function, async or not: it runs when its items are asked for
    generator?: boolean
}

// ----- Pausing -----
// The code of a function body can stop in the middle and go on later: at `await`, at `yield`.
// So everything that runs code inside a body is a generator of the simulator's own (not of the
// simulated program): it pauses with `const sent = yield pause` and whoever runs the body sends
// what it goes on with. A pause never crosses a call: the function that pauses is the one whose
// code holds the await or the yield.

// What a body hands over when it pauses: what it waits for (await) or gives out (yield).
// `node` is the code that pauses, for the step.
// `isReady` is set on the yield of a `yield*` in an async generator: the item was waited for
// already, so it is handed over at once.
export type WaitPause = { kind: 'await' | 'yield', value: JSValue, node?: ESTree.Node, isReady?: boolean }

// What code hands over when it calls a function the program wrote: the run of that function's
// body. Whoever runs the code runs the body next, and sends back how it ended (`completion`).
// This is not a pause of the program: it only keeps the simulator's own stack flat.
export type CallPause = { kind: 'call', run: Run<BubbleUp | undefined> }

export type Pause = WaitPause | CallPause

// What a body is sent when it goes on from the place it paused: a value to work on with, an
// error to throw there, or an answer to return from there. After a call, `completion` says
// whether the function ended with a return statement.
export type Resume = { kind: 'value' | 'throw' | 'return', value: JSValue, completion?: BubbleUp }

// Code that runs inside a function body. Inside it, run other such code with `yield*`:
// `yield* this.traverseExec(node, options)`. Without `yield*` that code does not run at all.
export type Run<T = void> = Generator<Pause, T, Resume>

// Runs one kind of node. Every handler is a generator (`function*`), also one that runs no
// other code: whoever runs it does so with `yield*`.
export type NodeHandler<T extends ESTree.Node> = (this: Simulator, node: T, options: TraverseASTOptions) => Run

export type NodeHandlerMap = {
    [K in ESTree.Node['type']]: NodeHandler<Extract<ESTree.Node, { type: K }>>
}

export type CoerceHandlerMap = {
    'toBoolean': (this: Simulator, jsValue: JSValue) => boolean,
    'toString': (this: Simulator, jsValue: JSValue) => string,
    'toNumber': (this: Simulator, jsValue: JSValue) => number,
    'toInt32': (this: Simulator, jsValue: JSValue) => number,
    'toUint32': (this: Simulator, jsValue: JSValue) => number,
    // `hint` 'number': what the value is in a sum or a comparison, where a date is its moment
    'toPrimitive': (this: Simulator, jsValue: JSValue, hint?: 'number' | 'string') => PrimitiveValue,
    'binaryOperator': (this: Simulator, operator: ESTree.BinaryOperator, left: JSValue, right: JSValue) => JSValuePrimitive,
    'needsRightSide': (this: Simulator, operator: ESTree.LogicalOperator, left: JSValue) => boolean,
    'updateOperator': (this: Simulator, operator: ESTree.UpdateOperator, operand: JSValue, isPrefix: boolean) => { newValue: JSValue, returnValue: JSValue },
    'unaryOperator': (this: Simulator, operator: ESTree.UnaryOperator, operand: JSValue) => JSValue,
}
