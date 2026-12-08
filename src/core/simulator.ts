import * as ESTree from 'estree'
import {
    JS_VALUE_UNDEFINED,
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
} from "../types/simulator"
import { execHandlers } from './execution'
import { hoistDeclarations } from './hoisting'
import { coerceHandlers } from './coercion'

// Past this many steps the code most likely never stops, like a loop whose test stays true.
export const MAX_STEPS = 20000

// Thrown inside an expression like a?.b when a is null or undefined: the rest of it is skipped.
export const SHORT_CIRCUIT = 'short_circuit'

const BUBBLE_UPS: unknown[] = Object.values(BUBBLE_UP_TYPE)
export const isBubbleUp = (value: unknown): value is BubbleUp => BUBBLE_UPS.includes(value)

const hasOwn = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key)

const copyScope = (scope: Scope): Scope => ({ ...scope, variables: { ...scope.variables } })

const copyHeapObject = (object: HeapObject): HeapObject => object.type === HEAP_OBJECT_TYPE.ARRAY
    ? { ...object, properties: { ...object.properties }, elements: [...object.elements] }
    : { ...object, properties: { ...object.properties } }

export const primitive = (value: PrimitiveValue): JSValuePrimitive => ({ type: 'primitive', value })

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

class Simulator {
    private ast: ESTree.Program
    private steps: ExecStep[]
    // the scopes that are running now, the main program first: what the views show
    private scopes: Scope[]
    // every scope by id, also the ones that have ended: a function keeps the scope it was written in
    private scopesById: Record<number, Scope>
    private heap: Record<number, HeapObject>
    private memval: Memval[]
    private lastScopeIndex: number
    private lastScopeId: number
    private lastRef: number
    private stepCounter: number
    private stepMemoryChange: MemoryChange
    private stepMemvalChanges: MemvalChange[]
    private stepLookup: ExecStep['lookup']
    private declarations: Declaration[]
    private execHandlers: NodeHandlerMap
    private consoleOutput: ConsoleEntry[]
    // the value of the last throw, until a catch takes it
    thrownValue: JSValue
    // the label of the last break or continue, or null when it has none
    jumpLabel: string | null

    /* Constructor */
    constructor(ast: ESTree.Program) {
        if (!ast) {
            throw new Error("Invalid AST provided to Simulator constructor.")
        }

        this.ast = ast
        this.steps = []
        this.scopes = []
        this.scopesById = {}
        this.heap = {}
        this.memval = []
        this.lastScopeIndex = -1
        this.lastScopeId = -1
        this.lastRef = -1
        this.stepCounter = 0
        this.stepMemoryChange = { type: 'none' }
        this.stepMemvalChanges = []
        this.stepLookup = undefined
        this.declarations = []
        this.execHandlers = execHandlers
        this.consoleOutput = []
        this.thrownValue = JS_VALUE_UNDEFINED
        this.jumpLabel = null
    }

    /* Run */
    run(): ExecStep[] {
        const program = this.ast
        const strict = this.hasUseStrict(program.body)
        this.addScriptExecutionStep(program)
        let bubbleUp: BubbleUp | undefined
        try {
            this.runInScope(program, SCOPE_KIND.PROGRAM, null, () => {
                hoistDeclarations.call(this, program.body, { isFunctionScope: true, strict })
            }, () => {
                this.runStatements(program.body, { strict })
            })
        } catch (error) {
            if (error !== BUBBLE_UP_TYPE.THROW) throw error
            // Nothing caught the error, so the program stops here and the console shows it.
            bubbleUp = error
            this.clearMemval(0)
            this.addConsoleOutput('error', [primitive(`Uncaught ${this.describeThrown(this.thrownValue)}`)])
        }
        this.addScriptExecutedStep(program, bubbleUp)
        return this.steps
    }

    /* Memory */
    createMemorySnapshot(): ExecStep["memorySnapshot"] {
        // Values are never changed in place, so copying the containers that hold them is enough.
        const heap: Record<number, HeapObject> = {}
        for (const ref in this.heap) heap[ref] = copyHeapObject(this.heap[ref])
        return { scopes: this.scopes.map(copyScope), heap, memval: [...this.memval] }
    }

    /* Step */
    addStep(astNode: ESTree.BaseNode, type: ExecStepType, bubbleUp?: BubbleUp) {
        if (this.stepCounter >= MAX_STEPS) {
            throw new Error(`This code takes more than ${MAX_STEPS} steps, so it was stopped. Is there a loop that never ends?`)
        }
        const step: ExecStep = {
            index: this.stepCounter++,
            node: astNode,
            type,
            scopeIndex: this.lastScopeIndex,
            memorySnapshot: this.createMemorySnapshot(),
            memoryChange: this.stepMemoryChange,
            memvalChanges: this.stepMemvalChanges,
            consoleSnapshot: this.getConsoleSnapshot(),
            bubbleUp,
        }
        if (this.stepLookup) step.lookup = this.stepLookup
        this.steps.push(step)
        this.stepMemoryChange = { type: "none" }
        this.stepMemvalChanges = []
        this.stepLookup = undefined
    }

    addPushScopeStep(astNode: ESTree.BaseNode, kind: ScopeKind, parentId: number | null, thisValue?: JSValue) {
        const type: ScopeType = kind === SCOPE_KIND.PROGRAM ? "global" : kind === SCOPE_KIND.FUNCTION ? "function" : "block"
        const scope = this.newScope(type, parentId)
        if (thisValue) scope.thisValue = thisValue
        this.stepMemoryChange = { type: "push_scope", kind, scope }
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

    addEvaluatingStep(astNode: ESTree.BaseNode) {
        this.addStep(astNode, EXEC_STEP_TYPE.EVALUATING)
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
        this.scopes.splice(this.lastScopeIndex, 1)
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

    newScope(type: ScopeType, parentId: number | null): Scope {
        const scope: Scope = { id: ++this.lastScopeId, parentId, type, variables: {} }
        this.scopes.push(scope)
        this.scopesById[scope.id] = scope
        return scope
    }

    // Opens a scope, sets up its names, runs the code in it and closes it again, also when the code
    // leaves early (return, break, an error). The main program's scope stays open.
    runInScope(astNode: ESTree.BaseNode, kind: ScopeKind, parentId: number | null, hoist: () => void, run: () => void, thisValue?: JSValue) {
        this.lastScopeIndex++
        this.addPushScopeStep(astNode, kind, parentId, thisValue)
        try {
            hoist()
            this.addHoistingStep(astNode)
            run()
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
        this.scopesById[copy.id] = copy
    }

    /* Heap */
    getLastRef(): HeapRef {
        return this.lastRef
    }

    getHeapObject(ref: HeapRef): HeapObject {
        return this.heap[ref]
    }

    createHeapObject({ properties, elements, node, strict }: {
        properties?: Record<string, JSValue>,
        elements?: JSValue[],
        node?: ESTree.Function,
        strict?: boolean,
    }): HeapObject {
        let object: HeapObject
        const commonProperties = properties || {}

        if (elements) {
            object = { type: HEAP_OBJECT_TYPE.ARRAY, properties: commonProperties, elements: elements }
        } else if (node) {
            object = { type: HEAP_OBJECT_TYPE.FUNCTION, properties: commonProperties, node, scopeId: this.getCurrentScope().id, strict: Boolean(strict) }
        } else {
            object = { type: HEAP_OBJECT_TYPE.OBJECT, properties: commonProperties }
        }

        this.heap[++this.lastRef] = object
        this.stepMemoryChange = { type: "create_heap_object", ref: this.lastRef, value: object }
        return object
    }

    // A function written at this point of the code. It remembers the scope it is written in.
    createFunction(node: ESTree.Function, strict = false): JSValueReference {
        this.createHeapObject({ node, strict: strict || this.hasUseStrict(node.body.type === 'BlockStatement' ? node.body.body : []) })
        return { type: 'reference', ref: this.lastRef }
    }

    createErrorObject(errorType: string, message: string) {
        this.createHeapObject({
            properties: {
                name: primitive(errorType),
                message: primitive(message),
                stack: primitive(`${errorType}: ${message}`),
            }
        })
        this.pushMemval({ type: 'reference', ref: this.lastRef })
    }

    // How the console shows a value that nobody caught, like `TypeError: x is not a function`.
    describeThrown(value: JSValue): string {
        if (value.type === 'reference') {
            const object = this.heap[value.ref]
            const name = object.properties.name
            const message = object.properties.message
            if (name?.type === 'primitive' && message?.type === 'primitive') return `${name.value}: ${message.value}`
        }
        return this.toString(value)
    }

    /* Console */
    addConsoleOutput(type: ConsoleEntry['type'], values: JSValue[]) {
        const consoleEntry = { type, values }
        this.consoleOutput.push(consoleEntry)
        return consoleEntry
    }

    getConsoleSnapshot() {
        return [...this.consoleOutput]
    }

    /* Declaration */
    newDeclaration(name: string, initialValue: JSValue, declarationType: DeclarationType, scopeIndex: number) {
        this.scopes[scopeIndex].variables[name] = { declarationType, value: initialValue }
        this.declarations.push({ declarationType, variableName: name, initialValue, scopeIndex })
    }

    // Puts a value in the variable `name` that the code can see from here.
    // A name that is not declared anywhere becomes a global variable (outside strict mode).
    writeVariable(name: string, value: JSValue) {
        const lookupResult = this.lookupVariable(name)
        if (lookupResult) {
            const { scope, scopeIndex, variable } = lookupResult
            scope.variables[name] = { declarationType: variable.declarationType, value }
            this.stepMemoryChange = { type: "write_variable", scopeIndex, variableName: name, value }
        } else {
            this.scopes[0].variables[name] = { declarationType: DECLARATION_TYPE.GLOBAL, value }
            this.stepMemoryChange = { type: "write_variable", scopeIndex: 0, variableName: name, value }
        }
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
    noteLookup(name: string, scopeIndex: number) {
        this.stepLookup = { name, scopeIndex }
    }

    // The value of `this` here: arrow functions and blocks use the one around them.
    lookupThis(): JSValue {
        let scope: Scope | undefined = this.getCurrentScope()
        while (scope) {
            if (scope.thisValue) return scope.thisValue
            scope = scope.parentId === null ? undefined : this.scopesById[scope.parentId]
        }
        return JS_VALUE_UNDEFINED
    }

    /* Properties */
    isArrayIndex(key: string): boolean {
        const index = Number(key)
        return Number.isInteger(index) && index >= 0 && String(index) === key
    }

    // Reads a property of any value. A property that is not there is undefined.
    readProperty(value: JSValue, key: string): JSValue {
        if (value.type === 'primitive') {
            if (typeof value.value === 'string') {
                if (key === 'length') return primitive(value.value.length)
                if (this.isArrayIndex(key)) return Number(key) < value.value.length ? primitive(value.value[Number(key)]) : JS_VALUE_UNDEFINED
            }
            return JS_VALUE_UNDEFINED
        }
        const heapObj = this.heap[value.ref]
        if (heapObj.type === HEAP_OBJECT_TYPE.ARRAY) {
            if (key === 'length') return primitive(heapObj.elements.length)
            if (this.isArrayIndex(key)) return heapObj.elements[Number(key)] ?? JS_VALUE_UNDEFINED
        }
        return hasOwn(heapObj.properties, key) ? heapObj.properties[key] : JS_VALUE_UNDEFINED
    }

    writeProperty(ref: number, property: string, value: JSValue) {
        const heapObj = this.heap[ref]
        if (heapObj.type === HEAP_OBJECT_TYPE.ARRAY && this.isArrayIndex(property)) {
            const index = Number(property)
            while (heapObj.elements.length < index) heapObj.elements.push(JS_VALUE_UNDEFINED)
            heapObj.elements[index] = value
        } else if (heapObj.type === HEAP_OBJECT_TYPE.ARRAY && property === 'length') {
            const length = this.toNumber(value)
            heapObj.elements.length = Math.min(heapObj.elements.length, length)
            while (heapObj.elements.length < length) heapObj.elements.push(JS_VALUE_UNDEFINED)
        } else {
            heapObj.properties[property] = value
        }
        this.stepMemoryChange = { type: "write_property", ref, property, value }
    }

    deleteProperty(ref: number, property: string) {
        const heapObj = this.heap[ref]
        if (heapObj.type === HEAP_OBJECT_TYPE.ARRAY && this.isArrayIndex(property)) {
            if (Number(property) < heapObj.elements.length) heapObj.elements[Number(property)] = JS_VALUE_UNDEFINED
        } else {
            delete heapObj.properties[property]
        }
        this.stepMemoryChange = { type: "delete_property", ref, property }
    }

    // The keys a for...in loop visits: array indexes first, then the other properties.
    getKeys(value: JSValue): string[] {
        if (value.type === 'primitive') {
            return typeof value.value === 'string' ? [...value.value].map((_, index) => String(index)) : []
        }
        const heapObj = this.heap[value.ref]
        const indexes = heapObj.type === HEAP_OBJECT_TYPE.ARRAY ? heapObj.elements.map((_, index) => String(index)) : []
        return [...indexes, ...Object.keys(heapObj.properties)]
    }

    isCallable(value: JSValue): value is JSValueReference {
        return value.type === 'reference' && this.heap[value.ref]?.type === HEAP_OBJECT_TYPE.FUNCTION
    }

    /* Memval */
    pushMemval(value: Memval) {
        this.memval.push(value)
        this.stepMemvalChanges.push({ type: "push", value })
    }

    popMemval(): Memval {
        const value = this.memval.pop()
        if (value) {
            this.stepMemvalChanges.push({ type: "pop", value })
        }
        return value as Memval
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

    /* Traverse */
    traverseExec(astNode: ESTree.Node, options: TraverseASTOptions) {
        const handler = this.execHandlers[astNode.type] as NodeHandler<typeof astNode> | undefined
        if (!handler) {
            throw new Error(`This code uses ${astNode.type}, which the simulator can't run yet.`)
        }
        handler.call(this, astNode, options)
    }

    runStatements(statements: (ESTree.Statement | ESTree.Directive | ESTree.ModuleDeclaration)[], options: TraverseASTOptions) {
        for (const statement of statements) {
            // Functions are made before the code runs, when the scope opens.
            if (statement.type === "FunctionDeclaration") continue
            this.traverseExec(statement, options)
        }
    }

    // Runs a block of code in its own scope.
    runBlock(block: ESTree.BlockStatement, options: TraverseASTOptions, kind: ScopeKind = SCOPE_KIND.BLOCK) {
        this.runInScope(block, kind, this.getCurrentScope().id, () => {
            hoistDeclarations.call(this, block.body, { isFunctionScope: false, strict: Boolean(options.strict) })
        }, () => {
            this.runStatements(block.body, options)
        })
    }

    // Calls a function the program wrote. Its arguments go on memval for the views to see, the new
    // scope takes them as its parameters, and the answer is left on top of memval.
    // Says 'return' when the answer came from a return statement.
    callFunction(callNode: ESTree.BaseNode, fnRef: JSValueReference, args: JSValue[], thisValue: JSValue = JS_VALUE_UNDEFINED): BubbleUp | undefined {
        const fn = this.getHeapObject(fnRef.ref) as FunctionObject
        args.forEach(arg => this.pushMemval(arg))
        this.pushMemval(primitive(args.length))
        this.pushMemval(fnRef)
        this.addStep(callNode, EXEC_STEP_TYPE.FUNCTION_CALL)
        this.popMemval()

        const node = fn.node
        const body = node.body
        const options: TraverseASTOptions = { strict: fn.strict }
        const isArrow = node.type === 'ArrowFunctionExpression'
        try {
            this.runInScope(body, SCOPE_KIND.FUNCTION, fn.scopeId, () => {
                this.bindParameters(node, fnRef, options)
                if (body.type === 'BlockStatement') {
                    hoistDeclarations.call(this, body.body, { isFunctionScope: true, strict: fn.strict })
                }
            }, () => {
                if (body.type === 'BlockStatement') {
                    this.runStatements(body.body, options)
                } else {
                    this.traverseExec(body, options)
                }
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

    // Takes the arguments off memval and gives each parameter its value.
    bindParameters(node: ESTree.Function, fnRef: JSValueReference, options: TraverseASTOptions) {
        const count = this.popMemval()
        const args: JSValue[] = []
        const total = count.type === 'primitive' && typeof count.value === 'number' ? count.value : 0
        for (let i = 0; i < total; i++) args.unshift(this.popMemval())

        // A named function expression can call itself by its name.
        if (node.type === 'FunctionExpression' && node.id) {
            this.newDeclaration(node.id.name, fnRef, DECLARATION_TYPE.FUNCTION, this.lastScopeIndex)
        }
        node.params.forEach((param, position) => {
            if (param.type === 'RestElement') {
                this.createHeapObject({ elements: args.slice(position) })
                this.bindPattern(param.argument, { type: 'reference', ref: this.lastRef }, options, this.declareParameter)
                return
            }
            this.bindPattern(param, args[position] ?? JS_VALUE_UNDEFINED, options, this.declareParameter)
        })
    }

    declareParameter = (name: string, value: JSValue) => {
        this.newDeclaration(name, value, DECLARATION_TYPE.PARAM, this.lastScopeIndex)
    }

    // Gives every name in a pattern its part of `value`: `x`, `x = 1`, `[a, b]`, `{ name, age }`.
    bindPattern(pattern: ESTree.Pattern, value: JSValue, options: TraverseASTOptions, bind: (name: string, value: JSValue) => void) {
        switch (pattern.type) {
            case 'Identifier':
                bind(pattern.name, value)
                return
            case 'AssignmentPattern': {
                let actual = value
                if (value.type === 'primitive' && value.value === undefined) {
                    this.traverseExec(pattern.right, options)
                    actual = this.popMemval()
                }
                this.bindPattern(pattern.left, actual, options, bind)
                return
            }
            case 'ArrayPattern': {
                const items = this.iterate(pattern, value)
                pattern.elements.forEach((element, position) => {
                    if (!element) return
                    if (element.type === 'RestElement') {
                        this.createHeapObject({ elements: items.slice(position) })
                        this.bindPattern(element.argument, { type: 'reference', ref: this.lastRef }, options, bind)
                        return
                    }
                    this.bindPattern(element, items[position] ?? JS_VALUE_UNDEFINED, options, bind)
                })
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
                            if (!used.includes(key)) rest[key] = this.readProperty(value, key)
                        }
                        this.createHeapObject({ properties: rest })
                        this.bindPattern(property.argument, { type: 'reference', ref: this.lastRef }, options, bind)
                        continue
                    }
                    let key: string
                    if (property.computed) {
                        this.traverseExec(property.key, options)
                        key = this.toPropertyKey(this.popMemval())
                    } else {
                        key = property.key.type === 'Identifier' ? property.key.name : String((property.key as ESTree.Literal).value)
                    }
                    used.push(key)
                    this.bindPattern(property.value, this.readProperty(value, key), options, bind)
                }
                return
            }
            default:
                throw new Error(`This code uses ${pattern.type}, which the simulator can't run yet.`)
        }
    }

    // The items a for...of loop or a [a, b] pattern goes through: the elements of an array, the letters of a text.
    iterate(node: ESTree.Node, value: JSValue): JSValue[] {
        if (value.type === 'primitive' && typeof value.value === 'string') {
            return [...value.value].map(letter => primitive(letter))
        }
        if (value.type === 'reference') {
            const object = this.heap[value.ref]
            if (object.type === HEAP_OBJECT_TYPE.ARRAY) return [...object.elements]
        }
        return this.throwError(node, 'TypeError', `${node.type === 'ArrayPattern' ? this.toString(value) : describeNode(node)} is not iterable`)
    }

    /* Helper Functions */
    hasUseStrict(statements: (ESTree.Statement | ESTree.Directive | ESTree.ModuleDeclaration)[]): boolean {
        for (const statement of statements) {
            if (statement.type !== 'ExpressionStatement' || statement.expression.type !== 'Literal') return false
            if (statement.expression.value === 'use strict') return true
        }
        return false
    }

    toPropertyKey(value: JSValue): string {
        return this.toString(value)
    }

    /* Coercion */
    toBoolean(jsValue: JSValue, recordCoercion: boolean = true): boolean {
        return coerceHandlers.toBoolean.call(this, jsValue, recordCoercion)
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
    toPrimitive(jsValue: JSValue): PrimitiveValue {
        return coerceHandlers.toPrimitive.call(this, jsValue)
    }
    binaryOperatorHandler(operator: ESTree.BinaryOperator, left: JSValue, right: JSValue): JSValuePrimitive {
        return coerceHandlers.binaryOperator.call(this, operator, left, right)
    }
    logicalOperatorHandler(operator: ESTree.LogicalOperator, left: JSValue, getRightValue: () => JSValue): JSValue {
        return coerceHandlers.logicalOperator.call(this, operator, left, getRightValue)
    }
    assignmentOperatorHandler(operator: ESTree.AssignmentOperator, left: JSValue, getRightValue: () => JSValue): JSValue {
        return coerceHandlers.assignmentOperator.call(this, operator, left, getRightValue)
    }
    updateOperatorHandler(operator: ESTree.UpdateOperator, operand: JSValue, isPrefix: boolean): { newValue: JSValue, returnValue: JSValue } {
        return coerceHandlers.updateOperator.call(this, operator, operand, isPrefix)
    }
    unaryOperatorHandler(operator: ESTree.UnaryOperator, operand: JSValue): JSValue {
        return coerceHandlers.unaryOperator.call(this, operator, operand)
    }
}

export default Simulator
