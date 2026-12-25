import * as ESTree from 'estree'
import type { DeclarationType, JSValue, RunStop, Scope } from '@/core/types'
import type { Anchor, Layer } from '@/core/stepViews/types'
import { isHole } from '@/core/types'
import { Memory, formatError, formatShort, formatSaid, isEmptyScope, isFunctionValue, isSameValue, isTaken, isTdz } from '@/core/stepViews/values'
import { RangedNode, lineStart, rangeKey } from '@/core/stepViews/code'
import { findRow, getReadScope, groupScopesByLayer } from '@/core/stepViews/memory'
import { listAll, listNames } from '@/core/stepViews/words'
import { describeLoopOut, nameLoop } from '@/core/stepViews/readLoops'
import { FrameState, Moment, PendingCall, Reader, Tools, functionOf, nameOf, release } from '@/core/stepViews/reading'
import { describeCallbackEnd, isQueueCaller } from '@/core/stepViews/readQueues'
import { describeNew, describeNewEnd, describeSuper } from '@/core/stepViews/readClasses'
import { BUILDERS, addBuilt, refOfBuilt, startBuilding } from '@/core/stepViews/building'
import { CompareCall, ItemCall, describeCompareCall, describeCompareEnd, describeItemCall, describeItemEnd, readCompareCall, readItemCall } from '@/core/stepViews/readItems'
import { Stuck, findStuck } from '@/core/stuck'
import { isAdvanced, say } from '@/core/stepViews/level'

// The steps that open and close cards: the start and the end of the run, scopes, calls.

// The run starts: the main program gets its card.
export const readScriptStart: Reader = (tools, moment) => {
    const { code } = tools
    const { reading, frames, note } = moment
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
    note.sentence = say('The computer is ready to run this code, one small step at a time.', 'Ready to execute the script, one step at a time.')
}

type Declared = { variableName: string, declarationType: DeclarationType }

// "is" for one name, "are" for more.
const isAre = (names: string[]) => names.length > 1 ? 'are' : 'is'

// The words of JavaScript for the names a scope sets up before its code runs: a function
// declaration is hoisted whole, let, const and class wait in the TDZ, var starts as undefined.
const sayHoisted = (declared: Declared[]): string => {
    const names = [...new Set(declared.map(item => item.variableName))]
    // a function written in a block is set up twice under its one name
    const typeOf = (name: string) => declared.some(item => item.variableName === name && item.declarationType === 'function') ? 'function'
        : declared.find(item => item.variableName === name)?.declarationType
    const functions = names.filter(name => typeOf(name) === 'function')
    const waiting = names.filter(name => ['let', 'const', 'class'].includes(typeOf(name) ?? ''))
    const vars = names.filter(name => !functions.includes(name) && !waiting.includes(name))
    const parts: string[] = []
    if (functions.length) parts.push(`the function declaration${functions.length > 1 ? 's' : ''} ${listAll(functions)} ${isAre(functions)} created whole.`)
    if (waiting.length) parts.push(`${listAll(waiting)} ${isAre(waiting)} hoisted but ${waiting.length > 1 ? 'stay' : 'stays'} uninitialized (TDZ) until ${waiting.length > 1 ? 'their lines run' : 'its line runs'}.`)
    if (vars.length) parts.push(`${listAll(vars)} ${isAre(vars)} hoisted and initialized to undefined.`)
    if (!parts.length) return 'Hoisting: there is nothing to declare.'
    return `Hoisting: ${parts.join(' ')}`
}

// Room is made for the names of a scope. A variable made in a loop or a block is gone when
// that part of the code is done.
const describeRoom = (declared: Declared[], block: string | undefined) => {
    // a function written in a block is set up twice under its one name
    const names = [...new Set(declared.map(item => item.variableName))]
    const lives = names.length > 1 ? 'They live' : 'It lives'
    if (isAdvanced()) {
        return block
            ? `${listAll(names)} ${isAre(names)} declared in the block scope of ${block === 'block' ? 'this block' : `the ${block}`}.`
            : sayHoisted(declared)
    }
    return block
        ? `Make room for ${listAll(names)}. ${lives} only inside ${block === 'block' ? 'this { } block' : `the ${block}`}.`
        : `Make room for ${names.join(', ')} here.`
}

// `let score = 0` in a block, where a variable score outside has a value already: most likely
// the line is meant to change that one. The words say that it is another variable.
const sayHidden = (names: string[], opened: Scope, memory: Moment['memory']): string => {
    const isHeld = (name: string) => {
        let scope: Scope | undefined = opened
        while (scope?.parentId !== null && scope?.parentId !== undefined) {
            const parentId: number = scope.parentId
            scope = memory.scopes.find(item => item.id === parentId) ?? memory.ended[parentId]
            const held = scope && Object.prototype.hasOwnProperty.call(scope.variables, name) ? scope.variables[name] : undefined
            // a name outside without a value yet is made further down, or is the other half of a function written in a block
            if (held) return !isTdz(held.value) && !(held.value.type === 'primitive' && held.value.value === undefined) && !['global', 'function', 'class'].includes(held.declarationType)
        }
        return false
    }
    const hidden = [...new Set(names)].filter(isHeld)
    if (hidden.length !== 1) return ''
    return say(` The ${hidden[0]} outside is another variable, and keeps its value.`, ` It shadows the outer ${hidden[0]}, which keeps its value.`)
}

// A scope opens: the card of a call, or a block inside a card. A loop or a block makes room
// for its names in the same step.
export const readScopeOpening: Reader = (tools, moment) => {
    const { reading, frames, frame, step, node, heap, note } = moment
    const change = step.memoryChange
    if (change.type !== 'push_scope') return
    const declared = change.declarations ?? []
    const names = declared.map(declaration => declaration.variableName)
    const made = declared.filter(declaration => declaration.declarationType === 'let' || declaration.declarationType === 'const').map(declaration => declaration.variableName)
    const room = names.length ? describeRoom(declared, tools.blockOf(change.scope.id)) + sayHidden(made, change.scope, moment.memory) : ''
    if (change.kind === 'program') {
        note.sentence = say('The main program gets the first card, with its own memory.', 'The global execution context is pushed onto the call stack, with the global scope.')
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
            fn: call.fn,
            codeRange: call.codeRange,
            headerRange: call.headerRange,
            root: null,
            subs: new Map(),
            status: 'running',
            waitingAt: null,
            argRanges: call.argRanges,
            calledBy: call.calledBy,
            itemCall: call.itemCall,
            compare: call.compare,
            accessor: call.accessor,
            keepsCode: call.keepsCode,
            isAsync: call.isAsync,
            isAsyncGenerator: call.isAsyncGenerator,
            made: call.made,
            calledOn: call.calledOn,
            missing: call.missing,
            extra: call.extra,
            params: call.params,
            defaults: call.defaults,
        })
        const { title } = call
        const waiter = nameOf(caller, true)
        if (call.accessor === 'set') {
            note.sentence = say(`A new card opens for the setter, ${title}. ${waiter} waits until it is done.`, `The setter ${title} is pushed onto the call stack. ${waiter} waits until it returns.`)
        } else if (call.accessor === 'get') {
            note.sentence = say(`A new card opens for the getter, ${title}. ${waiter} waits for its answer.`, `The getter ${title} is pushed onto the call stack. ${waiter} waits for its return value.`)
        } else if (call.isAsync) {
            note.sentence = say(`A new card opens for ${title}. It is an async function: it runs like any other call until its first await.`, `${title} is pushed onto the call stack. An async function runs synchronously until its first await.`)
        } else if (isQueueCaller(call.calledBy)) {
            note.sentence = say(`A new card opens for ${title}.`, `${title} is pushed onto the call stack.`)
        } else if (call.calledBy && USES_ANSWER.includes(call.calledBy)) {
            // The answer of a function that a built-in calls goes to the built-in, not to the line.
            note.sentence = say(`A new card opens for ${title}. ${call.calledBy} waits for its answer.`, `${title} is pushed onto the call stack. ${call.calledBy} waits for its return value.`)
        } else if (call.calledBy === 'forEach') {
            note.sentence = say(`A new card opens for ${title}. forEach waits until it is done.`, `${title} is pushed onto the call stack. forEach waits until it returns.`)
        } else {
            note.sentence = say(`A new card opens for ${title}. ${waiter} waits for its answer.`, `${title} is pushed onto the call stack with a new function scope. ${waiter} waits for its return value.`)
        }
        // A function without inputs has no step that names them: said here.
        if (call.extra?.length && call.params.length === 0) {
            const extra = `${listAll(call.extra)} ${isAre(call.extra)}`
            note.sentence += say(` The function takes no values, so ${extra} not used.`, ` It declares no parameters, so the extra argument${call.extra.length > 1 ? 's' : ''} ${extra} ignored.`)
        }
    } else if (change.kind === 'loop') {
        const named = nameLoop(tools, node)
        const start = say(`Start ${named}.`, `Enter ${named}.`)
        note.sentence = names.length ? `${start} ${room}` : start
    } else if (change.kind === 'catch') {
        // The error passes over what is left of the try, from the line that stopped on.
        const tried = tools.deciders.catches.get(node as ESTree.Node)
        const rest: [number, number] | null = tried && frame.failedAt !== undefined ? [frame.failedAt, (tried.block as RangedNode).range[1] - 1] : null
        const isLeft = rest !== null && rest[0] >= (tried?.block as RangedNode).range[0] && /[^\s}]/.test(tools.code.slice(...rest))
        // the line the error stopped keeps its mark while the catch runs
        const failedAt = rest !== null && rest[0] >= (tried?.block as RangedNode).range[0] ? { failedAt: rest[0] } : null
        if (tried) frame.choices = [...(frame.choices ?? []).filter(choice => choice.node !== tried), { node: tried, skipped: isLeft ? rest : null, isOver: false, ...failedAt }]
        frame.failedAt = undefined
        note.sentence = isLeft
            ? say('Jump to the catch block. The rest of the try is skipped.', 'Control jumps to the catch block. The rest of the try block is skipped.')
            : say('Jump to the catch block.', 'Control jumps to the catch block.')
    } else if (node.type === 'ClassBody') {
        // The scope of a class's own (static) parts has the class as `this`.
        note.sentence = isFunctionValue(change.scope.thisValue, heap)
            ? say('Set up what the class keeps for itself: its static parts.', 'Evaluate the static members of the class, with this bound to the class.')
            : say('Set up the fields of the new object.', 'Initialize the fields of the new instance.')
    } else if (node.type === 'StaticBlock') {
        const rest = names.length ? ` ${room}` : ''
        note.sentence = say(`Go inside the static { } block. It runs once, now that the class is made.${rest}`, `Enter the static initialization block. It runs once, when the class is defined.${rest}`)
    } else {
        // A block opens a scope only when it has names: making room for them says that it starts.
        note.sentence = names.length ? room : node.type === 'SwitchStatement'
            ? say('Go inside the switch.', 'Enter the switch block.')
            : say('Go inside the { } block.', 'Enter the block statement.')
    }
}

// The names of a scope are set up, before its code runs: functions, variables, inputs.
export const readHoisting: Reader = (tools, moment) => {
    const { show } = tools
    const { frames, step, frame, node, memory, heap, note } = moment
    if (step.memoryChange.type !== 'declaration') return
    const declarations = step.memoryChange.declarations
    const names = declarations.map(declaration => declaration.variableName)

    if (node.type === 'Program') {
        const functions = declarations.filter(d => d.declarationType === 'function').map(d => d.variableName)
        const variables = declarations.filter(d => d.declarationType !== 'function').map(d => d.variableName)
        const parts = ['First, the computer reads all the code.']
        if (functions.length) parts.push(`It saves the ${functions.length > 1 ? 'functions' : 'function'} ${listAll(functions)} in memory.`)
        if (variables.length) parts.push(`It makes room for ${listAll(variables)}, empty for now.`)
        if (!functions.length && !variables.length) parts.push('There is nothing to set up yet.')
        note.sentence = say(parts.join(' '), sayHoisted(declarations))
        // Each function goes from where it is written into memory, under its name.
        for (const statement of (node as unknown as ESTree.Program).body) {
            if (statement.type !== 'FunctionDeclaration' || !statement.id || !functions.includes(statement.id.name)) continue
            const start = (statement as RangedNode).range[0]
            note.flights.push({
                kind: 'write',
                text: 'function',
                type: 'function',
                from: { layerId: frame.id, place: 'code', range: [start, (statement.body as RangedNode).range[0] - 1] },
                to: { layerId: frame.id, place: 'memory', name: statement.id.name },
            })
        }
        return
    }

    const params = declarations.filter(d => d.declarationType === 'param')
    const block = tools.blockOf(memory.scopes[declarations[0]?.scopeIndex]?.id)
    if (params.length && block === 'catch') {
        // The error that was thrown lands in the name the catch gives it.
        const others = declarations.filter(d => d.declarationType !== 'param').map(d => d.variableName)
        const error = formatError(params[0].initialValue, heap)
        note.sentence = say(`The catch gets the error as ${params[0].variableName}: ${error}.`, `The exception is bound to the catch parameter ${params[0].variableName}: ${error}.`)
        if (others.length) note.sentence += say(` It also makes room for ${listAll(others)}.`, ` ${listAll(others)} ${isAre(others)} declared in the catch block.`)
    } else if (params.length) {
        // An input that takes the value after its =, like the `b = 10` of add(a, b = 10): the
        // call gave no value for it, or undefined.
        const defaults = (frame.defaults ?? []).filter(item => params.some(d => d.variableName === item.name))
        const isDefault = (name: string) => defaults.some(item => item.name === name)
        const areAllDefaults = params.length > 1 && params.every(d => isDefault(d.variableName))
        const one = say(', the value after its =', ', its default value')
        const all = say(', the values after their =', ', their default values')
        const inputs = listAll(params.map(d => `${d.variableName} = ${formatSaid(d.initialValue, heap)}${isDefault(d.variableName) && !areAllDefaults ? one : ''}`))
        note.sentence = say(`${frame.title} gets its own memory: ${inputs}${areAllDefaults ? all : ''}.`, `The parameters of ${frame.title} are bound in its scope: ${inputs}${areAllDefaults ? all : ''}.`)
        // An input the call gave no value for is undefined: said, since a sum with it is NaN later.
        const missing = params.filter(d => frame.missing?.includes(d.variableName)).map(d => d.variableName)
        if (missing.length) note.sentence += say(` The call gives no value for ${listAll(missing)}.`, ` No argument is passed for ${listAll(missing)}.`)
        // `add(2, 3, 4)` for add(a, b): the 4 lands nowhere
        const extra = frame.extra ?? []
        const taken = frame.params?.length ?? 0
        if (extra.length) {
            note.sentence += say(
                ` The function takes ${taken === 1 ? '1 value' : `${taken} values`}, so ${listAll(extra)} ${isAre(extra)} not used.`,
                ` It declares ${taken === 1 ? '1 parameter' : `${taken} parameters`}, so the extra argument${extra.length > 1 ? 's' : ''} ${listAll(extra)} ${isAre(extra)} ignored.`,
            )
        }
        const caller = frames[frames.length - 2]
        // A function that calls itself: the call that waits has the same names, with its own values.
        const isSame = !!caller && !frame.calledBy && caller.codeRange[0] === frame.codeRange[0] && caller.codeRange[1] === frame.codeRange[1]
        const own = listAll(params.map(d => d.variableName))
        if (isSame && defaults.length === 0 && missing.length === 0) note.sentence += say(` ${caller.title} keeps its own ${own}.`, ` ${caller.title} keeps its own ${own}: each call has its own execution context.`)
        params.forEach((param, position) => {
            const from = frame.argRanges[position] ?? caller?.waitingAt
            // A value after an = does not come from the call.
            if (isDefault(param.variableName)) return
            if (!caller || !from || isFunctionValue(param.initialValue, heap)) return
            note.flights.push({
                kind: 'argument',
                ...show(param.initialValue, memory),
                from: findItemRow(frame.itemCall, position, param.initialValue, memory) ?? findComparedRow(frame.compare, position, param.initialValue, memory)
                    ?? { layerId: caller.id, place: 'summary', range: from },
                to: { layerId: frame.id, place: 'memory', name: param.variableName, scope: memory.scopes[param.scopeIndex]?.id },
            })
        })
    } else if (names.length) {
        note.sentence = describeRoom(declarations, block)
    } else {
        note.sentence = say('Nothing new to remember here.', 'There is nothing to declare here.')
    }
}

// The built-ins that take the function they call as their second value: text.replace(/a/, fn).
const FUNCTION_SECOND = ['Array.from', 'Object.groupBy', 'replace', 'replaceAll', 'JSON.stringify', 'JSON.parse']

// The caller of a method no code calls and no built-in asks for: JavaScript itself needs an
// object as a plain value, for + or a template text.
const ASKS_ITSELF = 'JavaScript'

// The method the right side of instanceof answers with, as its card is named.
const HAS_INSTANCE = '[Symbol.hasInstance]'

// What the asker needs when it calls a method no code calls: the one an object turns itself
// into a plain value with, or the one that says what JSON writes for it.
// The words by level: beginner, then advanced.
const CONVERSION_ASKS = new Map<string, [string, string]>([
    ['toString', ['needs this object as text', 'coerces this object to a string']],
    ['valueOf', ['needs this object as a plain value', 'coerces this object to a primitive']],
    ['[Symbol.toPrimitive]', ['needs this object as a plain value', 'coerces this object to a primitive']],
    ['toJSON', ['asks this object what to write for it', 'asks this object for its JSON value']],
    [HAS_INSTANCE, ['asks the right side of instanceof whether the left side counts as one of its own', 'asks the right-hand operand of instanceof whether the left one is an instance']],
])

// The longest code of an object that a sentence about `this` names it by.
const MAX_HOLDER = 24
// The longest code of an object that the title of a call starts with: `rex.play()`.
const MAX_TITLE_HOLDER = 16
// The "Done!" sentence lists what the variables hold, up to this many letters.
const MAX_DONE_LIST = 110

// A function is called: who is called, and with what, is kept until its scope opens.
export const readCall: Reader = (tools, moment) => {
    const { code, members, src } = tools
    const { reading, step, frame, node, heap, note } = moment
    const memval = step.memorySnapshot.memval
    const fnRef = memval[memval.length - 1]
    const countValue = memval[memval.length - 2]
    const count = countValue?.type === 'primitive' && typeof countValue.value === 'number' ? countValue.value : 0
    const fnObject = fnRef?.type === 'reference' ? heap[fnRef.ref] : undefined
    const fnNode = fnObject?.type === 'function' ? fnObject.node as ESTree.Function & RangedNode : undefined
    const ownName = fnNode && 'id' in fnNode && fnNode.id ? fnNode.id.name : undefined
    const calledBy = step.calledBy
    // The head of a method starts at its name, before the `(` where its function starts.
    const headerStart = fnNode ? members.get(fnNode)?.start ?? fnNode.range[0] : 0
    if (step.accessor) {
        // A getter or a setter: reading or writing a property runs a function.
        const { kind, name: property } = step.accessor
        const site = node as unknown as ESTree.Node
        const written = kind === 'set' ? formatShort(memval[memval.length - 3], heap) : ''
        const title = kind === 'get' ? `get ${property}()` : `set ${property}(${written})`
        const assigned = site.type === 'AssignmentExpression' && site.operator === '=' ? [(site.right as RangedNode).range] : []
        reading.pendingCall = {
            title,
            fn: fnRef?.type === 'reference' ? fnRef.ref : undefined,
            params: fnNode ? fnNode.params.map(param => param.type === 'Identifier' ? param.name : src(param)) : [],
            args: kind === 'set' ? [written] : [],
            argRanges: calledBy ? [] : assigned,
            codeRange: fnNode ? [lineStart(code, fnNode.range[0]), fnNode.range[1]] : [0, 0],
            headerRange: fnNode ? [headerStart, (fnNode.body as RangedNode).range[0] - 1] : null,
            callRange: node.range,
            calledBy,
            accessor: kind,
            keepsCode: kind === 'set' || site.type !== 'MemberExpression',
        }
        const waiter = nameOf(frame, true)
        const waits = kind === 'get'
            ? say(`${waiter} waits for the answer.`, `${waiter} waits for its return value.`)
            : say(`${waiter} waits until it is done.`, `${waiter} waits until it returns.`)
        const accessor = kind === 'get' ? 'getter' : 'setter'
        if (calledBy) {
            note.sentence = say(
                `${calledBy} ${kind === 'get' ? 'reads' : 'writes to'} ${property}. That runs the ${accessor} ${title}. ${waiter} waits until ${calledBy} is done.`,
                `${calledBy} ${kind === 'get' ? 'gets' : 'sets'} ${property}, which calls the ${accessor} ${title}. ${waiter} waits until ${calledBy} returns.`,
            )
        } else if (kind === 'get') {
            note.sentence = say(`${property} is a getter: reading it runs a function that works out the value. ${waits}`, `${property} is an accessor property: getting it calls its getter. ${waits}`)
        } else {
            note.sentence = say(`${property} is a setter: writing to it runs a function that gets the new value, ${written}. ${waits}`, `${property} is an accessor property: assigning to it calls its setter with ${written}. ${waits}`)
        }
        return
    }
    const callNode = node as unknown as ESTree.CallExpression | ESTree.NewExpression | ESTree.TaggedTemplateExpression
    // tag`a${x}b` calls tag: the template stands for the pieces of text, then come the values in it.
    const callee = callNode.type === 'TaggedTemplateExpression' ? callNode.tag : callNode.callee
    const { calledAs } = step
    const writtenArgs = callNode.type === 'TaggedTemplateExpression' ? [callNode.quasi, ...callNode.quasi.expressions] : callNode.arguments
    // A call that no code writes, like the next() of a for...of loop, has no arguments in the code.
    const argNodes = (calledAs ? [] : writtenArgs ?? []) as RangedNode[]
    const given = memval.slice(memval.length - 2 - count, memval.length - 2)
    // map, filter and the like: the item of the array this call is for
    const itemCall = calledAs ? null : readItemCall(calledBy, given, heap)
    let args = given.map(item => {
        // A built-in function is shown by its name, like the resolve that new Promise hands over.
        const given = item.type === 'reference' ? heap[item.ref] : undefined
        return given?.type === 'function' && given.native ? given.native : formatShort(item, heap)
    })
    let argRanges = argNodes.map(argument => argument.range)
    let name = ownName ?? 'function'
    let made: PendingCall['made']
    let calledOn: string | undefined
    // The plain inputs past the last value the call gives. Not for a call through call() or
    // apply(), or one that JavaScript makes itself.
    let missing = fnNode && !calledBy && !calledAs ? fnNode.params.slice(count).flatMap(param => param.type === 'Identifier' ? [param.name] : []) : []
    // The values past the last input, for a function that takes a set number of them and never
    // reads `arguments`. Not for a call that JavaScript or a built-in like map makes.
    const takesAll = !fnNode || fnNode.params.some(param => param.type === 'RestElement') || /\barguments\b/.test(code.slice(fnNode.range[0], fnNode.range[1]))
    let extra = !takesAll && fnNode && !calledBy && !calledAs && callNode.type !== 'TaggedTemplateExpression' && count > fnNode.params.length ? args.slice(fnNode.params.length) : []
    // The inputs with a value after an = that take it: the call gives no value, or undefined.
    const defaults = (fnNode && !calledAs ? fnNode.params : []).flatMap((param, position) => {
        if (param.type !== 'AssignmentPattern' || param.left.type !== 'Identifier') return []
        const value = position < count ? given[position] as JSValue | undefined : undefined
        const isGiven = position < count
        return !isGiven || (value?.type === 'primitive' && value.value === undefined) ? [{ name: param.left.name, isGiven }] : []
    })
    if (calledAs) {
        name = calledAs
    } else if (calledBy) {
        // A built-in like map calls the function once per item. Show only the values it takes.
        const fnArgument = argNodes[FUNCTION_SECOND.includes(calledBy) ? 1 : 0] as ESTree.Node | undefined
        if (!ownName && fnArgument?.type === 'Identifier') name = fnArgument.name
        // `setTimeout(user.greet, 100)`: the method keeps its name, and loses its object.
        else if (!ownName && fnArgument?.type === 'MemberExpression' && !fnArgument.computed && fnArgument.property.type === 'Identifier') name = fnArgument.property.name
        if (fnNode && !fnNode.params.some(param => param.type === 'RestElement')) args = args.slice(0, fnNode.params.length)
        argRanges = []
    } else if (callNode.type === 'NewExpression') {
        name = `new ${callee.type === 'Identifier' ? callee.name : src(callee)}`
        made = 'new'
    } else if (callee.type === 'Super') {
        name = 'super'
        made = 'super'
    } else if (callee.type === 'Identifier') {
        name = callee.name
    } else if (callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier') {
        const method = callee.property.name
        // greet.call(user, "hi") runs greet: the first value is `this`, not an input.
        if ((method === 'call' || method === 'apply') && fnObject?.type === 'function' && !fnObject.native) {
            name = src(callee.object)
            argRanges = method === 'call' ? argRanges.slice(1) : []
            missing = []
            extra = []
        } else {
            name = method
            const isOwn = fnObject?.type === 'function' && !fnObject.native
            const holder = src(callee.object)
            if (callee.object.type === 'Super') calledOn = isOwn ? 'super' : undefined
            else if (holder.length <= MAX_HOLDER && isOwn) calledOn = holder
            // The card is named as the code calls it, so two methods with one name stay apart.
            if (calledOn && holder.length <= MAX_TITLE_HOLDER && !/[\s(]/.test(holder)) name = `${holder}.${method}`
        }
    } else if (callee.type === 'MemberExpression' && (callee.property.type as string) === 'PrivateIdentifier') {
        const holder = src(callee.object)
        name = holder.length <= MAX_TITLE_HOLDER && !/[\s(]/.test(holder) ? `${holder}.${src(callee.property)}` : src(callee.property)
    }
    const title = `${name}(${args.join(', ')})`
    const params = fnNode ? fnNode.params.map(param => param.type === 'Identifier' ? param.name : src(param)) : []
    // the array a sort works on: the object before the dot
    const sorted = !calledAs && callNode.type === 'CallExpression' && callee.type === 'MemberExpression' ? frame.subs.get(rangeKey((callee.object as RangedNode).range))?.ref : undefined
    const compare = calledAs ? null : readCompareCall(calledBy, given, params, sorted, heap)

    reading.pendingCall = {
        title,
        fn: fnRef?.type === 'reference' ? fnRef.ref : undefined,
        params,
        args,
        argRanges,
        // A callback starts where its function starts, a method (like a toString() JavaScript calls) at its name.
        codeRange: fnNode ? [calledBy ? headerStart : lineStart(code, fnNode.range[0]), fnNode.range[1]] : [0, 0],
        headerRange: fnNode ? [headerStart, (fnNode.body as RangedNode).range[0] - 1] : null,
        callRange: node.range,
        calledBy,
        itemCall: itemCall ?? undefined,
        compare: compare ?? undefined,
        isAsync: Boolean(fnNode?.async && !fnNode.generator),
        isAsyncGenerator: Boolean(fnNode?.async && fnNode.generator),
        made,
        calledOn,
        missing,
        extra,
        defaults,
        // The answer of a call JavaScript makes for `a += b` or `a++` has no code of its own to stand in.
        keepsCode: calledBy === ASKS_ITSELF && (node.type === 'AssignmentExpression' || node.type === 'UpdateExpression'),
    }
    // The new array of a map or a filter is on the stage from the first call on.
    if (itemCall?.index === 0 && BUILDERS.includes(itemCall.method)) {
        // Not for an array with empty places, and not for an async function, which answers with a promise.
        const source = heap[itemCall.ref]
        const isPlain = source?.type === 'array' && !source.elements.some(isHole) && !fnNode?.async && !fnNode?.generator
        frame.building = isPlain ? startBuilding(itemCall.method, step.index) : undefined
    }
    const waiter = nameOf(frame, true)
    if (isQueueCaller(calledBy)) {
        note.sentence = say(`The event loop calls ${title}.`, `The event loop runs the callback ${title}.`)
    } else if (calledBy === 'new Promise') {
        note.sentence = say(`new Promise calls ${title} right away. ${waiter} waits until it is done.`, `The Promise constructor calls the executor ${title} synchronously. ${waiter} waits until it returns.`)
    } else if (calledAs && calledBy) {
        // A built-in like join keeps its name as code writes it.
        const conversion = CONVERSION_ASKS.get(calledAs)
        const asker = conversion ? calledBy : calledBy[0].toUpperCase() + calledBy.slice(1)
        const ask = conversion ? say(...conversion)
            : calledAs === 'next' ? say('asks for the next item', 'requests the next value from the iterator')
                : calledAs === 'return' ? say('needs no more items', 'closes the iterator early')
                    : say('asks for an iterator', 'gets an iterator from the object')
        note.sentence = say(`${asker} ${ask}: it calls ${title}. ${waiter} waits for the answer.`, `${asker} ${ask}: it calls ${title}. ${waiter} waits for its return value.`)
    } else if (made === 'new' && !calledBy && callNode.type === 'NewExpression') {
        note.sentence = describeNew(title, src(callee), fnObject, frame)
    } else if (made === 'super' && !calledBy) {
        note.sentence = describeSuper(title, fnObject, frame)
    } else {
        const waits = say(`${waiter} waits until ${calledBy} is done.`, `${waiter} waits until ${calledBy} returns.`)
        // The first call of a sort comes after the code of the line, a later one after a card that closed.
        const forItem = itemCall ? describeItemCall(itemCall, title, args, writtenArgs.length > 1, waits)
            : compare ? describeCompareCall(compare, title, waits, moment.before?.type !== 'pop_scope') : ''
        note.sentence = forItem || (calledBy
            ? say(`${calledBy} calls ${title}. ${waits}`, `${calledBy} calls the callback ${title}. ${waits}`)
            : say(`Call ${title}. ${waiter} pauses here and waits for the answer.`, `Call ${title}. ${waiter} pauses here until the call returns.`))
    }
}

// A function that map, filter or the like calls for an item of an array gets that item from
// the array: the row it flies from. null for any other value, or when the row holds something
// else by now. With no start value, the first call of reduce takes its first value from the
// array too.
const findItemRow = (call: ItemCall | undefined, position: number, value: JSValue, memory: Moment['memory']): Anchor | null => {
    if (!call) return null
    const index = position === call.at ? call.index : call.method === 'reduce' && position === 0 && call.index === 1 ? 0 : -1
    const array = memory.heap[call.ref]
    if (index < 0 || array?.type !== 'array' || !isSameValue(array.elements[index] as JSValue | undefined, value)) return null
    return findRow(memory, call.ref, index)
}

// A function that a sort calls gets two items of the array: the rows they fly from. null when
// their places are not certain.
const findComparedRow = (call: CompareCall | undefined, position: number, value: JSValue, memory: Moment['memory']): Anchor | null => {
    const spot = call?.spots?.[position]
    const array = spot ? memory.heap[spot.ref] : undefined
    if (!spot || array?.type !== 'array' || !isSameValue(array.elements[spot.index] as JSValue | undefined, value)) return null
    return findRow(memory, spot.ref, spot.index)
}

// The call of a map or a filter for one item is over: the new array gets its answer, or the
// item it keeps. The value flies to its row. An answer that does not go into the array as it
// is (an error, a promise of an async function, an array with empty places) ends the showing.
const addToBuilt = ({ built, show }: Tools, { step, value, memory, heap, note }: Moment, finished: FrameState, caller: FrameState) => {
    const building = caller.building
    const call = finished.itemCall
    if (!building || !call) return
    const source = heap[call.ref]
    const item = source?.type === 'array' ? source.elements[call.index] as JSValue | undefined : undefined
    if (step.bubbleUp === 'throw' || finished.isAsync || !value || !item || (building.method === 'map' && call.index !== building.length)) {
        caller.building = undefined
        return
    }
    if (building.method === 'filter' && !isTaken(value)) return
    const added = addBuilt(building, building.method === 'map' ? value : item)
    caller.building = added
    note.added = added
    const to: Anchor = { layerId: -1, place: 'object', ref: refOfBuilt(built, added), key: String(added.length - 1) }
    // map: the answer flies from the card. filter: the item flies from its row in the old array.
    const from: Anchor | null = building.method === 'filter' ? findRow(memory, call.ref, call.index)
        : finished.resultRange ? { layerId: finished.id, place: 'code', range: finished.resultRange } : { layerId: finished.id, place: 'result' }
    if (from && !isFunctionValue(added.values[added.length - 1], heap)) note.flights.push({ kind: 'write', ...show(added.values[added.length - 1], memory), from, to })
}

// The built-ins that work with the answer of the function they call for each item.
const USES_ANSWER = ['map', 'filter', 'find', 'findIndex', 'findLast', 'findLastIndex', 'some', 'every', 'reduce', 'reduceRight', 'flatMap', 'sort', 'toSorted', 'Array.from']

// A scope closes: the card of a call that is over, or a block.
export const readScopeClosing: Reader = (tools, moment) => {
    const { numbers, show, setSub, findKept, toLayer } = tools
    const { reading, frames, step, frame, before, node, memory, heap, value, wantsLeaving, note } = moment
    const change = step.memoryChange
    if (change.type !== 'pop_scope') return
    const closed = frame.title
    if (change.kind === 'function') {
        const finished = frames[frames.length - 1]
        const caller = frames[frames.length - 2]
        // An arrow function without { } has no return: the value of its one expression is its
        // answer (readShortAnswer). It goes back like the answer of a return.
        const isShort = (node as ESTree.Node).type !== 'BlockStatement' && !step.bubbleUp && !(value?.type === 'primitive' && value.value === undefined)
        const gaveBack = step.bubbleUp === 'return' || isShort
        // The code between { } ran to its end and met no return: the answer is undefined.
        const isBare = !gaveBack && step.bubbleUp !== 'throw' && (node as ESTree.Node).type === 'BlockStatement'
        // The card that closes, as the step before left it.
        if (wantsLeaving && before) {
            const leaving: Layer = { ...toLayer(finished, frames.length - 1, true, before, groupScopesByLayer(before.memorySnapshot.scopes), getReadScope(before), null), status: 'returning', focus: null }
            // What a function can still use stays alive when the card closes.
            const kept = findKept(memory)
            if (kept && leaving.memory.some(cell => kept.alive.has(cell.scope))) {
                leaving.memory = leaving.memory.map(cell => kept.alive.has(cell.scope) ? { ...cell, kept: numbers.get(cell.scope) } : cell)
                leaving.keptFor = kept.users.get(finished.id) ?? []
            }
            note.leaving = leaving
        }
        frames.pop()
        note.itemSpot = finished.itemCall
        note.compared = finished.compare?.spots
        if (finished.itemCall && caller.building?.method === finished.itemCall.method) addToBuilt(tools, moment, finished, caller)
        note.focusOverride = caller.waitingAt
        // A generator's last answer goes back inside { value, done }, in the next step.
        // An async function's answer goes into its promise.
        const isPausable = finished.pauseId !== undefined
        const asksItself = finished.calledBy === ASKS_ITSELF
        if (gaveBack && caller.waitingAt && (!finished.calledBy || asksItself) && !finished.keepsCode && !isPausable && !finished.isAsync) {
            // The answer takes the place of the call right away.
            setSub(caller, caller.waitingAt, show(value, memory))
            if (finished.resultRange) {
                note.flights.push({
                    kind: 'answer',
                    ...show(value, memory),
                    from: { layerId: finished.id, place: 'code', range: finished.resultRange },
                    to: { layerId: caller.id, place: 'code', range: caller.waitingAt },
                })
            }
        }
        release(caller)
        // A `return` with no value ends the call like the end of its code does: with no answer.
        const isEmpty = !!finished.returnedNothing && step.bubbleUp === 'return'
        caller.endedBare = (isBare || isEmpty) && !finished.calledBy && !finished.made && !finished.accessor && !isPausable && !finished.isAsync
            ? { name: functionOf(finished.title), missedNew: finished.missedNew, returns: isEmpty ? 'empty' : tools.deciders.returns.get(finished.codeRange[1]) }
            : undefined
        const isLost = isBare && tools.deciders.chained.has(finished.codeRange[1]) && !tools.deciders.returns.has(finished.codeRange[1])
        const answer = finished.result ?? moment.valueText
        const callbackEnd = describeCallbackEnd(finished, step, answer, isLost)
        const { title } = finished
        const popped = say(`The ${title} card is finished.`, `${title} is popped off the call stack.`)
        if (finished.accessor === 'set') {
            note.sentence = say(`${popped} A setter gives no answer back.`, `${popped} The return value of a setter is ignored.`)
        } else if (finished.isAsync) {
            reading.closedAsync = title
            note.sentence = step.bubbleUp === 'throw'
                ? say(`An error ends ${title}. It goes into the promise of ${title}, not to the code that called it.`, `An exception ends ${title}. It rejects the promise of ${title} instead of reaching the caller.`)
                : say(`${popped} Its answer, ${answer}, goes into the promise of ${title}.`, `${popped} Its return value, ${answer}, resolves the promise of ${title}.`)
        } else if (callbackEnd) {
            note.sentence = callbackEnd
        } else if (isPausable) {
            const last = answer === 'undefined' ? '' : say(` Its last answer is ${answer}.`, ` Its return value is ${answer}, with done: true.`)
            note.sentence = step.bubbleUp === 'throw'
                ? say(`${popped.slice(0, -1)}: the error ends this generator.`, `${popped.slice(0, -1)}: the exception closes this generator.`)
                : say(`${popped.slice(0, -1)}: this generator has nothing more to hand over.${last}`, `${popped.slice(0, -1)}: this generator is done.${last}`)
        } else if (asksItself) {
            const isInstance = title.startsWith(HAS_INSTANCE)
            note.sentence = step.bubbleUp === 'return'
                ? say(
                    `${popped} JavaScript uses its answer, ${answer}, ${isInstance ? 'to answer instanceof' : 'in place of the object'}.`,
                    `${popped} Its return value, ${answer}, is used ${isInstance ? 'as the result of instanceof' : 'as the primitive value of the object'}.`,
                )
                : popped
        } else if (finished.calledBy) {
            // map, filter and the like work with the answer: without a return they get undefined.
            note.sentence = isBare && USES_ANSWER.includes(finished.calledBy)
                ? say(`${popped} It has no return, so ${finished.calledBy} gets undefined.`, `${popped} It has no return statement, so ${finished.calledBy} gets undefined.`)
                : finished.itemCall && step.bubbleUp !== 'throw'
                    ? describeItemEnd(finished.itemCall, title, value, answer, step.bubbleUp === 'return' && !isShort)
                    : (finished.compare && step.bubbleUp !== 'throw' ? describeCompareEnd(finished.compare, title, value, answer) : null)
                        ?? say(`${popped} Its answer, ${answer}, goes back to ${finished.calledBy}.`, `${popped} Its return value, ${answer}, goes back to ${finished.calledBy}.`)
        } else {
            note.sentence = gaveBack && !isEmpty
                ? say(`${popped} Its answer, ${answer}, goes back to ${nameOf(caller)}.`, `${popped} Its return value, ${answer}, goes back to ${nameOf(caller)}.`)
                : step.bubbleUp === 'throw'
                    ? say(`The error ends ${title} and goes back to ${nameOf(caller)}.`, `The exception unwinds ${title} off the call stack and propagates to ${nameOf(caller)}.`)
                    : finished.made ? describeNewEnd(finished, caller) : popped
        }
    } else if (change.kind === 'loop') {
        // What the loop made for itself goes with it, unless a function still uses it (said below).
        const loopScope = before?.memorySnapshot.scopes[change.scopeIndex]
        // A loop with let has a copy of its memory for each round, and a function made in a
        // round keeps that round's copy. Then the names are still to be seen: not gone.
        const names = loopScope ? Object.keys(loopScope.variables) : []
        const isKept = Object.values(memory.ended).some(scope => scope.parentId === loopScope?.parentId && scope.type === 'block' && names.every(name => name in scope.variables))
        const own = isKept ? [] : names
        // A loop over items ends when none is left, unless a break ended it: the step before.
        const out = step.bubbleUp || !before || before.bubbleUp === 'break' ? null : describeLoopOut(node, before.memorySnapshot, tools.src)
        const named = nameLoop(tools, node)
        // A return or an error inside the loop: the loop did not run to its end.
        const finished = step.bubbleUp === 'return' ? say(`The return ends ${named} too.`, `The return statement exits ${named} too.`)
            : step.bubbleUp === 'throw' ? say(`The error ends ${named} too.`, `The exception exits ${named} too.`)
                : out ? say(`${out}, so ${named} is finished.`, `${out}, so ${named} ends.`) : say(`${named.replace('t', 'T')} is finished.`, `${named.replace('t', 'T')} ends.`)
        note.sentence = own.length > 0
            ? say(
                `${finished} ${listNames(own)} ${isAre(own)} gone from memory: ${own.length > 1 ? 'they' : 'it'} lived only inside the loop.`,
                `${finished} Its block scope is discarded, and ${listNames(own)} ${own.length > 1 ? 'go' : 'goes'} out of scope.`,
            )
            : finished
    } else if (node.type === 'ClassBody') {
        const closedScope = before?.memorySnapshot.scopes[change.scopeIndex]
        note.sentence = isFunctionValue(closedScope?.thisValue, heap)
            ? say('The static parts of the class are set.', 'The static members of the class are initialized.')
            : say('The fields are set.', 'The fields of the instance are initialized.')
    } else if (node.type === 'StaticBlock') {
        note.sentence = say('Leave the static { } block.', 'Leave the static initialization block.')
    } else {
        const block = node.type === 'SwitchStatement' ? 'switch' : say('{ } block', 'block')
        note.sentence = step.bubbleUp === 'return'
            ? say(`Leave the ${block}, carrying the answer.`, `Leave the ${block}, carrying the return value.`)
            : `Leave the ${block}.${describeGone(tools, moment)}`
    }
    // The scope that ends here stays alive when a function made in it can still be reached.
    const ended = before?.memorySnapshot.scopes[change.scopeIndex]
    const stays = ended ? memory.ended[ended.id] : undefined
    if (stays && !isEmptyScope(stays)) {
        const names = Object.entries(stays.variables).filter(([, variable]) => !isFunctionValue(variable.value, heap)).map(([name]) => name)
        const what = names.length > 0 ? listNames(names) : say('what is in it', 'its variables')
        // Said in place of where the answer goes: the next step says that again.
        note.sentence = change.kind === 'function'
            ? say(
                `The ${closed} card is finished, but its memory stays alive: a function made here can still use ${what}.`,
                `${closed} is popped off the call stack. Its scope stays alive in a closure: a function made here still references ${what}.`,
            )
            : say(
                `${note.sentence} The memory of this part stays alive: a function made here can still use ${what}.`,
                `${note.sentence} This scope stays alive in a closure: a function made here still references ${what}.`,
            )
    }
}

// The tests that ask a question, like `i < 3` or `!done`: their answer is true or false.
const ASKS = ['BinaryExpression', 'UnaryExpression', 'LogicalExpression']

// An array or a number of objects from this size on is what fills the steps.
const BIG = 500
// A text from this length on does.
const LONG = 5000

// Why the steps keep more than the simulator has room for: calls that wait inside each other,
// one big array that is copied at each change, or a great many objects.
const explainFull = (memory: Memory, calls: number | undefined): string => {
    const count = (n: number) => n.toLocaleString('en-US')
    if (calls) return say(`${count(calls)} calls wait inside each other, and every step keeps them all. Does a function call itself without end?`, `${count(calls)} frames are on the call stack, and every step keeps them all. Does a recursion lack a base case?`)
    let biggest: { ref: number, size: number } | null = null
    let objects = 0
    for (const key of Object.keys(memory.heap)) {
        const object = memory.heap[Number(key)]
        if (object.type === 'function') continue
        objects++
        if (object.type === 'array' && object.elements.length > (biggest?.size ?? 0)) biggest = { ref: Number(key), size: object.elements.length }
    }
    if (biggest && biggest.size >= BIG) {
        const { ref, size } = biggest
        const holders = memory.scopes.flatMap(scope => Object.keys(scope.variables).filter(name => {
            const held = scope.variables[name].value
            return held.type === 'reference' && held.ref === ref
        }))
        return say(`${holders[0] ?? 'an array'} has ${count(size)} items, and every change keeps a copy of it. Try it with fewer items.`, `${holders[0] ?? 'an array'} has ${count(size)} elements, and every change stores a copy of it. Try it with fewer elements.`)
    }
    let longest: { name: string, size: number } | null = null
    for (const scope of memory.scopes) {
        for (const name of Object.keys(scope.variables)) {
            const held = scope.variables[name].value
            if (held.type === 'primitive' && typeof held.value === 'string' && held.value.length > (longest?.size ?? 0)) longest = { name, size: held.value.length }
        }
    }
    if (longest && longest.size >= LONG) return say(`${longest.name} has ${count(longest.size)} letters, and every change keeps a copy of it. Try it with fewer rounds.`, `${longest.name} is a string of ${count(longest.size)} characters, and every change stores a copy of it. Try it with fewer iterations.`)
    if (objects >= BIG) return say(`the program has ${count(objects)} objects, and every step keeps track of them all. Try it with fewer.`, `the heap holds ${count(objects)} objects, and every step tracks them all. Try it with fewer.`)
    return say('this code changes more data, step by step, than the simulator can keep. Try it with fewer items or fewer rounds.', 'this code writes more state, step by step, than the simulator can record. Try it with fewer elements or fewer iterations.')
}

// The simulator stopped the program in the middle. The cards stay as they are: nothing has
// finished. A phone shows two lines of a sentence, so the reason comes first, and the round
// is left to the card.
// Why a loop never ends, when its code shows it: the reason comes first.
// The test is marked on the stage: the words say what it does, not its code.
const sayStays = (test: ESTree.Node | null) => !test || ASKS.includes(test.type)
    ? say("the loop's test stays true forever", 'the loop condition never becomes false')
    : say("the loop's test keeps the loop going", 'the loop condition stays truthy forever')

const explainStuck = (stuck: Stuck, test: ESTree.Node): string => {
    const stays = sayStays(test)
    if (stuck.why === 'unchanged') {
        const names = listAll(stuck.names).replace(/ and (?!.* and )/, ' or ')
        return say(`Nothing inside the loop changes ${names}, so ${stays}.`, `The loop body never changes ${names}, so ${stays}.`)
    }
    if (stuck.why === 'way') return say(`${stuck.name} gets ${stuck.way} in every round, so ${stays}.`, `${stuck.name} gets ${stuck.way} in every iteration, so ${stays}.`)
    if (stuck.why === 'grows') return say(`The loop adds items to ${stuck.list}, so ${stuck.name} never reaches ${stuck.list}.length.`, `The loop body pushes to ${stuck.list}, so ${stuck.name} never reaches ${stuck.list}.length.`)
    const names = listAll(stuck.names)
    return say(
        `The line that changes ${names} is not inside the loop: without { }, a loop repeats only the line right after it.`,
        `The statement that updates ${names} is outside the loop body: without { }, the body is only the next statement.`,
    )
}

// more functions than this that nothing calls are a library, not a slip
const MAX_UNCALLED = 2

const readStop = ({ deciders }: Tools, { reading, frame, step, memory, note }: Moment, { reason, loop, calls }: RunStop) => {
    const test = loop && 'test' in loop.node ? loop.node.test : null
    const stuck = loop && test ? findStuck(loop.node, deciders.unbraced.get(loop.node)) : null
    if (reason === 'memory') {
        note.sentence = `Stopped: ${explainFull(memory, calls)}`
    } else if (stuck && test) {
        note.sentence = `${explainStuck(stuck, test)} The simulator stops here.`
    } else if (reason === 'same') {
        // `while (true)` and `for (;;)` have no test that could turn false.
        const why = !test || test.type === 'Literal' ? say('Nothing changes and no break ends the loop', 'Nothing changes and no break exits the loop')
            : `Nothing changes, so ${sayStays(test)}`
        note.sentence = `${why}. The simulator stops here.`
    } else {
        const steps = `Stopped after ${step.index.toLocaleString('en-US')} steps.`
        note.sentence = loop
            ? say(`${steps} Does the loop on line ${loop.node.loc?.start.line} ever end?`, `${steps} Does the loop on line ${loop.node.loc?.start.line} ever terminate?`)
            : say(`${steps} Try it with a smaller number.`, `${steps} Try it with a smaller input.`)
    }
    // The test of the loop shows as the place to look, when the loop runs on the top card.
    if (test && frame.loops?.some(item => item.node === loop?.node)) note.focusOverride = (test as RangedNode).range
    // Nothing ran in this step, so the place the step before marked stays marked.
    else note.focusOverride = reading.markedAt
}

// What a { } block made for itself is gone when the code leaves it: which names, and where
// they lived. '' when it made nothing, or when a function still uses its memory.
const describeGone = (tools: Tools, moment: Moment): string => {
    const { step, before, memory } = moment
    const change = step.memoryChange
    if (change.type !== 'pop_scope') return ''
    const scope = before?.memorySnapshot.scopes[change.scopeIndex]
    const names = scope ? Object.keys(scope.variables) : []
    if (!scope || names.length === 0 || memory.ended[scope.id]) return ''
    const word = tools.blockOf(scope.id)
    const [are, they] = names.length > 1 ? ['are', 'they'] : ['is', 'it']
    const isLoop = word?.endsWith('loop')
    if (isAdvanced()) return isLoop
        ? ` ${listNames(names)} ${names.length > 1 ? 'go' : 'goes'} out of scope: each iteration gets a fresh binding.`
        : ` Its block scope is discarded, and ${listNames(names)} ${names.length > 1 ? 'go' : 'goes'} out of scope.`
    // each round of a loop goes into the block anew
    const why = isLoop ? 'each round makes its own' : `${they} lived only inside ${word && word !== 'block' ? `the ${word}` : 'this { } block'}`
    return ` ${listNames(names)} ${are} gone from memory: ${why}.`
}

// The run is over.
export const readScriptEnd: Reader = (tools, moment) => {
    const { frames, step, heap, note } = moment
    if (step.stopped) {
        readStop(tools, moment, step.stopped)
        return
    }
    if (step.bubbleUp === 'throw') {
        const entry = step.consoleAdded?.[step.consoleAdded.length - 1]
        const printed = entry?.values[0]?.type === 'primitive' ? String(entry.values[0].value) : 'Uncaught an error'
        const text = printed.replace(/^Uncaught (\(in promise\) )?/, '')
        note.sentence = printed.startsWith('Uncaught (in promise)')
            ? say(`The program stopped: a promise was rejected with ${text}, and nothing caught it.`, `The script stopped: a promise was rejected with ${text}, and no handler caught it.`)
            : say(`The program stopped: nothing caught the error ${text.replace(/\.$/, '')}.`, `The script stopped with an uncaught exception: ${text.replace(/\.$/, '')}.`)
        frames.forEach(item => { item.status = 'done' })
        return
    }
    if (frames[0]?.awaitsAt) {
        // The main program waits at an await of its own, and nothing is left that could wake it.
        const wait = frames[0].awaitsLoop ? 'for await' : 'await'
        note.sentence = say(
            `The program ends here: the main program still waits at its ${wait}, but nothing is left that could give the promise a value.`,
            `The script ends here: the global code is still suspended at its ${wait}, and nothing is left that could settle the promise.`,
        )
        frames.forEach(item => { item.status = 'done' })
        return
    }
    if (step.timersStopped !== undefined) {
        // A setInterval that nothing clears, or a function that sets a timer for itself each time.
        const rounds = step.timersStopped
        note.sentence = step.memorySnapshot.queues.timers[0]?.kind === 'interval'
            ? say(`The simulator stops here: setInterval ran its function ${rounds} times, and it never stops on its own.`, `The simulator stops here: setInterval ran its callback ${rounds} times, and nothing clears it.`)
            : say(`The simulator stops here: ${rounds} timers in a row each set the next one. That is its limit.`, `The simulator stops here: ${rounds} timers in a row each scheduled the next one. That is its limit.`)
        frames.forEach(item => { item.status = 'done' })
        return
    }
    const globals = groupScopesByLayer(step.memorySnapshot.scopes)[0] || []
    const results = globals
        .flatMap(({ scope }) => Object.entries(scope.variables))
        .filter(([, variable]) => !isFunctionValue(variable.value, heap))
        .map(([name, variable]) => `${name} is ${formatSaid(variable.value, heap)}`)
    // A long list is not read out: the memory of the main program shows every value.
    const list = results.join(', ')
    note.sentence = isAdvanced()
        ? list === '' ? 'The script has finished. The call stack is empty.'
            : list.length > MAX_DONE_LIST ? 'The script has finished. The global scope shows the final value of each variable.' : `The script has finished: ${list}.`
        : `Done! ${list === '' ? 'The program has finished.' : list.length > MAX_DONE_LIST ? 'The program has finished. Its memory shows what each variable holds now.' : `${list}.`}`
    // A function that no line calls: its code never ran, and nothing said so.
    const { names, isAll } = tools.deciders.uncalled
    const said = listAll(names.map(item => item.name))
    const its = names.length > 1 ? 'their' : 'its'
    const call = names.length > 0 ? `${names[0].name}(${names[0].takes ? '...' : ''})` : ''
    const either = said.replace(/ and (?!.* and )/, ' or ')
    if (isAll) {
        note.sentence = say(
            `Done! But nothing ran: no line calls ${either}. To run ${names.length > 1 ? 'one' : 'it'}, add a line like ${call}.`,
            `The script has finished, but no function body ran: nothing calls ${either}. To run ${names.length > 1 ? 'one' : 'it'}, add a call like ${call}.`,
        )
    } else if (names.length > 0 && names.length <= MAX_UNCALLED) {
        note.sentence += say(` Careful: no line calls ${said}, so ${its} code did not run.`, ` Careful: nothing calls ${said}, so ${its} body never ran.`)
    }
    frames.forEach(item => { item.status = 'done' })
}
