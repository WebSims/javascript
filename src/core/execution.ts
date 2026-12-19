import * as ESTree from 'estree'
import { BUBBLE_UP_TYPE, DECLARATION_TYPE, SCOPE_KIND, FunctionObject, JSValue, JSValueReference, JS_VALUE_NAN, NodeHandlerMap, JS_VALUE_TDZ, JS_VALUE_UNDEFINED, Run, TraverseASTOptions } from "@/core/types"
import Simulator, { SHORT_CIRCUIT, describeNode, primitive } from '@/core/simulator'
import { hoistDeclarations, hoistLoopHead } from '@/core/hoisting'
import { createRegExp } from '@/core/regexp'
import type { Iteration } from '@/core/iteration'
import { delegateYield, pauseAtYield } from '@/core/generators'

// How each kind of node runs. Every handler is a generator, so the code of a function body can
// pause in the middle and go on later (see Run in core/types.ts). Inside a handler, other code
// runs with `yield*`: `yield* this.traverseExec(node, options)`.
export const execHandlers = {} as NodeHandlerMap

// Names JavaScript always knows, unless the code declares its own.
const GLOBAL_VALUES: Record<string, JSValue> = {
    undefined: JS_VALUE_UNDEFINED,
    NaN: JS_VALUE_NAN,
    Infinity: { type: 'primitive', value: Infinity },
}

// Code that makes a function or class without a name of its own: it takes the name of its variable.
const UNNAMED = ['ArrowFunctionExpression', 'FunctionExpression', 'ClassExpression']

const isNullish = (value: JSValue) => value.type === 'primitive' && (value.value === undefined || value.value === null)

const nullishName = (value: JSValue) => value.type === 'primitive' && value.value === null ? 'null' : 'undefined'

/* Helpers shared by the handlers */
// A helper that runs code is a generator, like the handlers: call it with
// `yield* helper.call(this, …)`. Add its name to the rule in eslint.config.js, which then
// catches a call without `yield*`.

// The property name of `object.name` or `object[expression]`. A computed name is worked out here.
function* evaluateKey(this: Simulator, node: ESTree.MemberExpression, options: TraverseASTOptions): Run<string> {
    if (node.computed) {
        yield* this.traverseExec(node.property, options)
        return this.toPropertyKey(this.popMemval())
    }
    if (node.property.type !== 'Identifier') {
        throw new Error(`This code uses ${node.property.type}, which the simulator can't run yet.`)
    }
    return node.property.name
}

// Reads `object.name`: leaves the value on memval and gives back the object, which a method call needs.
function* evaluateMember(this: Simulator, node: ESTree.MemberExpression, options: TraverseASTOptions): Run<JSValue> {
    this.addEvaluatingStep(node)
    if (node.object.type === 'Super') {
        // super.greet: the method of the class this one extends, run on the same object.
        const target = this.getSuperTarget()
        if (!target) throw new Error("'super' can only be used inside a class.")
        const key = yield* evaluateKey.call(this, node, options)
        const parent = this.getPrototypeRef({ type: 'reference', ref: target.homeObject })
        const value = parent === null ? JS_VALUE_UNDEFINED : this.readProperty({ type: 'reference', ref: parent }, key)
        this.pushMemval(value)
        this.addEvaluatedStep(node)
        return this.lookupThis()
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
        this.throwError(node, 'TypeError', `Cannot read properties of ${nullishName(object)} (reading '${key}')`)
    }
    const value = this.readProperty(object, key)
    this.popMemval()
    this.pushMemval(value)
    this.addEvaluatedStep(node)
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
    this.addExecutingStep(left)
    if (left.type === 'VariableDeclaration') {
        yield* this.bindPattern(left.declarations[0].id, item, options, (name, value) => this.writeVariable(name, value))
    } else if (left.type === 'MemberExpression') {
        yield* this.traverseExec(left.object, options)
        const object = this.popMemval()
        const key = yield* evaluateKey.call(this, left, options)
        if (object.type === 'reference') this.writeProperty(object.ref, key, item)
    } else {
        yield* this.bindPattern(left, item, options, (name, value) => assignVariable.call(this, left, name, value, options))
    }
    this.addExecutedStep(left)
}

/* Statements */

execHandlers["BlockStatement"] = function* (astNode, options) {
    yield* this.runBlock(astNode, options)
}

execHandlers["ExpressionStatement"] = function* (astNode, options) {
    this.addExecutingStep(astNode)
    yield* this.traverseExec(astNode.expression, options)
    this.popMemval()
    this.addExecutedStep(astNode)
}

execHandlers["EmptyStatement"] = function* (astNode) {
    this.addExecutingStep(astNode)
    this.addExecutedStep(astNode)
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
        yield* this.traverseExec(astNode.argument, options)
    } else {
        this.pushMemval(JS_VALUE_UNDEFINED)
    }
    this.addExecutedStep(astNode, BUBBLE_UP_TYPE.RETURN)
    throw BUBBLE_UP_TYPE.RETURN
}

execHandlers["ThrowStatement"] = function* (astNode, options) {
    this.addExecutingStep(astNode)
    yield* this.traverseExec(astNode.argument, options)
    this.addThrownStep(astNode)
}

execHandlers["TryStatement"] = function* (astNode, options) {
    this.addExecutingStep(astNode)
    const height = this.getMemvalHeight()
    // how the try (or catch) part ended, when it did not reach its end
    let completion: unknown = null

    try {
        yield* this.traverseExec(astNode.block, options)
    } catch (bubbleUp) {
        if (bubbleUp === BUBBLE_UP_TYPE.THROW && astNode.handler) {
            const handler = astNode.handler
            // The error takes the place of whatever the interrupted code was working on.
            this.clearMemval(height)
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

execHandlers["IfStatement"] = function* (astNode, options) {
    this.addExecutingStep(astNode)

    yield* this.traverseExec(astNode.test, options)
    const evaluatedTest = this.popMemval()
    const testBool = this.toBoolean(evaluatedTest)
    if (testBool) {
        yield* this.traverseExec(astNode.consequent, options)
    } else if (astNode.alternate) {
        yield* this.traverseExec(astNode.alternate, options)
    }

    this.addExecutedStep(astNode)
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
        while (true) {
            if (astNode.test) {
                yield* this.traverseExec(astNode.test, inner)
                if (!this.toBoolean(this.popMemval())) break
            }
            if ((yield* runLoopBody.call(this, astNode.body, inner, labels)) === 'break') break
            if (hasOwnVariables) this.renewCurrentScope()
            if (astNode.update) {
                yield* this.traverseExec(astNode.update, inner)
                this.popMemval()
            }
        }
    })

    this.addExecutedStep(astNode)
}

execHandlers["WhileStatement"] = function* (astNode, options) {
    const labels = options.labels
    const inner = { ...options, labels: undefined }
    this.addExecutingStep(astNode)
    while (true) {
        yield* this.traverseExec(astNode.test, inner)
        if (!this.toBoolean(this.popMemval())) break
        if ((yield* runLoopBody.call(this, astNode.body, inner, labels)) === 'break') break
    }
    this.addExecutedStep(astNode)
}

execHandlers["DoWhileStatement"] = function* (astNode, options) {
    const labels = options.labels
    const inner = { ...options, labels: undefined }
    this.addExecutingStep(astNode)
    while (true) {
        if ((yield* runLoopBody.call(this, astNode.body, inner, labels)) === 'break') break
        yield* this.traverseExec(astNode.test, inner)
        if (!this.toBoolean(this.popMemval())) break
    }
    this.addExecutedStep(astNode)
}

// for (const item of items): one round per item of an array, per letter of a text, or per
// item an iterator hands out.
execHandlers["ForOfStatement"] = function* (astNode, options) {
    if (astNode.await) throw new Error("This code uses for await, which the simulator can't run yet.")
    const labels = options.labels
    const inner = { ...options, labels: undefined }
    this.addExecutingStep(astNode)
    yield* this.traverseExec(astNode.right, inner)
    const items = this.openIteration(astNode.right, this.popMemval(), 'the loop')
    const hasOwnVariables = astNode.left.type === 'VariableDeclaration' && astNode.left.kind !== 'var'

    yield* this.runInScope(astNode, SCOPE_KIND.LOOP, this.getCurrentScope().id, () => {
        hoistLoopHead.call(this, astNode.left)
    }, function* () {
        for (let index = 0; ; index++) {
            const item = items.next()
            if (!item) break
            if (index > 0 && hasOwnVariables) this.renewCurrentScope()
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
    const keys = isNullish(object) ? [] : this.getKeys(object)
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
            yield* this.traverseExec(item.test, inner)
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

execHandlers["Literal"] = function* (astNode) {
    this.addEvaluatingStep(astNode)
    if ('regex' in astNode && astNode.regex) {
        // /\d+/g: a new regular expression object, each time the code gets here.
        this.pushMemval(createRegExp.call(this, astNode, astNode.regex.pattern, astNode.regex.flags))
        this.addEvaluatedStep(astNode)
        return
    }
    this.pushMemval({ type: "primitive", value: astNode.value })
    this.addEvaluatedStep(astNode)
}

execHandlers["Identifier"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)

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
    const known = GLOBAL_VALUES[astNode.name] ?? this.getGlobal(astNode.name)
    if (known || options.typeof) {
        this.pushMemval(known ?? JS_VALUE_UNDEFINED)
        this.addEvaluatedStep(astNode)
        return
    }
    this.throwError(astNode, 'ReferenceError', `${astNode.name} is not defined`)
}

execHandlers["TemplateLiteral"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)
    let text = astNode.quasis[0].value.cooked ?? ''
    for (const [position, expression] of astNode.expressions.entries()) {
        yield* this.traverseExec(expression, options)
        text += this.toString(this.popMemval()) + (astNode.quasis[position + 1].value.cooked ?? '')
    }
    this.pushMemval(primitive(text))
    this.addEvaluatedStep(astNode)
}

execHandlers["BinaryExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)

    if (astNode.left.type === 'PrivateIdentifier') {
        throw new Error("This code uses #private names, which the simulator can't run yet.")
    }
    yield* this.traverseExec(astNode.left, options)
    yield* this.traverseExec(astNode.right, options)

    const evaluatedRight = this.popMemval()
    const evaluatedLeft = this.popMemval()

    let evaluatedValue: JSValue
    try {
        evaluatedValue = this.binaryOperatorHandler(astNode.operator, evaluatedLeft, evaluatedRight)
    } catch (error: unknown) {
        this.throwError(astNode, 'TypeError', error instanceof Error ? error.message : 'Unknown error')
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
    this.addEvaluatingStep(astNode)
    const argument = astNode.argument

    if (astNode.operator === 'delete') {
        if (argument.type === 'MemberExpression') {
            yield* this.traverseExec(argument.object, options)
            const object = this.readMemval()
            const key = yield* evaluateKey.call(this, argument, options)
            this.popMemval()
            if (isNullish(object)) {
                this.throwError(astNode, 'TypeError', `Cannot convert undefined or null to object`)
            }
            if (object.type === "reference") this.deleteProperty(object.ref, key)
            this.pushMemval(primitive(true))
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
        const evaluatedValue = this.popMemval()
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
            this.throwError(astNode, 'TypeError', `Cannot read properties of ${nullishName(object)} (reading '${key}')`)
        }
        const { newValue, returnValue } = this.updateOperatorHandler(astNode.operator, this.readProperty(object, key), astNode.prefix)
        if (object.type === "reference") this.writeProperty(object.ref, key, newValue)
        this.pushMemval(returnValue)
    } else if (argument.type === 'Identifier') {
        const current = readForUpdate.call(this, astNode, argument.name)
        const { newValue, returnValue } = this.updateOperatorHandler(astNode.operator, current, astNode.prefix)
        assignVariable.call(this, astNode, argument.name, newValue, options)
        this.pushMemval(returnValue)
    } else {
        throw new Error(`This code uses ${argument.type}, which the simulator can't run yet.`)
    }
    this.addEvaluatedStep(astNode)
}

execHandlers["AssignmentExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)
    const left = astNode.left
    const isPlain = astNode.operator === '='
    // `a ||= b`, `a &&= b` and `a ??= b` change nothing when they skip the right side.
    let usedRight = isPlain
    const getRight = function* (this: Simulator): Run<JSValue> {
        usedRight = true
        yield* this.traverseExec(astNode.right, options)
        return this.popMemval()
    }
    // The new value of `a += b` and the like, from the value a has now.
    const combine = function* (this: Simulator, current: JSValue): Run<JSValue> {
        const operator = astNode.operator.slice(0, -1)
        if (operator === '||' || operator === '&&' || operator === '??') {
            return this.needsRightSide(operator, current) ? yield* getRight.call(this) : current
        }
        return this.binaryOperatorHandler(operator as ESTree.BinaryOperator, current, yield* getRight.call(this))
    }

    if (left.type === "MemberExpression") {
        yield* this.traverseExec(left.object, options)
        const object = this.readMemval()
        const key = yield* evaluateKey.call(this, left, options)
        this.pushMemval(primitive(key))

        let value: JSValue
        if (isPlain) {
            value = yield* getRight.call(this)
            if (isNullish(object)) {
                this.popMemval()
                this.popMemval()
                this.throwError(astNode, 'TypeError', `Cannot set properties of ${nullishName(object)} (setting '${key}')`)
            }
        } else {
            if (isNullish(object)) {
                this.popMemval()
                this.popMemval()
                this.throwError(astNode, 'TypeError', `Cannot read properties of ${nullishName(object)} (reading '${key}')`)
            }
            value = yield* combine.call(this, this.readProperty(object, key))
        }

        this.popMemval()
        this.popMemval()
        // In strict mode, a write to a frozen object is an error. Elsewhere it just does nothing.
        if (object.type === "reference" && usedRight && options.strict && this.isFrozen(object.ref)) {
            const maker = this.readProperty(object, 'constructor')
            const name = this.isCallable(maker) ? this.getFunctionName(this.getHeapObject(maker.ref) as FunctionObject) : 'Object'
            const what = this.getHeapObject(object.ref).type === 'array' ? '[object Array]' : `#<${name}>`
            this.throwError(astNode, 'TypeError', this.hasOwnKey(object, key)
                ? `Cannot assign to read only property '${key}' of object '${what}'`
                : `Cannot add property ${key}, object is not extensible`)
        }
        // A property of a text or a number cannot be changed: the value is just given back.
        if (object.type === "reference" && usedRight) this.writeProperty(object.ref, key, value)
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

    yield* this.traverseExec(astNode.test, options)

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
    this.addEvaluatingStep(astNode)

    for (const element of astNode.elements) {
        if (!element) {
            this.pushMemval(JS_VALUE_UNDEFINED)
        } else {
            yield* this.traverseExec(element.type === 'SpreadElement' ? element.argument : element, options)
        }
    }
    const values = astNode.elements.map(() => this.popMemval()).reverse()
    const elements = astNode.elements.flatMap((element, position) =>
        element?.type === 'SpreadElement' ? this.iterate(element.argument, values[position]) : [values[position]])

    this.createHeapObject({ elements })
    this.pushMemval({ type: "reference", ref: this.getLastRef() })
    this.addEvaluatedStep(astNode)
}

execHandlers["ObjectExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)

    for (const property of astNode.properties) {
        if (property.type === 'SpreadElement') {
            yield* this.traverseExec(property.argument, options)
            continue
        }
        if (property.kind !== 'init') {
            throw new Error(`This code uses a ${property.kind}ter, which the simulator can't run yet.`)
        }
        if (property.computed) yield* this.traverseExec(property.key, options)
        yield* this.traverseExec(property.value, options)
    }

    // Taken off memval last to first, then put in the object first to last.
    const entries: ({ key: string, value: JSValue } | { spread: JSValue })[] = []
    for (const property of [...astNode.properties].reverse()) {
        if (property.type === 'SpreadElement') {
            entries.unshift({ spread: this.popMemval() })
            continue
        }
        const value = this.popMemval()
        const key = property.computed
            ? this.toPropertyKey(this.popMemval())
            : property.key.type === 'Identifier' ? property.key.name : String((property.key as ESTree.Literal).value)
        entries.unshift({ key, value })
    }

    const properties: Record<string, JSValue> = {}
    for (const entry of entries) {
        if ('spread' in entry) {
            if (!isNullish(entry.spread)) {
                for (const key of this.getKeys(entry.spread)) properties[key] = this.readProperty(entry.spread, key)
            }
        } else {
            properties[entry.key] = entry.value
        }
    }

    this.createHeapObject({ properties })
    const objectRef = this.getLastRef()
    // A method like `greet() { … }` belongs to its object: it can use super, and new can't call it.
    for (const property of astNode.properties) {
        if (property.type !== 'Property' || !property.method) continue
        const method = properties[property.key.type === 'Identifier' && !property.computed ? property.key.name : '']
        const fn = method?.type === 'reference' ? this.getHeapObject(method.ref) as FunctionObject : undefined
        if (method?.type === 'reference' && fn?.type === 'function' && fn.node === property.value) this.setHomeObject(method.ref, objectRef)
    }
    this.pushMemval({ type: "reference", ref: objectRef })
    this.addEvaluatedStep(astNode)
}

execHandlers["FunctionExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)
    this.pushMemval(this.createFunction(astNode, options.strict))
    this.addEvaluatedStep(astNode)
}

execHandlers["ArrowFunctionExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)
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
    const height = this.getMemvalHeight()
    try {
        yield* this.traverseExec(astNode.expression, options)
    } catch (signal) {
        if (signal !== SHORT_CIRCUIT) throw signal
        const value = this.popMemval()
        this.clearMemval(height)
        this.pushMemval(value)
        this.addEvaluatedStep(astNode)
    }
}

execHandlers["CallExpression"] = function* (astNode, options) {
    this.addEvaluatingStep(astNode)
    const callee = astNode.callee
    if (callee.type === 'Super') {
        yield* callSuper.call(this, astNode, options)
        return
    }

    // A method call like user.greet() runs with `this` set to user.
    let thisValue: JSValue = JS_VALUE_UNDEFINED
    if (callee.type === 'MemberExpression') {
        thisValue = yield* evaluateMember.call(this, callee, options)
    } else {
        yield* this.traverseExec(callee, options)
    }
    if (astNode.optional && isNullish(this.readMemval())) {
        this.popMemval()
        this.pushMemval(JS_VALUE_UNDEFINED)
        this.addEvaluatedStep(astNode)
        throw SHORT_CIRCUIT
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
        bubbleUp = this.callFunction(astNode, fnValue, args, thisValue)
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
    if (!target || !parent) throw new Error("'super()' can only be used in the constructor of a class that extends another.")
    const args = yield* evaluateArguments.call(this, astNode.arguments, options)
    const instance = this.lookupThis()
    if (instance.type !== 'reference') throw new Error("'super()' needs the new object as this.")
    try {
        this.initializeInstance(astNode, parent, instance, args)
    } catch (error) {
        if (error === BUBBLE_UP_TYPE.THROW) this.addRethrownStep(astNode)
        throw error
    }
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

execHandlers["ThisExpression"] = function* (astNode) {
    this.addEvaluatingStep(astNode)
    this.pushMemval(this.lookupThis())
    this.addEvaluatedStep(astNode)
}

// Makes a class: its prototype with the methods, and the class itself with the static parts.
function* defineClass(this: Simulator, astNode: ESTree.Class, options: TraverseASTOptions): Run<JSValueReference> {
    let parent: JSValueReference | null = null
    if (astNode.superClass) {
        yield* this.traverseExec(astNode.superClass, options)
        const value = this.popMemval()
        if (!this.isConstructor(value)) {
            this.throwError(astNode.superClass, 'TypeError', `Class extends value ${this.toString(value)} is not a constructor or null`)
        }
        parent = value
    }
    const classRef = this.createClass(astNode, parent)
    const prototype = this.readProperty(classRef, 'prototype') as JSValueReference
    const statics: ESTree.PropertyDefinition[] = []

    for (const member of astNode.body.body) {
        if (member.type === 'StaticBlock') {
            throw new Error("This code uses a static block, which the simulator can't run yet.")
        }
        if (member.type === 'PropertyDefinition') {
            this.getMemberKey(member)
            if (member.static) statics.push(member)
            continue
        }
        if (member.kind === 'constructor') continue
        if (member.kind !== 'method') {
            throw new Error(`This code uses a ${member.kind}ter, which the simulator can't run yet.`)
        }
        const key = this.getMemberKey(member)
        const home = member.static ? classRef : prototype
        this.writeProperty(home.ref, key, this.createFunction(member.value, true, home.ref))
    }

    // static count = 0: set on the class itself, with `this` as the class.
    if (statics.length) {
        yield* this.runInScope(astNode.body, SCOPE_KIND.BLOCK, this.getCurrentScope().id, () => { }, () => {
            for (const member of statics) {
                this.addExecutingStep(member)
                let value: JSValue = JS_VALUE_UNDEFINED
                if (member.value) {
                    this.runToEnd(this.traverseExec(member.value, { ...options, strict: true }))
                    value = this.popMemval()
                }
                this.writeProperty(classRef.ref, this.getMemberKey(member), value)
                this.addExecutedStep(member)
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
        yield* delegateYield.call(this, astNode)
    } else {
        yield* pauseAtYield.call(this, astNode)
    }
    this.addEvaluatedStep(astNode)
}
