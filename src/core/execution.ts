import * as ESTree from 'estree'
import { BUBBLE_UP_TYPE, DECLARATION_TYPE, SCOPE_KIND, ClassMember, ExecStep, FunctionObject, HeapRef, JSValue, JSValueReference, NodeHandlerMap, JS_VALUE_HOLE, JS_VALUE_TDZ, JS_VALUE_UNDEFINED, PropertyFlags, Run, TraverseASTOptions } from "@/core/types"
import Simulator, { CannotRunError, SHORT_CIRCUIT, describeNode, isWrittenValue, primitive, throwCannotRun } from '@/core/simulator'
import { hoistDeclarations, hoistLoopHead, unwrapExport } from '@/core/hoisting'
import { ASYNC_ITERATOR_KEY, ASYNC_ITERATOR_METHOD, keyLabel, privateKey } from '@/core/keys'
import { awaitItem } from '@/core/promises'
import { createRegExp } from '@/core/regexp'
import { type Iteration, type NativeIterator, callMethod, openIterator } from '@/core/iteration'
import { delegateYield, pauseAtYield } from '@/core/generators'
import { delegateAsyncYield } from '@/core/asyncGenerators'
import { isHostOverflow } from '@/core/nativeCall'

// How each kind of node runs. Every handler is a generator, so the code of a function body can
// pause in the middle and go on later (see Run in core/types.ts). Inside a handler, other code
// runs with `yield*`: `yield* this.traverseExec(node, options)`.
export const execHandlers = {} as NodeHandlerMap

// Code that makes a function or class without a name of its own: it takes the name of its variable.
const UNNAMED = ['ArrowFunctionExpression', 'FunctionExpression', 'ClassExpression']

const isNullish = (value: JSValue) => value.type === 'primitive' && (value.value === undefined || value.value === null)

const nullishName = (value: JSValue) => value.type === 'primitive' && value.value === null ? 'null' : 'undefined'

// The value on top of memval as a plain value, for the code at `node`. An object's own
// toString() or valueOf() runs for that, and the object stays on memval until it is done.
function popPlain(this: Simulator, node: ESTree.Node, hint?: 'number' | 'string'): JSValue {
    const plain = this.toPrimitiveAt(node, this.readMemval(), hint)
    this.popMemval()
    return plain
}

// The two sides of an operator like + or < as plain values, left side first. === and
// instanceof take objects as they are, and == compares two objects without asking them.
function toOperands(this: Simulator, operator: string, leftNode: ESTree.Node, rightNode: ESTree.Node, left: JSValue, right: JSValue): [JSValue, JSValue] {
    if (operator === '===' || operator === '!==' || operator === 'instanceof' || operator === 'in') return [left, right]
    if (operator === '==' || operator === '!=') {
        // null and undefined are equal to no object, so the object is not asked.
        if (left.type === right.type || isNullish(left) || isNullish(right)) return [left, right]
        return [this.toPrimitiveAt(leftNode, left), this.toPrimitiveAt(rightNode, right)]
    }
    const hint = operator === '+' ? undefined : 'number'
    const plainLeft = this.toPrimitiveAt(leftNode, left, hint)
    return [plainLeft, this.toPrimitiveAt(rightNode, right, hint)]
}

/* Helpers shared by the handlers */
// A helper that runs code is a generator, like the handlers: call it with
// `yield* helper.call(this, …)`. Add its name to the rule in eslint.config.js, which then
// catches a call without `yield*`.

// The property name of `object.name`, `object[expression]` or `object.#name`. A computed name is
// worked out here. A #private name is given as written: readMember and writeMember find its class.
function* evaluateKey(this: Simulator, node: ESTree.MemberExpression, options: TraverseASTOptions): Run<string> {
    if (node.computed) {
        yield* this.traverseExec(node.property, options)
        return this.toPropertyKey(popPlain.call(this, node.property as ESTree.Node, 'string'))
    }
    if (node.property.type === 'PrivateIdentifier') return `#${node.property.name}`
    if (node.property.type !== 'Identifier') {
        throw new Error(`This code uses ${node.property.type}, which the simulator can't run yet.`)
    }
    return node.property.name
}

// Reads the property a member expression names. A getter runs as a call made at `node`.
function readMember(this: Simulator, node: ESTree.MemberExpression, object: JSValue, key: string): JSValue {
    if (node.property.type === 'PrivateIdentifier') return this.readPrivate(object, node.property.name, node)
    return this.readProperty(object, key, node)
}

// Changes the property a member expression names, the way `=` does. A setter runs as a call made at `site`.
function writeMember(this: Simulator, node: ESTree.MemberExpression, site: ESTree.Node, object: JSValue, key: string, value: JSValue, options: TraverseASTOptions) {
    if (node.property.type === 'PrivateIdentifier') this.writePrivate(object, node.property.name, value, site)
    else this.setProperty(object, key, value, site, Boolean(options.strict))
}

// console.log, Math.max: a function built into JavaScript, read by its name from a built-in.
// Reading it takes no step: the call it is for says what it does.
function readBuiltInFunction(this: Simulator, node: ESTree.MemberExpression): { object: JSValue, value: JSValue } | null {
    const { object, property } = node
    if (node.computed || node.optional || property.type !== 'Identifier' || object.type !== 'Identifier' || !this.takesNoStep(object)) return null
    const builtIn = this.getGlobal(object.name)
    if (!builtIn || isNullish(builtIn)) return null
    const value = readMember.call(this, node, builtIn, property.name)
    return this.isNativeFunction(value) ? { object: builtIn, value } : null
}

// Reads `object.name`: leaves the value on memval and gives back the object, which a method call needs.
// A property with a written name, like user.name, is read in one step, after the steps of its
// object. One with a name to work out first, like list[i + 1], starts with a step of its own.
// A built-in function about to be called, like list.push, takes no step: the call says what it does.
function* evaluateMember(this: Simulator, node: ESTree.MemberExpression, options: TraverseASTOptions, isCallee = false): Run<JSValue> {
    const builtIn = readBuiltInFunction.call(this, node)
    if (builtIn) {
        this.pushMemval(builtIn.value)
        return builtIn.object
    }
    if (node.computed) this.addEvaluatingStep(node)
    if (node.object.type === 'Super') {
        // super.greet: the method of the class this one extends, run on the same object.
        const target = this.getSuperTarget()
        if (!target) throw new Error("'super' can only be used inside a class.")
        const key = yield* evaluateKey.call(this, node, options)
        const parent = this.getPrototypeRef({ type: 'reference', ref: target.homeObject })
        const self = this.lookupThis()
        const value = parent === null ? JS_VALUE_UNDEFINED : this.readProperty({ type: 'reference', ref: parent }, key, node, self)
        this.pushMemval(value)
        this.addEvaluatedStep(node)
        return self
    }
    yield* this.traverseExec(node.object, options)
    const object = this.readMemval()
    if (node.optional && isNullish(object)) {
        this.popMemval()
        this.pushMemval(JS_VALUE_UNDEFINED)
        this.addEvaluatedStep(node)
        throw SHORT_CIRCUIT
    }
    const key = yield* evaluateKey.call(this, node, options)
    if (isNullish(object)) {
        this.popMemval()
        this.throwError(node, 'TypeError', `Cannot read properties of ${nullishName(object)} (reading '${keyLabel(key)}')`)
    }
    const value = readMember.call(this, node, object, key)
    this.popMemval()
    this.pushMemval(value)
    if (!isCallee || !this.isNativeFunction(value)) this.addEvaluatedStep(node)
    return object
}

// Works out the arguments of a call, in order. `...items` spreads the items out.
function* evaluateArguments(this: Simulator, args: (ESTree.Expression | ESTree.SpreadElement)[], options: TraverseASTOptions): Run<JSValue[]> {
    for (const arg of args) {
        yield* this.traverseExec(arg.type === 'SpreadElement' ? arg.argument : arg, options)
    }
    const values = args.map(() => this.popMemval()).reverse()
    return args.flatMap((arg, position) => arg.type === 'SpreadElement' ? this.iterate(arg.argument, values[position]) : [values[position]])
}

// The value of a variable that is about to be changed, as in `count++` or `total += 2`.
function readForUpdate(this: Simulator, node: ESTree.Node, name: string): JSValue {
    const found = this.lookupVariable(name)
    if (!found) return this.throwError(node, 'ReferenceError', `${name} is not defined`)
    if (found.variable.value === JS_VALUE_TDZ) {
        return this.throwError(node, 'ReferenceError', `Cannot access '${name}' before initialization`)
    }
    return found.variable.value
}

// Changes a variable the way `=` does, with JavaScript's errors.
function assignVariable(this: Simulator, node: ESTree.Node, name: string, value: JSValue, options: TraverseASTOptions) {
    const found = this.lookupVariable(name)
    if (!found) {
        if (options.strict) this.throwError(node, 'ReferenceError', `${name} is not defined`)
        this.writeVariable(name, value)
        return
    }
    if (found.variable.value === JS_VALUE_TDZ) {
        this.throwError(node, 'ReferenceError', `Cannot access '${name}' before initialization`)
    }
    if (found.variable.declarationType === DECLARATION_TYPE.CONST) {
        this.throwError(node, 'TypeError', 'Assignment to constant variable.')
    }
    this.writeVariable(name, value)
}

// Whether a break or continue is meant for this loop: it has no label, or one of this loop's labels.
function isOwnJump(this: Simulator, labels: string[] | undefined) {
    return this.jumpLabel === null || (labels ?? []).includes(this.jumpLabel)
}

// Runs one round of a loop's body. Says whether the loop stops (break) or goes on.
function* runLoopBody(this: Simulator, body: ESTree.Statement, options: TraverseASTOptions, labels: string[] | undefined): Run<'break' | 'next'> {
    try {
        yield* this.traverseExec(body, options)
    } catch (bubbleUp) {
        if ((bubbleUp === BUBBLE_UP_TYPE.BREAK || bubbleUp === BUBBLE_UP_TYPE.CONTINUE) && isOwnJump.call(this, labels)) {
            this.jumpLabel = null
            return bubbleUp === BUBBLE_UP_TYPE.BREAK ? 'break' : 'next'
        }
        throw bubbleUp
    }
    return 'next'
}

// Tells an iterator that its loop is left early by a return, a jump or an error. What is on its
// way out stays as it is: an error from the iterator itself does not take the place of the
// error that left the loop.
function leaveIteration(this: Simulator, items: Iteration, bubbleUp: unknown) {
    if (bubbleUp !== BUBBLE_UP_TYPE.THROW) {
        const { jumpLabel } = this
        const answer = bubbleUp === BUBBLE_UP_TYPE.RETURN ? this.popMemval() : null
        items.close()
        if (answer) this.pushMemval(answer)
        this.jumpLabel = jumpLabel
        return
    }
    const { thrownValue } = this
    const height = this.getMemvalHeight()
    try {
        items.close()
    } catch (error) {
        if (error !== BUBBLE_UP_TYPE.THROW) throw error
        this.clearMemval(height)
    }
    this.thrownValue = thrownValue
}

// Gives the variable of a for...of or for...in loop the item of this round.
function* bindLoopHead(this: Simulator, left: ESTree.ForOfStatement['left'], item: JSValue, options: TraverseASTOptions): Run {
    // `const item` gets the item in one step. A pattern takes more, and so does a variable or a
    // property made elsewhere: a step says that it starts.
    if (left.type !== 'VariableDeclaration' || left.declarations[0].id.type !== 'Identifier') this.addExecutingStep(left)
    if (left.type === 'VariableDeclaration') {
        yield* this.bindPattern(left.declarations[0].id, item, options, (name, value) => this.writeVariable(name, value))
    } else if (left.type === 'MemberExpression') {
        yield* this.traverseExec(left.object, options)
        const object = this.popMemval()
        const key = yield* evaluateKey.call(this, left, options)
        writeMember.call(this, left, left, object, key, item, options)
    } else {
        yield* this.bindPattern(left, item, options, (name, value) => assignVariable.call(this, left, name, value, options))
    }
    this.addExecutedStep(left)
}

/* Statements */

execHandlers["BlockStatement"] = function* (astNode, options) {
    yield* this.runBlock(astNode, options)
}

// The simulator runs one file on its own: there is no other file, and no package, to import from.
const throwNoImport = (node: ESTree.Node, source: unknown): never => {
    const from = typeof source === 'string' ? ` from "${source}"` : ''
    throw new CannotRunError(`This code imports${from}. The simulator runs one file on its own, so it has nothing to import. Take that line out, or write what it needs in this file.`, node)
}

execHandlers["ExpressionStatement"] = function* (astNode, options) {
    this.addExecutingStep(astNode)
    this.startLine(astNode.expression)
    yield* this.traverseExec(astNode.expression, options)
    // No step says the line is done: the step before already shows what the line did.
    this.popMemval()
}

// export const a = 1, export function f() {}: the declaration runs like any other. `export { a }`
// only names what other files may use, so it does nothing here.
execHandlers["ExportNamedDeclaration"] = function* (astNode, options) {
    if (astNode.source) throwNoImport(astNode, astNode.source.value)
    if (astNode.declaration) yield* this.traverseExec(astNode.declaration, options)
}

// export default: a named function or class is a declaration. Anything else is a value that
// is worked out, for the file that would import it.
execHandlers["ExportDefaultDeclaration"] = function* (astNode, options) {
    const declaration = unwrapExport(astNode)
    if (declaration !== astNode) return yield* this.traverseExec(declaration, options)
    const written = astNode.declaration as ESTree.Node
    const value = written.type === 'FunctionDeclaration' ? { ...written, type: 'FunctionExpression' } as ESTree.FunctionExpression
        : written.type === 'ClassDeclaration' ? { ...written, type: 'ClassExpression' } as ESTree.ClassExpression
            : written as ESTree.Expression
    this.addExecutingStep(astNode)
    yield* this.traverseExec(value, options)
    // Like a line that is only an expression: no step says that it is done.
    this.popMemval()
}

execHandlers["ExportAllDeclaration"] = function* (astNode) {
    throwNoImport(astNode, astNode.source.value)
}

execHandlers["ImportDeclaration"] = function* (astNode) {
    throwNoImport(astNode, astNode.source.value)
}

execHandlers["ImportExpression"] = function* (astNode) {
    throwNoImport(astNode, astNode.source.type === 'Literal' ? astNode.source.value : null)
}

execHandlers["EmptyStatement"] = function* () {
    // A `;` on its own does nothing, so it takes no step.
}

execHandlers["DebuggerStatement"] = function* () {
    // Nothing to do: there is no debugger to stop in.
}

// Made when its scope opens, before the code runs.
execHandlers["FunctionDeclaration"] = function* () { }

execHandlers["VariableDeclaration"] = function* (astNode, options) {
    for (const declarator of astNode.declarations) {
        this.addExecutingStep(astNode)
        if (declarator.init) {
            this.startValue(declarator.init)
            yield* this.traverseExec(declarator.init, options)
            const value = this.popMemval()
            if (declarator.id.type === 'Identifier' && UNNAMED.includes(declarator.init.type)) this.nameFunction(value, declarator.id.name)
            yield* this.bindPattern(declarator.id, value, options, (name, item) => {
                this.writeVariable(name, item)
                this.addExecutedStep(astNode)
            })
        } else {
            // `let x` has the value undefined from here on. `var x` keeps the value it has.
            if (astNode.kind !== DECLARATION_TYPE.VAR && declarator.id.type === 'Identifier') {
                this.writeVariable(declarator.id.name, JS_VALUE_UNDEFINED)
            }
            this.addExecutedStep(astNode)
        }
    }
}

execHandlers["ReturnStatement"] = function* (astNode, options) {
    this.addExecutingStep(astNode)
    if (astNode.argument) {
        this.startValue(astNode.argument)
        yield* this.traverseExec(astNode.argument, options)
    } else {
        this.pushMemval(JS_VALUE_UNDEFINED)
    }
    // An async generator waits for the value it returns, as `return await value` would.
    if (astNode.argument && options.asyncGenerator) {
        const sent = yield { kind: 'await', value: this.popMemval(), node: astNode }
        this.pushMemval(sent.value)
        if (sent.kind === 'throw') this.addThrownStep(astNode)
    }
    this.addExecutedStep(astNode, BUBBLE_UP_TYPE.RETURN)
    throw BUBBLE_UP_TYPE.RETURN
}

execHandlers["ThrowStatement"] = function* (astNode, options) {
    this.addExecutingStep(astNode)
    this.startValue(astNode.argument)
    yield* this.traverseExec(astNode.argument, options)
    this.addThrownStep(astNode)
}

execHandlers["TryStatement"] = function* (astNode, options) {
    this.addExecutingStep(astNode)
    // The try can hold a yield or an await: the call may sit elsewhere on memval when the error comes.
    const offset = this.getMemvalOffset()
    // how the try (or catch) part ended, when it did not reach its end
    let completion: unknown = null

    try {
        yield* this.traverseExec(astNode.block, options)
    } catch (bubbleUp) {
        if (bubbleUp === BUBBLE_UP_TYPE.THROW && astNode.handler) {
            const handler = astNode.handler
            // The error takes the place of whatever the interrupted code was working on.
            this.clearMemvalTo(offset)
            this.pushMemval(this.thrownValue)
            try {
                yield* this.runInScope(handler.body, SCOPE_KIND.CATCH, this.getCurrentScope().id, function* () {
                    const error = this.popMemval()
                    if (handler.param) yield* this.bindPattern(handler.param, error, options, this.declareParameter)
                    hoistDeclarations.call(this, handler.body.body, { isFunctionScope: false, strict: Boolean(options.strict) })
                }, function* () {
                    yield* this.runStatements(handler.body.body, options)
                })
            } catch (catchBubbleUp) {
                completion = catchBubbleUp
            }
        } else {
            completion = bubbleUp
        }
    }

    if (astNode.finalizer) {
        // An answer on its way out waits while finally runs. A return, break or error inside
        // finally takes over from it.
        const answer = completion === BUBBLE_UP_TYPE.RETURN ? this.popMemval() : null
        const { thrownValue, jumpLabel } = this
        yield* this.traverseExec(astNode.finalizer, options)
        if (answer) this.pushMemval(answer)
        this.thrownValue = thrownValue
        this.jumpLabel = jumpLabel
    }

    if (completion === BUBBLE_UP_TYPE.THROW) this.addRethrownStep(astNode)
    if (completion !== null) {
        this.addExecutedStep(astNode)
        throw completion
    }
    this.addExecutedStep(astNode)
}

// An if. In a chain of `else if`, each if is the else part of the one before it. Only the
// first if of the chain makes the step that says the if is finished: one step, not one for each.
execHandlers["IfStatement"] = function* (astNode, options) {
    const isChained = Boolean(options.chained)
    const inner = isChained ? { ...options, chained: undefined } : options
    this.addExecutingStep(astNode)

    this.startValue(astNode.test)
    yield* this.traverseShown(astNode.test, inner)
    const evaluatedTest = this.popMemval()
    const testBool = this.toBoolean(evaluatedTest)
    if (testBool) {
        yield* this.traverseExec(astNode.consequent, inner)
    } else if (astNode.alternate) {
        yield* this.traverseExec(astNode.alternate, astNode.alternate.type === 'IfStatement' ? { ...inner, chained: true } : inner)
    }

    if (!isChained) this.addExecutedStep(astNode)
}

execHandlers["ForStatement"] = function* (astNode, options) {
    const labels = options.labels
    const inner = { ...options, labels: undefined }
    const hasOwnVariables = astNode.init?.type === 'VariableDeclaration' && astNode.init.kind !== 'var'
    this.addExecutingStep(astNode)

    yield* this.runInScope(astNode, SCOPE_KIND.LOOP, this.getCurrentScope().id, () => {
        hoistLoopHead.call(this, astNode.init)
    }, function* () {
        if (astNode.init) {
            yield* this.traverseExec(astNode.init, inner)
            if (astNode.init.type !== 'VariableDeclaration') this.popMemval()
        }
        const watch = this.watchLoop()
        try {
            while (true) {
                this.startRound(astNode, watch)
                if (astNode.test) {
                    yield* this.traverseShown(astNode.test, inner, true)
                    if (!this.toBoolean(this.popMemval())) break
                }
                if ((yield* runLoopBody.call(this, astNode.body, inner, labels)) === 'break') break
                if (hasOwnVariables) this.renewCurrentScope()
                if (astNode.update) {
                    yield* this.traverseExec(astNode.update, inner)
                    this.popMemval()
                }
            }
        } catch (signal) {
            this.leaveLoop(signal, astNode, watch, options)
            throw signal
        }
    })

    this.addExecutedStep(astNode)
}

execHandlers["WhileStatement"] = function* (astNode, options) {
    const labels = options.labels
    const inner = { ...options, labels: undefined }
    this.addExecutingStep(astNode)
    const watch = this.watchLoop()
    try {
        while (true) {
            this.startRound(astNode, watch)
            yield* this.traverseShown(astNode.test, inner, true)
            if (!this.toBoolean(this.popMemval())) break
            if ((yield* runLoopBody.call(this, astNode.body, inner, labels)) === 'break') break
        }
    } catch (signal) {
        this.leaveLoop(signal, astNode, watch, options)
        throw signal
    }
    this.addExecutedStep(astNode)
}

execHandlers["DoWhileStatement"] = function* (astNode, options) {
    const labels = options.labels
    const inner = { ...options, labels: undefined }
    this.addExecutingStep(astNode)
    const watch = this.watchLoop()
    try {
        while (true) {
            this.startRound(astNode, watch)
            if ((yield* runLoopBody.call(this, astNode.body, inner, labels)) === 'break') break
            yield* this.traverseShown(astNode.test, inner, true)
            if (!this.toBoolean(this.popMemval())) break
        }
    } catch (signal) {
        this.leaveLoop(signal, astNode, watch, options)
        throw signal
    }
    this.addExecutedStep(astNode)
}

// Who asks a list for its items in a `for await` loop, as the views and the errors name it.
export const FOR_AWAIT = 'the for await loop'

// The items of a `for await` loop, each one waited for. A list with [Symbol.asyncIterator]
// hands out a promise for each item. Any other list hands its items out as for...of gets
// them, and the loop waits for each as `await` would.
type AwaitedItems = {
    // the next item, or null when there are no more
    next: () => Run<JSValue | null>
    // says that no more items will be asked for, before the end was reached
    close: () => Run<unknown>
}

// The loop waits here, like an await: a rejected promise throws its error at this place.
function* waitInLoop(this: Simulator, site: ESTree.Node, value: JSValue, loopWait: NonNullable<ExecStep['loopWait']>): Run<JSValue> {
    this.noteExtra({ loopWait })
    const sent = yield { kind: 'await', value, node: site }
    if (sent.kind === 'throw') {
        this.pushMemval(sent.value)
        this.addThrownStep(site)
    }
    return sent.value
}

// The next item of a list for a plain for...of loop. The loop waits for each item, and once
// more to learn that there are no more: JavaScript does that too, and it decides what runs first.
function* awaitListItem(this: Simulator, site: ESTree.Node, iterator: NativeIterator): Run<JSValue | null> {
    const step = iterator.next(site, JS_VALUE_UNDEFINED, FOR_AWAIT)
    const waits = step.done ? 'none' : 'item'
    const item = yield* waitInLoop.call(this, site, awaitItem.call(this, step.value, site, waits), waits)
    return step.done ? null : item
}

// The next item of an object with [Symbol.asyncIterator]: its next() gives a promise for
// `{ value, done }`.
function* awaitAsyncItem(this: Simulator, site: ESTree.Node, iterator: JSValue): Run<JSValue | null> {
    // An async generator is asked without a call the views would show.
    const native = iterator.type === 'reference' ? this.getNativeAsyncIterator(iterator.ref) : undefined
    if (native) {
        const result = yield* waitInLoop.call(this, site, native.next(site, JS_VALUE_UNDEFINED, FOR_AWAIT), 'item')
        return this.toBoolean(this.readProperty(result, 'done', site)) ? null : this.readProperty(result, 'value', site)
    }
    const next = this.readProperty(iterator, 'next', site)
    if (!this.isCallable(next)) return this.throwError(site, 'TypeError', `${this.describeValue(next)} is not a function`)
    const result = yield* waitInLoop.call(this, site, callMethod.call(this, site, next, 'next', iterator, FOR_AWAIT), 'item')
    if (result.type !== 'reference') return this.throwError(site, 'TypeError', `Iterator result ${this.toString(result)} is not an object`)
    return this.toBoolean(this.readProperty(result, 'done', site)) ? null : this.readProperty(result, 'value', site)
}

// The loop is left early: the object hears of it through its return(), when it has one.
function* leaveAsyncList(this: Simulator, site: ESTree.Node, iterator: JSValue): Run {
    const native = iterator.type === 'reference' ? this.getNativeAsyncIterator(iterator.ref) : undefined
    if (native) {
        yield* waitInLoop.call(this, site, native.return(site, JS_VALUE_UNDEFINED, FOR_AWAIT), 'leave')
        return
    }
    const end = this.readProperty(iterator, 'return', site)
    if (this.isCallable(end)) yield* waitInLoop.call(this, site, callMethod.call(this, site, end, 'return', iterator, FOR_AWAIT), 'leave')
}

function openAwaitedItems(this: Simulator, astNode: ESTree.ForOfStatement, source: JSValue): AwaitedItems {
    const site = astNode.right
    const method = isNullish(source) ? JS_VALUE_UNDEFINED : this.readProperty(source, ASYNC_ITERATOR_KEY, site)
    if (!this.isCallable(method)) {
        const iterator = openIterator.call(this, site, source, FOR_AWAIT)
        return {
            next: () => awaitListItem.call(this, site, iterator),
            close: () => {
                const end = iterator.return
                // A list with no return() has nothing to hear, and the loop still waits a turn.
                const left = end ? awaitItem.call(this, end(site, JS_VALUE_UNDEFINED, FOR_AWAIT).value, site, 'leave') : JS_VALUE_UNDEFINED
                return waitInLoop.call(this, site, left, 'leave')
            },
        }
    }
    const iterator = callMethod.call(this, site, method, ASYNC_ITERATOR_METHOD, source, FOR_AWAIT)
    if (iterator.type !== 'reference') this.throwError(site, 'TypeError', 'Result of the Symbol.asyncIterator method is not an object')
    return {
        next: () => awaitAsyncItem.call(this, site, iterator),
        close: () => leaveAsyncList.call(this, site, iterator),
    }
}

// for await (const item of items): one round per item, each waited for first.
function* runForAwait(this: Simulator, astNode: ESTree.ForOfStatement, source: JSValue, inner: TraverseASTOptions, labels: string[] | undefined): Run {
    const items = openAwaitedItems.call(this, astNode, source)
    const hasOwnVariables = astNode.left.type === 'VariableDeclaration' && astNode.left.kind !== 'var'
    yield* this.runInScope(astNode, SCOPE_KIND.LOOP, this.getCurrentScope().id, () => {
        hoistLoopHead.call(this, astNode.left)
    }, function* () {
        for (let index = 0; ; index++) {
            const item = yield* items.next()
            if (!item) break
            if (index > 0 && hasOwnVariables) this.renewCurrentScope()
            let outcome: 'break' | 'next'
            try {
                yield* bindLoopHead.call(this, astNode.left, item, inner)
                outcome = yield* runLoopBody.call(this, astNode.body, inner, labels)
            } catch (bubbleUp) {
                // The loop is left early: the list is told that no more items are needed. A
                // return keeps its answer, and an error stays the error.
                const { jumpLabel, thrownValue } = this
                const answer = bubbleUp === BUBBLE_UP_TYPE.RETURN ? this.popMemval() : null
                if (bubbleUp === BUBBLE_UP_TYPE.THROW) {
                    try { yield* items.close() } catch (inner) { if (inner !== BUBBLE_UP_TYPE.THROW) throw inner }
                    this.thrownValue = thrownValue
                } else {
                    yield* items.close()
                }
                if (answer) this.pushMemval(answer)
                this.jumpLabel = jumpLabel
                throw bubbleUp
            }
            if (outcome === 'break') {
                yield* items.close()
                break
            }
        }
    })
}

// for (const item of items): one round per item of an array, per letter of a text, or per
// item an iterator hands out.
execHandlers["ForOfStatement"] = function* (astNode, options) {
    const labels = options.labels
    const inner = { ...options, labels: undefined }
    this.addExecutingStep(astNode)
    yield* this.traverseExec(astNode.right, inner)
    if (astNode.await) {
        yield* runForAwait.call(this, astNode, this.popMemval(), inner, labels)
        this.addExecutedStep(astNode)
        return
    }
    const items = this.openIteration(astNode.right, this.popMemval(), 'the loop')
    const hasOwnVariables = astNode.left.type === 'VariableDeclaration' && astNode.left.kind !== 'var'

    yield* this.runInScope(astNode, SCOPE_KIND.LOOP, this.getCurrentScope().id, () => {
        hoistLoopHead.call(this, astNode.left)
    }, function* () {
        const watch = this.watchLoop()
        try {
            for (let index = 0; ; index++) {
                const item = items.next()
                if (!item) break
                if (index > 0 && hasOwnVariables) this.renewCurrentScope()
                watch.rounds++
                let outcome: 'break' | 'next'
                try {
                    yield* bindLoopHead.call(this, astNode.left, item, inner)
                    outcome = yield* runLoopBody.call(this, astNode.body, inner, labels)
                } catch (bubbleUp) {
                    // The loop is left early, so the iterator is told that no more items are needed.
                    leaveIteration.call(this, items, bubbleUp)
                    throw bubbleUp
                }
                if (outcome === 'break') {
                    items.close()
                    break
                }
            }
        } catch (signal) {
            this.leaveLoop(signal, astNode, watch, options)
            throw signal
        }
    })

    this.addExecutedStep(astNode)
}

// for (const key in object): one round per property name.
execHandlers["ForInStatement"] = function* (astNode, options) {
    const labels = options.labels
    const inner = { ...options, labels: undefined }
    this.addExecutingStep(astNode)
    yield* this.traverseExec(astNode.right, inner)
    const object = this.popMemval()
    const keys = isNullish(object) ? [] : this.getLoopKeys(object)
    const hasOwnVariables = astNode.left.type === 'VariableDeclaration' && astNode.left.kind !== 'var'

    yield* this.runInScope(astNode, SCOPE_KIND.LOOP, this.getCurrentScope().id, () => {
        hoistLoopHead.call(this, astNode.left)
    }, function* () {
        for (const [index, key] of keys.entries()) {
            if (index > 0 && hasOwnVariables) this.renewCurrentScope()
            yield* bindLoopHead.call(this, astNode.left, primitive(key), inner)
            if ((yield* runLoopBody.call(this, astNode.body, inner, labels)) === 'break') break
        }
    })

    this.addExecutedStep(astNode)
}

execHandlers["BreakStatement"] = function* (astNode) {
    this.addExecutingStep(astNode)
    this.jumpLabel = astNode.label?.name ?? null
    this.addExecutedStep(astNode, BUBBLE_UP_TYPE.BREAK)
    throw BUBBLE_UP_TYPE.BREAK
}

execHandlers["ContinueStatement"] = function* (astNode) {
    this.addExecutingStep(astNode)
    this.jumpLabel = astNode.label?.name ?? null
    this.addExecutedStep(astNode, BUBBLE_UP_TYPE.CONTINUE)
    throw BUBBLE_UP_TYPE.CONTINUE
}

// name: statement. A loop takes the label as its own, for `break name` and `continue name`.
execHandlers["LabeledStatement"] = function* (astNode, options) {
    const label = astNode.label.name
    const body = astNode.body
    const isLoop = ['ForStatement', 'WhileStatement', 'DoWhileStatement', 'ForOfStatement', 'ForInStatement'].includes(body.type)
    if (isLoop) {
        yield* this.traverseExec(body, { ...options, labels: [...(options.labels ?? []), label] })
        return
    }
    try {
        yield* this.traverseExec(body, { ...options, labels: undefined })
    } catch (bubbleUp) {
        if (bubbleUp === BUBBLE_UP_TYPE.BREAK && this.jumpLabel === label) {
            this.jumpLabel = null
            return
        }
        throw bubbleUp
    }
}

execHandlers["SwitchStatement"] = function* (astNode, options) {
    const inner = { ...options, labels: undefined }
    this.addExecutingStep(astNode)
    yield* this.traverseExec(astNode.discriminant, inner)
    const value = this.popMemval()
    const statements = astNode.cases.flatMap(item => item.consequent)

    yield* this.runInScope(astNode, SCOPE_KIND.BLOCK, this.getCurrentScope().id, () => {
        hoistDeclarations.call(this, statements, { isFunctionScope: false, strict: Boolean(options.strict) })
    }, function* () {
        let start = -1
        for (const [index, item] of astNode.cases.entries()) {
            if (!item.test) continue
            yield* this.traverseShown(item.test, inner, true)
            if (this.binaryOperatorHandler('===', value, this.popMemval()).value === true) {
                start = index
                break
            }
        }
        if (start === -1) start = astNode.cases.findIndex(item => !item.test)
        if (start === -1) return
        try {
            // Without a break, the code goes on into the next cases.
            for (const item of astNode.cases.slice(start)) yield* this.runStatements(item.consequent, inner)
        } catch (bubbleUp) {
            if (bubbleUp === BUBBLE_UP_TYPE.BREAK && this.jumpLabel === null) return
            throw bubbleUp
        }
    })

    this.addExecutedStep(astNode)
}

/* Expressions */

// A value written out in the code, like 5 or "hi". It is what it says, so it takes no step:
// the code that uses it shows it. Two kinds do get steps. A regular expression, because it
// makes a new object. And a value that is a test (`while (true)`), because a test decides
// what runs next, and the views say that at its step: see traverseShown.
execHandlers["Literal"] = function* (astNode) {
    if ('regex' in astNode && astNode.regex) {
        this.addEvaluatingStep(astNode)
        // /\d+/g: a new regular expression object, each time the code gets here.
        this.pushMemval(createRegExp.call(this, astNode, astNode.regex.pattern, astNode.regex.flags))
        this.addEvaluatedStep(astNode)
        return
    }
    this.pushMemval({ type: "primitive", value: astNode.value })
}

// A name. Reading a variable is one step: its value comes out of memory. A name built into
// JavaScript, like console or undefined, takes no step: see takesNoStep.
execHandlers["Identifier"] = function* (astNode, options) {
    const ownClass = this.hasNamedClassExpression ? this.lookupClassName(astNode.name) : undefined
    if (ownClass) {
        this.pushMemval(ownClass)
        this.addEvaluatedStep(astNode)
        return
    }
    const found = this.lookupVariable(astNode.name)
    if (found) {
        if (found.variable.value === JS_VALUE_TDZ) {
            this.throwError(astNode, 'ReferenceError', `Cannot access '${astNode.name}' before initialization`)
        }
        this.noteLookup(astNode.name, found.scopeIndex, found.scope.id)
        this.pushMemval(found.variable.value)
        this.addEvaluatedStep(astNode)
        return
    }
    const known = this.getGlobal(astNode.name)
    if (known || options.typeof) {
        this.pushMemval(known ?? JS_VALUE_UNDEFINED)
        if (!this.takesNoStep(astNode)) this.addEvaluatedStep(astNode)
        return
    }
    this.throwError(astNode, 'ReferenceError', `${astNode.name} is not defined`)
}

execHandlers["TemplateLiteral"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)
    let text = astNode.quasis[0].value.cooked ?? ''
    for (const [position, expression] of astNode.expressions.entries()) {
        yield* this.traverseExec(expression, options)
        const value = popPlain.call(this, expression, 'string')
        if (value.type === 'primitive' && typeof value.value === 'symbol') {
            this.throwError(astNode, 'TypeError', 'Cannot convert a Symbol value to a string')
        }
        text += this.toString(value) + (astNode.quasis[position + 1].value.cooked ?? '')
    }
    this.pushMemval(primitive(text))
    this.addEvaluatedStep(astNode)
}

execHandlers["BinaryExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)

    if (astNode.left.type === 'PrivateIdentifier') {
        // #count in object: whether the object was made by the class that declares #count.
        const name = astNode.left.name
        yield* this.traverseExec(astNode.right, options)
        const object = this.popMemval()
        if (object.type !== 'reference') {
            this.throwError(astNode, 'TypeError', `Cannot use 'in' operator to search for '#${name}' in ${this.toString(object)}`)
        }
        this.pushMemval(primitive(this.hasPrivate(object, name)))
        this.addEvaluatedStep(astNode)
        return
    }
    yield* this.traverseExec(astNode.left, options)
    yield* this.traverseExec(astNode.right, options)

    // Both values stay on memval while an object among them is turned into a plain value.
    const [evaluatedLeft, evaluatedRight] = toOperands.call(this, astNode.operator, astNode.left, astNode.right, this.readMemval(1), this.readMemval())
    // instanceof can call the [Symbol.hasInstance]() of its right side: both values stay on
    // memval until that is done too.
    const asksRight = astNode.operator === 'instanceof'
    if (!asksRight) {
        this.popMemval()
        this.popMemval()
    }

    let evaluatedValue: JSValue
    try {
        evaluatedValue = asksRight
            ? this.atSite(astNode, () => this.binaryOperatorHandler(astNode.operator, evaluatedLeft, evaluatedRight))
            : this.binaryOperatorHandler(astNode.operator, evaluatedLeft, evaluatedRight)
    } catch (error: unknown) {
        // An error from the program's own code, like a toString() that throws, goes on as it is.
        if (!(error instanceof Error) || isHostOverflow(error)) throw error
        this.throwError(astNode, 'TypeError', error.message)
    }
    if (asksRight) {
        this.popMemval()
        this.popMemval()
    }
    this.pushMemval(evaluatedValue)
    this.addEvaluatedStep(astNode)
}

execHandlers["LogicalExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)

    yield* this.traverseExec(astNode.left, options)
    // The left side decides whether the right side is worked out at all.
    let result = this.readMemval()
    if (this.needsRightSide(astNode.operator, result)) {
        yield* this.traverseExec(astNode.right, options)
        result = this.popMemval()
    }
    this.popMemval()
    this.pushMemval(result)
    this.addEvaluatedStep(astNode)
}

execHandlers["UnaryExpression"] = function* (astNode, options) {
    const argument = astNode.argument
    // A negative number written out, like -1, is a value like any other: no steps.
    if (isWrittenValue(astNode) && argument.type === 'Literal') {
        this.pushMemval(this.unaryOperatorHandler(astNode.operator, primitive(argument.value as number | bigint)))
        return
    }
    this.addEvaluatingStep(astNode)

    if (astNode.operator === 'delete') {
        if (argument.type === 'MemberExpression') {
            yield* this.traverseExec(argument.object, options)
            const object = this.readMemval()
            const key = yield* evaluateKey.call(this, argument, options)
            this.popMemval()
            if (isNullish(object)) {
                this.throwError(astNode, 'TypeError', `Cannot convert undefined or null to object`)
            }
            this.pushMemval(primitive(object.type !== "reference" || this.removeProperty(object, key, astNode, Boolean(options.strict))))
        } else if (argument.type === 'Identifier') {
            // Only a variable made without let, const or var can be deleted.
            const found = this.lookupVariable(argument.name)
            const canDelete = !found || found.variable.declarationType === DECLARATION_TYPE.GLOBAL
            if (found && canDelete) this.deleteVariable(found.scope, argument.name)
            this.pushMemval(primitive(canDelete))
        } else {
            yield* this.traverseExec(argument, options)
            this.popMemval()
            this.pushMemval(primitive(true))
        }
    } else {
        const isTypeOf = argument.type === 'Identifier' && astNode.operator === 'typeof'
        yield* this.traverseExec(argument, { ...options, typeof: isTypeOf })
        const needsNumber = astNode.operator === '+' || astNode.operator === '-' || astNode.operator === '~'
        const evaluatedValue = needsNumber ? popPlain.call(this, argument, 'number') : this.popMemval()
        this.pushMemval(this.unaryOperatorHandler(astNode.operator, evaluatedValue))
    }
    this.addEvaluatedStep(astNode)
}

execHandlers["UpdateExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)
    const argument = astNode.argument

    if (argument.type === "MemberExpression") {
        yield* this.traverseExec(argument.object, options)
        const object = this.readMemval()
        const key = yield* evaluateKey.call(this, argument, options)
        this.popMemval()
        if (isNullish(object)) {
            this.throwError(astNode, 'TypeError', `Cannot read properties of ${nullishName(object)} (reading '${keyLabel(key)}')`)
        }
        const current = this.toPrimitiveAt(astNode, readMember.call(this, argument, object, key), 'number')
        const { newValue, returnValue } = this.updateOperatorHandler(astNode.operator, current, astNode.prefix)
        writeMember.call(this, argument, astNode, object, key, newValue, options)
        this.pushMemval(returnValue)
    } else if (argument.type === 'Identifier') {
        const current = this.toPrimitiveAt(astNode, readForUpdate.call(this, astNode, argument.name), 'number')
        const { newValue, returnValue } = this.updateOperatorHandler(astNode.operator, current, astNode.prefix)
        assignVariable.call(this, astNode, argument.name, newValue, options)
        this.pushMemval(returnValue)
    } else {
        throw new Error(`This code uses ${argument.type}, which the simulator can't run yet.`)
    }
    this.addEvaluatedStep(astNode)
}

const LOGICAL_ASSIGNMENTS = ['||=', '&&=', '??=']

execHandlers["AssignmentExpression"] = function* (astNode, options) {
    const isLine = this.startsLine(astNode)
    this.addEvaluatingStep(astNode)
    const left = astNode.left
    const isPlain = astNode.operator === '='
    // `a ||= b`, `a &&= b` and `a ??= b` change nothing when they skip the right side.
    let usedRight = isPlain
    const getRight = function* (this: Simulator): Run<JSValue> {
        usedRight = true
        // `total = total + n` or `total += n * 2` as a whole line: "Next: run total += n * 2."
        // has said that the right side comes first. `a ||= b` may skip it, so there it has its step.
        if (isLine && left.type === 'Identifier' && !LOGICAL_ASSIGNMENTS.includes(astNode.operator)) this.startValue(astNode.right)
        yield* this.traverseExec(astNode.right, options)
        return this.popMemval()
    }
    // The new value of `a += b` and the like, from the value a has now.
    const combine = function* (this: Simulator, current: JSValue): Run<JSValue> {
        const operator = astNode.operator.slice(0, -1)
        if (operator === '||' || operator === '&&' || operator === '??') {
            return this.needsRightSide(operator, current) ? yield* getRight.call(this) : current
        }
        const right = yield* getRight.call(this)
        // The value a has now belongs to no piece of code of its own, so the whole `a += b` asks.
        const sides = toOperands.call(this, operator, astNode, astNode.right, current, right)
        try {
            return this.binaryOperatorHandler(operator as ESTree.BinaryOperator, ...sides)
        } catch (error: unknown) {
            if (!(error instanceof Error) || isHostOverflow(error)) throw error
            return this.throwError(astNode, 'TypeError', error.message)
        }
    }

    if (left.type === "MemberExpression") {
        yield* this.traverseExec(left.object, options)
        const object = this.readMemval()
        const key = yield* evaluateKey.call(this, left, options)
        this.pushMemval(primitive(keyLabel(key)))

        let value: JSValue
        if (isPlain) {
            value = yield* getRight.call(this)
            if (isNullish(object)) {
                this.popMemval()
                this.popMemval()
                this.throwError(astNode, 'TypeError', `Cannot set properties of ${nullishName(object)} (setting '${keyLabel(key)}')`)
            }
        } else {
            if (isNullish(object)) {
                this.popMemval()
                this.popMemval()
                this.throwError(astNode, 'TypeError', `Cannot read properties of ${nullishName(object)} (reading '${keyLabel(key)}')`)
            }
            value = yield* combine.call(this, readMember.call(this, left, object, key))
        }

        this.popMemval()
        this.popMemval()
        // A property of a text or a number cannot be changed: the value is just given back.
        // A setter, when the property has one, runs in place of the write.
        if (usedRight) writeMember.call(this, left, astNode, object, key, value, options)
        this.pushMemval(value)
        this.addEvaluatedStep(astNode)
        return
    }

    if (left.type === 'Identifier') {
        const value = isPlain
            ? yield* getRight.call(this)
            : yield* combine.call(this, readForUpdate.call(this, astNode, left.name))
        if (usedRight) assignVariable.call(this, astNode, left.name, value, options)
        this.pushMemval(value)
        this.addEvaluatedStep(astNode)
        return
    }

    // [a, b] = [b, a] or { name } = user
    const value = yield* getRight.call(this)
    this.pushMemval(value)
    yield* this.bindPattern(left, value, options, (name, item) => assignVariable.call(this, astNode, name, item, options))
    this.addEvaluatedStep(astNode)
}

execHandlers["ConditionalExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)

    yield* this.traverseShown(astNode.test, options)

    const evaluatedTest = this.popMemval()
    const testBool = this.toBoolean(evaluatedTest)
    if (testBool) {
        yield* this.traverseExec(astNode.consequent, options)
    } else {
        yield* this.traverseExec(astNode.alternate, options)
    }

    this.addEvaluatedStep(astNode)
}

// a, b, c: works out each one and keeps the last value.
execHandlers["SequenceExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)
    for (const [position, expression] of astNode.expressions.entries()) {
        yield* this.traverseExec(expression, options)
        if (position < astNode.expressions.length - 1) this.popMemval()
    }
    this.addEvaluatedStep(astNode)
}

execHandlers["ArrayExpression"] = function* (astNode, options) {
    // `[]` and `[1, 2, 3]` are made as they are written: there is nothing to work out first.
    this.addEvaluatingStep(astNode, astNode.elements.every(element => !element || (element.type !== 'SpreadElement' && this.takesNoStep(element))))

    for (const element of astNode.elements) {
        if (!element) {
            this.pushMemval(JS_VALUE_UNDEFINED)
        } else {
            yield* this.traverseExec(element.type === 'SpreadElement' ? element.argument : element, options)
        }
    }
    const values = astNode.elements.map(() => this.popMemval()).reverse()
    // [1, , 3]: nothing is written between the commas, so that position stays empty.
    const elements = astNode.elements.flatMap((element, position) =>
        !element ? [JS_VALUE_HOLE] : element.type === 'SpreadElement' ? this.iterate(element.argument, values[position]) : [values[position]])

    this.createHeapObject({ elements })
    this.pushMemval({ type: "reference", ref: this.getLastRef() })
    this.addEvaluatedStep(astNode)
}

execHandlers["ObjectExpression"] = function* (astNode, options) {
    // So is `{ name: "pen", price: 2 }`.
    this.addEvaluatingStep(astNode, astNode.properties.every(property => property.type === 'Property' && !property.computed && property.kind === 'init' && this.takesNoStep(property.value)))

    for (const property of astNode.properties) {
        if (property.type === 'SpreadElement') {
            yield* this.traverseExec(property.argument, options)
            continue
        }
        if (property.computed) yield* this.traverseExec(property.key, options)
        yield* this.traverseExec(property.value, options)
    }

    // Taken off memval last to first, then put in the object first to last.
    const entries: ({ key: string, value: JSValue, property: ESTree.Property } | { spread: JSValue, property: ESTree.SpreadElement })[] = []
    for (const property of [...astNode.properties].reverse()) {
        if (property.type === 'SpreadElement') {
            entries.unshift({ spread: this.popMemval(), property })
            continue
        }
        const value = this.popMemval()
        const key = property.computed ? this.toPropertyKey(this.popMemval()) : this.getMemberKey(property)
        entries.unshift({ key, value, property })
    }

    const properties: Record<string, JSValue> = {}
    const flags: Record<string, PropertyFlags> = {}
    // the functions written in the object as a method, getter or setter
    const members: HeapRef[] = []
    let proto: HeapRef | null | undefined
    for (const entry of entries) {
        if ('spread' in entry) {
            if (isNullish(entry.spread)) continue
            // A getter of the copied object runs, and its answer is copied as a plain value.
            for (const key of this.getCopiedKeys(entry.spread)) {
                properties[key] = this.readProperty(entry.spread, key, entry.property)
                delete flags[key]
            }
            continue
        }
        const { key, value, property } = entry
        const isMember = property.method || property.kind !== 'init'
        if (isMember && value.type === 'reference') members.push(value.ref)
        // A function written here without a name takes the name of its property: `get area` for a getter.
        if (isMember || UNNAMED.includes(property.value.type)) {
            this.nameFunction(value, `${property.kind === 'init' ? '' : `${property.kind} `}${keyLabel(key)}`)
        }
        if (property.kind === 'get' || property.kind === 'set') {
            // get area() { … }: the property runs this function when it is read (or written, for set).
            if (value.type !== 'reference') continue
            flags[key] = flags[key]?.accessor ? { ...flags[key], [property.kind]: value.ref } : { accessor: true, [property.kind]: value.ref }
            properties[key] = JS_VALUE_UNDEFINED
        } else if (key === '__proto__' && !property.computed && !property.shorthand && !property.method) {
            // { __proto__: base }: the new object takes its missing properties from base.
            if (value.type === 'reference') proto = value.ref
            else if (value.value === null) proto = null
        } else if (key !== '__proto__') {
            properties[key] = value
            delete flags[key]
        }
    }

    const object = this.createHeapObject({ properties, proto })
    const objectRef = this.getLastRef()
    if (Object.keys(flags).length) object.flags = flags
    // A method like `greet() { … }` belongs to its object: it can use super, and new can't call it.
    for (const ref of members) this.setHomeObject(ref, objectRef)
    this.pushMemval({ type: "reference", ref: objectRef })
    this.addEvaluatedStep(astNode)
}

// A function is made as it is written, in one step.
execHandlers["FunctionExpression"] = function* (astNode, options) {
    this.pushMemval(this.createFunction(astNode, options.strict))
    this.addEvaluatedStep(astNode)
}

execHandlers["ArrowFunctionExpression"] = function* (astNode, options) {
    this.pushMemval(this.createFunction(astNode, options.strict))
    this.addEvaluatedStep(astNode)
}

// await promise: the function stops here until the promise has its value. The code that called
// it goes on meanwhile. Whoever runs the function's body sends the value (or the error) in.
execHandlers["AwaitExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)
    yield* this.traverseExec(astNode.argument, options)
    const sent = yield { kind: 'await', value: this.popMemval(), node: astNode }
    this.pushMemval(sent.value)
    // A rejected promise throws its error here, where a try around the await can catch it.
    if (sent.kind === 'throw') this.addThrownStep(astNode)
    this.addEvaluatedStep(astNode)
}

execHandlers["MemberExpression"] = function* (astNode, options) {
    yield* evaluateMember.call(this, astNode, options)
}

// a?.b, a?.(): when a is null or undefined, the whole expression is undefined.
execHandlers["ChainExpression"] = function* (astNode, options) {
    const offset = this.getMemvalOffset()
    try {
        yield* this.traverseExec(astNode.expression, options)
    } catch (signal) {
        if (signal !== SHORT_CIRCUIT) throw signal
        const value = this.popMemval()
        this.clearMemvalTo(offset)
        this.pushMemval(value)
        this.addEvaluatedStep(astNode)
    }
}

const CALLS: ESTree.Node['type'][] = ['CallExpression', 'NewExpression', 'TaggedTemplateExpression']

execHandlers["CallExpression"] = function* (astNode, options) {
    const callee = astNode.callee
    // `Math.max(a, b)`, `Number(text)`: a function built into JavaScript, known by its name. The
    // call runs in one step, which says what it does.
    const known = callee.type === 'Identifier' && this.takesNoStep(callee) ? this.getGlobal(callee.name) : undefined
    const isBuiltIn = callee.type === 'MemberExpression' ? readBuiltInFunction.call(this, callee) !== null : known !== undefined && this.isNativeFunction(known)
    // A method call starts with its object, read from left to right: `words.join(", ")`, and each
    // link of a chain like `text.trim().split(" ")`. A start step would name the last call first.
    const isLine = this.startsLine(astNode)
    this.addEvaluatingStep(astNode, isBuiltIn || callee.type === 'MemberExpression')
    if (callee.type === 'Super') {
        yield* callSuper.call(this, astNode, options)
        return
    }

    // A method call like user.greet() runs with `this` set to user.
    let thisValue: JSValue = JS_VALUE_UNDEFINED
    if (callee.type === 'MemberExpression') {
        thisValue = yield* evaluateMember.call(this, callee, options, true)
    } else {
        yield* this.traverseExec(callee, options)
    }
    if (astNode.optional && isNullish(this.readMemval())) {
        this.popMemval()
        this.pushMemval(JS_VALUE_UNDEFINED)
        this.addEvaluatedStep(astNode)
        throw SHORT_CIRCUIT
    }

    // `console.log(a + b)` as a whole line, or as the one value of its line: "Next: run
    // console.log(a + b)." has said that the one value in it comes first. A call in there
    // keeps its step: it says why that call runs before this one.
    if (isLine && isBuiltIn) {
        const worked = astNode.arguments.filter(argument => argument.type !== 'Identifier' && !this.takesNoStep(argument))
        if (worked.length === 1 && worked[0].type !== 'SpreadElement' && !CALLS.includes(worked[0].type)) this.startValue(worked[0])
    }
    const given = yield* evaluateArguments.call(this, astNode.arguments, options)
    const called = this.popMemval()
    if (!this.isCallable(called)) {
        this.throwError(astNode, 'TypeError', `${describeNode(callee)} is not a function`)
    }
    // A function made by bind() runs the function it was made from.
    const target = this.resolveBound(called, given, thisValue)
    const { fnValue, args } = target
    thisValue = target.thisValue
    const fn = this.getHeapObject(fnValue.ref) as FunctionObject
    if (fn.classNode) this.throwClassCall(astNode, fn)

    // A built-in function runs in one step: there is no code of it to show.
    if (fn.native) {
        this.pushMemval(this.callNative(astNode, fnValue, args, thisValue, false))
        this.noteNativeCall(fn.native)
        this.addEvaluatedStep(astNode)
        return
    }

    let bubbleUp
    try {
        bubbleUp = yield* this.callDirect(astNode, fnValue, args, thisValue)
    } catch (error) {
        if (error === BUBBLE_UP_TYPE.THROW) this.addRethrownStep(astNode)
        throw error
    }
    this.addEvaluatedStep(astNode, bubbleUp)
}

// tag`Hello ${name}!`: calls tag with the pieces of text first, then each value in between.
execHandlers["TaggedTemplateExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)
    const tag = astNode.tag
    const { quasis, expressions } = astNode.quasi
    let thisValue: JSValue = JS_VALUE_UNDEFINED
    if (tag.type === 'MemberExpression') {
        thisValue = yield* evaluateMember.call(this, tag, options)
    } else {
        yield* this.traverseExec(tag, options)
    }
    for (const expression of expressions) yield* this.traverseExec(expression, options)
    const values = expressions.map(() => this.popMemval()).reverse()
    const called = this.popMemval()
    if (!this.isCallable(called)) {
        this.throwError(astNode, 'TypeError', `${describeNode(tag)} is not a function`)
    }
    const isNative = Boolean((this.getHeapObject(called.ref) as FunctionObject).native)
    // The pieces of text: as they read, and (in .raw) as they are written, where \n is two letters.
    const texts = this.createTemplateTexts(quasis.map(part => part.value.cooked ?? undefined), quasis.map(part => part.value.raw), isNative)
    const target = this.resolveBound(called, [texts, ...values], thisValue)
    const fn = this.getHeapObject(target.fnValue.ref) as FunctionObject
    if (fn.classNode) this.throwClassCall(astNode, fn)

    if (fn.native) {
        this.pushMemval(this.callNative(astNode, target.fnValue, target.args, target.thisValue, false))
        this.noteNativeCall(fn.native)
        this.addEvaluatedStep(astNode)
        return
    }

    let bubbleUp
    try {
        bubbleUp = this.callFunction(astNode, target.fnValue, target.args, target.thisValue)
    } catch (error) {
        if (error === BUBBLE_UP_TYPE.THROW) this.addRethrownStep(astNode)
        throw error
    }
    this.addEvaluatedStep(astNode, bubbleUp)
}

// super(...) in a constructor: the class this one extends sets up the object first, then this
// class's own fields are added.
function* callSuper(this: Simulator, astNode: ESTree.CallExpression, options: TraverseASTOptions): Run {
    const target = this.getSuperTarget()
    const parent = target?.fn.classNode && typeof target.fn.proto === 'number' ? { type: 'reference', ref: target.fn.proto } as const : null
    if (target?.fn.extendsNull) this.throwNullSuper(astNode, target.fn)
    if (!target || !parent) throw new Error("'super()' can only be used in the constructor of a class that extends another.")
    const args = yield* evaluateArguments.call(this, astNode.arguments, options)
    const instance = this.lookupThis()
    if (instance.type !== 'reference') throw new Error("'super()' needs the new object as this.")
    if (!this.isAwaitingSuper()) this.throwError(astNode, 'ReferenceError', 'Super constructor may only be called once')
    const newTarget = this.lookupNewTarget()
    try {
        this.initializeInstance(astNode, parent, instance, args, newTarget.type === 'reference' ? newTarget.ref : undefined)
    } catch (error) {
        if (error === BUBBLE_UP_TYPE.THROW) this.addRethrownStep(astNode)
        throw error
    }
    this.noteSuperCalled()
    this.initializeFields(target.fn, instance)
    this.pushMemval(instance)
    this.addEvaluatedStep(astNode)
}

// new Person("Ana"): a new object, set up by the class.
execHandlers["NewExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)
    yield* this.traverseExec(astNode.callee as ESTree.Expression, options)
    const args = yield* evaluateArguments.call(this, astNode.arguments, options)
    const fnValue = this.popMemval()
    if (!this.isConstructor(fnValue)) {
        this.throwError(astNode, 'TypeError', `${describeNode(astNode.callee)} is not a constructor`)
    }
    const fn = this.getHeapObject(fnValue.ref) as FunctionObject
    let result: JSValue
    try {
        result = this.construct(astNode, fnValue, args)
    } catch (error) {
        if (error === BUBBLE_UP_TYPE.THROW && !fn.native) this.addRethrownStep(astNode)
        throw error
    }
    this.pushMemval(result)
    if (fn.native) this.noteNativeCall(fn.native)
    this.addEvaluatedStep(astNode)
}

// `this` is read in one step, like a variable.
execHandlers["ThisExpression"] = function* (astNode) {
    if (this.isAwaitingSuper()) {
        this.throwError(astNode, 'ReferenceError', "Must call super constructor in derived class before accessing 'this' or returning from derived constructor")
    }
    this.pushMemval(this.lookupThis())
    this.addEvaluatedStep(astNode)
}

// new.target: inside a function, what `new` was used on, or undefined for a call without new.
execHandlers["MetaProperty"] = function* (astNode) {
    this.addEvaluatingStep(astNode)
    if (astNode.meta.name !== 'new') throwCannotRun(astNode, `${astNode.meta.name}.${astNode.property.name}`)
    this.pushMemval(this.lookupNewTarget())
    this.addEvaluatedStep(astNode)
}

// The key of a class member: written out, worked out from [expression] when the class is made,
// or a #private name of this class.
function* evaluateMemberKey(this: Simulator, member: ESTree.MethodDefinition | ESTree.PropertyDefinition, classRef: HeapRef, options: TraverseASTOptions): Run<string> {
    if (member.key.type === 'PrivateIdentifier') return privateKey(classRef, member.key.name)
    if (!member.computed) return this.getMemberKey(member)
    yield* this.traverseExec(member.key, options)
    return this.toPropertyKey(this.popMemval())
}

// Makes a class: its prototype with the methods, getters and setters, and the class itself with
// the static parts. What each new object gets later (fields, #private methods) is kept on the class.
function* defineClass(this: Simulator, astNode: ESTree.Class, options: TraverseASTOptions): Run<JSValueReference> {
    let parent: JSValueReference | null = null
    let extendsNull = false
    if (astNode.superClass) {
        yield* this.traverseExec(astNode.superClass, options)
        const value = this.popMemval()
        if (value.type === 'primitive' && value.value === null) {
            extendsNull = true
        } else if (!this.isConstructor(value)) {
            this.throwError(astNode.superClass, 'TypeError', `Class extends value ${this.toString(value)} is not a constructor or null`)
        } else {
            parent = value
        }
    }
    const classRef = this.createClass(astNode, parent, extendsNull)
    if (astNode.type === 'ClassExpression' && astNode.id) this.hasNamedClassExpression = true
    const classObject = this.getHeapObject(classRef.ref) as FunctionObject
    const prototype = this.readProperty(classRef, 'prototype') as JSValueReference
    const inner: TraverseASTOptions = { ...options, strict: true, labels: undefined }
    const members: ClassMember[] = []
    // static fields and static { } blocks run once the class is made, in the order they are written
    const statics: ({ field: ESTree.PropertyDefinition, key: string } | { block: ESTree.StaticBlock })[] = []

    for (const member of astNode.body.body) {
        if (member.type === 'StaticBlock') {
            statics.push({ block: member })
            continue
        }
        const key = yield* evaluateMemberKey.call(this, member, classRef.ref, inner)
        if (member.type === 'PropertyDefinition') {
            if (member.static) statics.push({ field: member, key })
            else members.push({ kind: 'field', key, node: member })
            continue
        }
        if (member.kind === 'constructor') continue
        const isPrivate = member.key.type === 'PrivateIdentifier'
        const home = member.static ? classRef : prototype
        const fn = this.createFunction(member.value, true, home.ref, classRef.ref)
        this.nameFunction(fn, `${member.kind === 'method' ? '' : `${member.kind} `}${keyLabel(key)}`)
        if (isPrivate && !member.static) {
            // A #private method belongs to each object the class makes, not to the prototype.
            members.push({ kind: member.kind, key, fn: fn.ref })
        } else if (member.kind === 'method') {
            this.writeProperty(home.ref, key, fn)
            this.setFlags(home.ref, key, isPrivate ? { readonly: true } : { hidden: true })
        } else {
            // get area() { … } and set area(value) { … }: functions that run when area is read or written
            this.defineAccessor(home.ref, key, member.kind, fn.ref, !isPrivate)
        }
    }
    if (members.length) {
        classObject.members = members
        this.touchObject(classRef.ref)
    }

    // static count = 0 and static { … }: run with `this` as the class. They can use the class
    // by its name already.
    if (statics.length) {
        if (astNode.type === 'ClassDeclaration' && astNode.id) this.writeVariable(astNode.id.name, classRef)
        // Neither can pause: JavaScript allows no await or yield in a static field or block.
        yield* this.runInScope(astNode.body, SCOPE_KIND.BLOCK, this.getCurrentScope().id, () => this.noteClassScope(classRef.ref), () => {
            for (const item of statics) {
                if ('block' in item) {
                    const body = item.block.body
                    this.runToEnd(this.runInScope(item.block, SCOPE_KIND.BLOCK, this.getCurrentScope().id, () => {
                        hoistDeclarations.call(this, body, { isFunctionScope: true, strict: true })
                    }, function* () {
                        yield* this.runStatements(body, inner)
                    }))
                    continue
                }
                const { field, key } = item
                this.addExecutingStep(field)
                let value: JSValue = JS_VALUE_UNDEFINED
                if (field.value) {
                    this.runToEnd(this.traverseExec(field.value, inner))
                    value = this.popMemval()
                }
                this.writeProperty(classRef.ref, key, value)
                this.addExecutedStep(field)
            }
        }, classRef)
    }
    return classRef
}

execHandlers["ClassDeclaration"] = function* (astNode, options) {
    this.addExecutingStep(astNode)
    const classRef = yield* defineClass.call(this, astNode, options)
    if (astNode.id) this.writeVariable(astNode.id.name, classRef)
    this.addExecutedStep(astNode)
}

execHandlers["ClassExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)
    this.pushMemval(yield* defineClass.call(this, astNode, options))
    this.addEvaluatedStep(astNode)
}

// yield value, in a generator function: the call pauses here and hands the value to the code
// that woke it. yield* items hands out every item of another generator or list that way.
execHandlers["YieldExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)
    if (astNode.argument) {
        yield* this.traverseExec(astNode.argument, options)
    } else {
        this.pushMemval(JS_VALUE_UNDEFINED)
    }
    if (astNode.delegate) {
        if (options.asyncGenerator) yield* delegateAsyncYield.call(this, astNode)
        else yield* delegateYield.call(this, astNode)
    } else {
        yield* pauseAtYield.call(this, astNode)
    }
    this.addEvaluatedStep(astNode)
}
