import * as ESTree from 'estree'
import type { Sub } from '@/core/stepViews/types'
import { say } from '@/core/stepViews/level'

// The code of a run: its lines, its parts and where a part is rewritten with a value.

export type RangedNode = ESTree.Node & { range: [number, number] }

export const LINE_ROOTS = ['VariableDeclaration', 'ReturnStatement', 'ExpressionStatement', 'IfStatement', 'ThrowStatement', 'BreakStatement', 'ContinueStatement', 'ClassDeclaration', 'ExportDefaultDeclaration']

// The names of the variables a pattern gives a value: `name` and `age` for `{ name, age }`,
// the name itself for a plain name.
export const listPatternNames = (pattern: ESTree.Node | null): string[] => {
    if (!pattern) return []
    if (pattern.type === 'Identifier') return [pattern.name]
    if (pattern.type === 'ArrayPattern') return pattern.elements.flatMap(listPatternNames)
    if (pattern.type === 'ObjectPattern') return pattern.properties.flatMap(property => listPatternNames(property.type === 'Property' ? property.value : property.argument))
    if (pattern.type === 'AssignmentPattern') return listPatternNames(pattern.left)
    if (pattern.type === 'RestElement') return listPatternNames(pattern.argument)
    return []
}

// The names of the variables a line puts a value in: the ones a declaration makes, or the one
// an assignment or a `count++` on a line of its own changes.
export const findTargets = (line: ESTree.Node): string[] => {
    if (line.type === 'VariableDeclaration') return line.declarations.flatMap(declaration => listPatternNames(declaration.id))
    if (line.type !== 'ExpressionStatement') return []
    const { expression } = line
    if (expression.type === 'AssignmentExpression') return listPatternNames(expression.left)
    if (expression.type === 'UpdateExpression') return listPatternNames(expression.argument)
    return []
}

// Statements whose line is only their head, like `while (n > 0)`: the code inside runs as lines of its own.
export const HEADED = ['IfStatement', 'WhileStatement', 'DoWhileStatement', 'ForStatement', 'ForOfStatement', 'ForInStatement', 'SwitchStatement']

export const LOOPS = ['WhileStatement', 'DoWhileStatement', 'ForStatement', 'ForOfStatement', 'ForInStatement']

export type LoopNode = ESTree.WhileStatement | ESTree.DoWhileStatement | ESTree.ForStatement | ESTree.ForOfStatement | ESTree.ForInStatement

const FUNCTIONS = ['FunctionExpression', 'ArrowFunctionExpression', 'FunctionDeclaration', 'ClassExpression', 'ClassDeclaration']

// Whether the code of a function works with `this`: an arrow function inside counts, since it
// uses the `this` of the code around it. Never for an arrow function itself.
export const usesThis = (fn: ESTree.Node): boolean => {
    if (fn.type === 'ArrowFunctionExpression') return false
    const visit = (node: unknown, isTop = false): boolean => {
        if (!node || typeof node !== 'object') return false
        if (Array.isArray(node)) return node.some(item => visit(item))
        const item = node as ESTree.Node
        if (typeof item.type !== 'string') return false
        if (item.type === 'ThisExpression' || item.type === 'Super') return true
        if (!isTop && FUNCTIONS.includes(item.type) && item.type !== 'ArrowFunctionExpression') return false
        return Object.entries(item).some(([key, value]) => key !== 'parent' && key !== 'loc' && key !== 'range' && visit(value))
    }
    return visit(fn, true)
}

// The call inside `root` that gets `part` as one of its inputs, like the setTimeout of
// `setTimeout(user.greet, 100)` for `user.greet`.
export const findCallGiven = (root: ESTree.Node, part: ESTree.Node): ESTree.CallExpression | ESTree.NewExpression | undefined => {
    let found: ESTree.CallExpression | ESTree.NewExpression | undefined
    const visit = (node: unknown) => {
        if (found || !node || typeof node !== 'object') return
        if (Array.isArray(node)) {
            node.forEach(visit)
            return
        }
        const item = node as ESTree.Node
        if (typeof item.type !== 'string') return
        if ((item.type === 'CallExpression' || item.type === 'NewExpression') && item.arguments.includes(part as ESTree.Expression)) {
            found = item
            return
        }
        for (const [key, value] of Object.entries(item)) {
            if (key !== 'parent' && key !== 'loc' && key !== 'range') visit(value)
        }
    }
    visit(root)
    return found
}

// The parts of a statement's head, like the test of a while loop, each with the statement it belongs to.
// When the computer works on one of them again, that statement is the line it is on.
export const findHeads = (program: ESTree.Node) => {
    const heads = new Map<ESTree.Node, ESTree.Node>()
    // Every piece of a part counts, since the first step of a part can be of a piece of it:
    // `while (user.tags.length)` starts by reading user. The code of a function inside is not
    // a piece: it runs on a card of its own.
    const markHead = (node: unknown, statement: ESTree.Node) => {
        if (!node || typeof node !== 'object') return
        if (Array.isArray(node)) {
            node.forEach(item => { markHead(item, statement) })
            return
        }
        const item = node as ESTree.Node
        if (typeof item.type !== 'string') return
        heads.set(item, statement)
        if (FUNCTIONS.includes(item.type)) return
        for (const [key, value] of Object.entries(item)) {
            if (key !== 'parent' && key !== 'loc' && key !== 'range') markHead(value, statement)
        }
    }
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
        parts.forEach(part => { if (part) markHead(part, item) })
        for (const [key, value] of Object.entries(item)) {
            if (key !== 'parent' && key !== 'loc' && key !== 'range') visit(value)
        }
    }
    visit(program)
    return heads
}

// A part of the code that picks one of two ways to go on: an if, or a `test ? a : b`.
export type ChoiceNode = ESTree.IfStatement | ESTree.ConditionalExpression

// The other places where a value decides which code runs: the left side of `&&`, `||` and
// `??`, which can make the right side needless, and the value after each `case` of a switch.
// Each with the code it decides. And the places where an error decides it: the try whose catch
// takes an error of a piece of code, the try of each catch, and the try of each finally (by the
// first statement inside it).
export type Deciders = {
    lefts: Map<ESTree.Node, ESTree.LogicalExpression>
    cases: Map<ESTree.Node, { statement: ESTree.SwitchStatement, case: ESTree.SwitchCase }>
    guards: Map<ESTree.Node, ESTree.TryStatement>
    catches: Map<ESTree.Node, ESTree.TryStatement>
    finals: Map<ESTree.Node, ESTree.TryStatement>
    // the one expression of each arrow function written without { }: its value is the answer
    shorts: Set<ESTree.Node>
    // a `return` with no value that has a line of code right under it: that line, which never runs
    dead: Map<ESTree.Node, ESTree.Node>
    // The first statement of a case that the case above runs on into, since that one does not
    // end with a break: both cases.
    falls: Map<ESTree.Node, { from: ESTree.SwitchCase, to: ESTree.SwitchCase }>
    // every piece of code inside a try, its catch or its finally, in the same function: an
    // error there may not end the function
    tried: Set<ESTree.Node>
    // the value each name is made with (`const found = list.find(...)`): null for a name the
    // code makes twice, gives another value later, or takes as a parameter
    inits: Map<string, ESTree.Expression | null>
    // A `[` or `(` that starts a line and goes on from the line above, since no `;` ends that
    // one: `let b = 2` and under it `[a, b] = [b, a]` are read as `let b = 2[a, b] = [b, a]`.
    // By the code that got joined: the `2[a, b]`.
    joined: Map<ESTree.Node, '[' | '('>
    // an if or a loop that a `;` right after its ) ends, with a { } block under it that was
    // meant as its body: `if (x > 5); { ... }`
    emptied: Set<ESTree.Node>
    // Where the returns of a function with a { } body stand, by the place its code ends:
    // 'own' when a `return` with a value is in its own code, 'inner' when the only ones are in a
    // function written inside it. A function without such a return has no entry.
    returns: Map<number, 'own' | 'inner'>
    // The functions given to a `then` whose answer the next `then` of the chain gets, by the
    // place their code ends.
    chained: Set<number>
    // a loop written without { }, with the statement that stands right after it
    unbraced: Map<ESTree.Node, ESTree.Node>
    // `count = 0` where count is an input of the function and nothing reads it afterwards: the
    // new value goes nowhere. By the assignment: which input it is, counted from 0.
    lost: Map<ESTree.Node, number>
    // The functions that call themselves every time they run, with no way out before the
    // call, by the place their code ends.
    endless: Set<number>
    // The functions the main program makes that no other place in the code names: nothing
    // can call them. `takes`: whether the function has inputs. `isAll`: the program is nothing
    // but such functions, so no line of it runs.
    uncalled: { names: { name: string, takes: boolean }[], isAll: boolean }
}

export const makeDeciders = (): Deciders => ({ lefts: new Map(), cases: new Map(), guards: new Map(), catches: new Map(), finals: new Map(), shorts: new Set(), dead: new Map(), falls: new Map(), tried: new Set(), inits: new Map(), emptied: new Set(), joined: new Map(), returns: new Map(), chained: new Set(), unbraced: new Map(), lost: new Map(), endless: new Set(), uncalled: { names: [], isAll: false } })

// The statements that leave a case: the code does not run on into the next one.
const LEAVES = ['BreakStatement', 'ReturnStatement', 'ThrowStatement', 'ContinueStatement']

// The first statement that runs of some statements: the first one inside, for a { } block.
const firstOf = (statements: ESTree.Statement[]): ESTree.Node | undefined => {
    const [first] = statements
    return first?.type === 'BlockStatement' ? firstOf(first.body) ?? first : first
}

const lastOf = (statements: ESTree.Statement[]): ESTree.Node | undefined => {
    const last = statements[statements.length - 1] as ESTree.Statement | undefined
    return last?.type === 'BlockStatement' ? lastOf(last.body) ?? last : last
}

// Notes the value a name is made with. `changed` takes the names the code gives a value later.
const noteInit = (item: ESTree.Node, inits: Deciders['inits'], changed: Set<string>) => {
    if (item.type === 'VariableDeclarator' && item.id.type === 'Identifier') {
        inits.set(item.id.name, inits.has(item.id.name) ? null : item.init ?? null)
    }
    const target = item.type === 'AssignmentExpression' ? item.left : item.type === 'UpdateExpression' ? item.argument : undefined
    if (target?.type === 'Identifier') changed.add(target.name)
    if (item.type === 'FunctionDeclaration' || item.type === 'FunctionExpression' || item.type === 'ArrowFunctionExpression') {
        for (const param of item.params) if (param.type === 'Identifier') inits.set(param.name, null)
    }
}

// The loops whose body comes after their ( ).
const HEAD_LOOPS = ['ForStatement', 'WhileStatement', 'ForOfStatement', 'ForInStatement']

// Notes the mistakes a list of statements can show: a line under a `return` that stands alone,
// a `;` that cuts an if or a loop off from its { } block, and a case that runs on into the next one.
const findSlips = (item: ESTree.Node, deciders: Deciders, code?: string) => {
    // A line that starts with [ or ( after a line with no ; at its end.
    const head = item.type === 'MemberExpression' && item.computed ? item.object : item.type === 'CallExpression' && !item.optional ? item.callee : undefined
    if (code !== undefined && head) {
        const rest = code.slice((head as RangedNode).range[1], (item as RangedNode).range[1])
        const gap = rest.length - rest.trimStart().length
        const sign = rest[gap]
        if (rest.slice(0, gap).includes('\n') && (sign === '[' || sign === '(')) deciders.joined.set(item, sign)
    }
    const lists = item.type === 'Program' || item.type === 'BlockStatement' ? [item.body] : item.type === 'SwitchStatement' ? item.cases.map(part => part.consequent) : []
    for (const list of lists) {
        list.forEach((statement, index) => {
            const next = list[index + 1] as ESTree.Node | undefined
            if (statement.type === 'ReturnStatement' && !statement.argument && next?.type === 'ExpressionStatement') deciders.dead.set(statement, next)
            const body = statement.type === 'IfStatement' ? !statement.alternate && statement.consequent : HEAD_LOOPS.includes(statement.type) && (statement as ESTree.WhileStatement).body
            if (body && body.type === 'EmptyStatement' && next?.type === 'BlockStatement') deciders.emptied.add(statement)
            if (next && (statement.type === 'WhileStatement' || statement.type === 'ForStatement') && statement.body.type !== 'BlockStatement' && statement.body.type !== 'EmptyStatement') deciders.unbraced.set(statement, next)
        })
    }
    if (item.type !== 'SwitchStatement') return
    let from: ESTree.SwitchCase | undefined
    for (const part of item.cases) {
        const first = firstOf(part.consequent)
        if (!first) continue
        if (from) deciders.falls.set(first, { from, to: part })
        const last = lastOf(part.consequent)
        from = last && LEAVES.includes(last.type) ? undefined : part
    }
}

const BRANCHES = ['ConditionalExpression', 'LogicalExpression', 'IfStatement', 'SwitchStatement', 'TryStatement']

type FunctionNode = ESTree.FunctionDeclaration | ESTree.FunctionExpression | ESTree.ArrowFunctionExpression

// Walks the code of one function: not the code of the functions written inside it.
const walkOwn = (node: unknown, visit: (item: ESTree.Node, inLoop: boolean) => void, inLoop = false) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
        node.forEach(part => { walkOwn(part, visit, inLoop) })
        return
    }
    const item = node as ESTree.Node
    if (typeof item.type !== 'string') return
    visit(item, inLoop)
    if (FUNCTIONS.includes(item.type)) return
    for (const [key, value] of Object.entries(item)) {
        if (key !== 'parent' && key !== 'loc' && key !== 'range') walkOwn(value, visit, inLoop || LOOPS.includes(item.type))
    }
}

// The assignments to an input of a function that nothing reads afterwards.
const findLost = (fn: FunctionNode, code: string, lost: Deciders['lost']) => {
    if (fn.body.type !== 'BlockStatement' || fn.params.length === 0) return
    const [from, to] = (fn.body as RangedNode).range
    const text = code.slice(from, to)
    if (/\barguments\b/.test(text)) return
    const names = fn.params.map(param => param.type === 'Identifier' ? param.name : param.type === 'AssignmentPattern' && param.left.type === 'Identifier' ? param.left.name : null)
    walkOwn(fn.body.body, (item, inLoop) => {
        if (inLoop || item.type !== 'ExpressionStatement' || item.expression.type !== 'AssignmentExpression') return
        const { left, operator } = item.expression
        const position = left.type === 'Identifier' && operator === '=' ? names.indexOf(left.name) : -1
        if (position < 0) return
        // Any later use of the name counts, also inside a function written further down.
        const after = code.slice((item as RangedNode).range[1], to)
        const name = names[position] as string
        if (!new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}(?![\\w$])`).test(after)) lost.set(item.expression, position)
    })
}

const hasOwn = (node: ESTree.Node, test: (item: ESTree.Node) => boolean): boolean => {
    let found = false
    walkOwn(node, item => { if (test(item)) found = true })
    return found
}

// Whether a piece of code calls `name` on every way through it: not inside an if, a `? :` or
// the right side of && and ||.
const callsAlways = (node: ESTree.Node, name: string): boolean => {
    if (BRANCHES.includes(node.type) || LOOPS.includes(node.type) || FUNCTIONS.includes(node.type)) return false
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === name) return true
    let found = false
    for (const [key, value] of Object.entries(node)) {
        if (key === 'parent' || key === 'loc' || key === 'range') continue
        for (const part of Array.isArray(value) ? value : [value]) {
            if (part && typeof part === 'object' && typeof (part as ESTree.Node).type === 'string' && callsAlways(part as ESTree.Node, name)) found = true
        }
    }
    return found
}

// A function that calls itself before any return or throw could end it: the calls never end.
const isEndless = (fn: FunctionNode, name: string): boolean => {
    if (fn.body.type !== 'BlockStatement') return callsAlways(fn.body, name)
    for (const statement of fn.body.body) {
        if (callsAlways(statement, name)) return true
        if (hasOwn(statement, item => item.type === 'ReturnStatement' || item.type === 'ThrowStatement' || item.type === 'YieldExpression' || item.type === 'AwaitExpression')) return false
    }
    return false
}

// A function made at the top of the program whose name stands nowhere else in the code, not
// even in a comment: no line can call it.
const findUncalled = (program: ESTree.Program, code: string): Deciders['uncalled'] => {
    const made: { name: string, takes: boolean }[] = []
    for (const statement of program.body) {
        if (statement.type === 'FunctionDeclaration' && !statement.generator) made.push({ name: statement.id.name, takes: statement.params.length > 0 })
        if (statement.type !== 'VariableDeclaration') continue
        for (const { id, init } of statement.declarations) {
            if (id.type === 'Identifier' && (init?.type === 'ArrowFunctionExpression' || init?.type === 'FunctionExpression')) made.push({ name: id.name, takes: init.params.length > 0 })
        }
    }
    const names = made.filter(({ name }) => code.split(new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`)).length === 2)
    const isAll = names.length > 0 && names.length === made.length && program.body.every(statement => statement.type === 'FunctionDeclaration')
    return { names, isAll }
}

const isThen = (call: ESTree.CallExpression) => call.callee.type === 'MemberExpression' && !call.callee.computed && call.callee.property.type === 'Identifier' && call.callee.property.name === 'then'

// Where the returns with a value stand in the body of a function.
const findReturns = (body: ESTree.Node): 'own' | 'inner' | undefined => {
    let found: 'own' | 'inner' | undefined
    const visit = (node: unknown, isInner: boolean) => {
        if (found === 'own' || !node || typeof node !== 'object') return
        if (Array.isArray(node)) {
            node.forEach(part => { visit(part, isInner) })
            return
        }
        const item = node as ESTree.Node
        if (typeof item.type !== 'string') return
        if (item.type === 'ReturnStatement' && item.argument) found = isInner ? 'inner' : 'own'
        const isFunction = FUNCTIONS.includes(item.type)
        for (const [key, value] of Object.entries(item)) {
            if (key !== 'parent' && key !== 'loc' && key !== 'range') visit(value, isInner || isFunction)
        }
    }
    visit(body, false)
    return found
}

// `code` is the text of the program: with it, the slips that only show in the text are found too.
export const findDeciders = (program: ESTree.Node, code?: string): Deciders => {
    const deciders = makeDeciders()
    const changed = new Set<string>()
    // guard: the nearest try with a catch around the code, inside the same function
    const visit = (node: unknown, guard: ESTree.TryStatement | undefined, isTried: boolean) => {
        if (!node || typeof node !== 'object') return
        if (Array.isArray(node)) {
            node.forEach(part => { visit(part, guard, isTried) })
            return
        }
        const item = node as ESTree.Node
        if (typeof item.type !== 'string') return
        if (item.type === 'LogicalExpression') {
            deciders.lefts.set(item.left, item)
            // `user.tags?.length ?? 0`: a chain that goes through has its last step on the part inside
            if (item.left.type === 'ChainExpression') deciders.lefts.set(item.left.expression, item)
        }
        if (item.type === 'SwitchStatement') item.cases.forEach(part => { if (part.test) deciders.cases.set(part.test, { statement: item, case: part }) })
        if (guard) deciders.guards.set(item, guard)
        if (isTried) deciders.tried.add(item)
        if (item.type === 'ArrowFunctionExpression' && item.body.type !== 'BlockStatement') deciders.shorts.add(item.body)
        findSlips(item, deciders, code)
        noteInit(item, deciders.inits, changed)
        if (item.type === 'TryStatement') {
            if (item.handler) deciders.catches.set(item.handler, item).set(item.handler.body, item)
            if (item.finalizer?.body.length) deciders.finals.set(item.finalizer.body[0], item)
            // an error in a try without catch goes on to the next try around it, after its finally
            visit(item.block, item.handler ? item : guard, true)
            visit(item.handler, guard, true)
            visit(item.finalizer, guard, true)
            return
        }
        const isFunction = FUNCTIONS.includes(item.type)
        const body = item.type === 'FunctionDeclaration' || item.type === 'FunctionExpression' || item.type === 'ArrowFunctionExpression' ? item.body : undefined
        const returns = body?.type === 'BlockStatement' ? findReturns(body) : undefined
        if (returns) deciders.returns.set((item as RangedNode).range[1], returns)
        if (body && code !== undefined) findLost(item as FunctionNode, code, deciders.lost)
        if (item.type === 'FunctionDeclaration' && item.id && isEndless(item, item.id.name)) deciders.endless.add((item as RangedNode).range[1])
        // `const count = n => count(n - 1)`
        const made = item.type === 'VariableDeclarator' && item.id.type === 'Identifier' && item.init && (item.init.type === 'ArrowFunctionExpression' || item.init.type === 'FunctionExpression') ? item.init : undefined
        if (made && isEndless(made, (item as ESTree.VariableDeclarator & { id: ESTree.Identifier }).id.name)) deciders.endless.add((made as RangedNode).range[1])
        // `p.then(a).then(b)`: what a gives back is what b gets
        const next = item.type === 'CallExpression' && isThen(item) ? item.arguments[0] as ESTree.Node | undefined : undefined
        const takesAnswer = (next?.type === 'ArrowFunctionExpression' || next?.type === 'FunctionExpression') && next.params.length > 0
        const first = takesAnswer ? ((item as ESTree.CallExpression).callee as ESTree.MemberExpression).object : undefined
        if (first?.type === 'CallExpression' && isThen(first) && first.arguments.length > 0) deciders.chained.add((first.arguments[0] as RangedNode).range[1])
        for (const [key, value] of Object.entries(item)) {
            if (key !== 'parent' && key !== 'loc' && key !== 'range') visit(value, isFunction ? undefined : guard, !isFunction && isTried)
        }
    }
    visit(program, undefined, false)
    if (code !== undefined && program.type === 'Program') deciders.uncalled = findUncalled(program, code)
    for (const name of changed) if (deciders.inits.has(name)) deciders.inits.set(name, null)
    return deciders
}

// The test of each if and of each `? :`, with the if or the `? :` it decides.
export const findTests = (program: ESTree.Node) => {
    const tests = new Map<ESTree.Node, ChoiceNode>()
    const visit = (node: unknown) => {
        if (!node || typeof node !== 'object') return
        if (Array.isArray(node)) {
            node.forEach(visit)
            return
        }
        const item = node as ESTree.Node
        if (typeof item.type !== 'string') return
        if (item.type === 'IfStatement' || item.type === 'ConditionalExpression') tests.set(item.test, item)
        for (const [key, value] of Object.entries(item)) {
            if (key !== 'parent' && key !== 'loc' && key !== 'range') visit(value)
        }
    }
    visit(program)
    return tests
}

const LOOP_WORDS: Record<string, string> = {
    ForStatement: 'for loop',
    ForOfStatement: 'for loop',
    ForInStatement: 'for loop',
    WhileStatement: 'while loop',
    DoWhileStatement: 'do-while loop',
}

// What a `break` or a `continue` can leave, in a word or two: "for loop", "switch".
export const nameJumpTarget = (node: ESTree.Node): string | undefined => node.type === 'SwitchStatement' ? 'switch' : LOOP_WORDS[node.type]

// What each `break` and each `continue` leaves: the loop or the switch around it, or the
// statement its label names.
export const findJumps = (program: ESTree.Node) => {
    const jumps = new Map<ESTree.Node, ESTree.Node>()
    // how many loops are around each loop, and how many levels of loops are inside it
    const levels = new Map<ESTree.Node, { around: number, inside: number }>()
    // around: the loops and switches around the node in the same function, the nearest last
    const visit = (node: unknown, around: ESTree.Node[], labels: Map<string, ESTree.Node>) => {
        if (!node || typeof node !== 'object') return
        if (Array.isArray(node)) {
            node.forEach(part => { visit(part, around, labels) })
            return
        }
        const item = node as ESTree.Node
        if (typeof item.type !== 'string') return
        if (item.type === 'BreakStatement' || item.type === 'ContinueStatement') {
            const target = item.label ? labels.get(item.label.name)
                : [...around].reverse().find(part => item.type === 'BreakStatement' || part.type !== 'SwitchStatement')
            if (target) jumps.set(item, target)
            return
        }
        const isFunction = FUNCTIONS.includes(item.type)
        const named = item.type === 'LabeledStatement' ? new Map(labels).set(item.label.name, item.body) : labels
        const inside = LOOPS.includes(item.type) || item.type === 'SwitchStatement' ? [...around, item] : around
        if (LOOPS.includes(item.type)) {
            const loops = around.filter(part => LOOPS.includes(part.type))
            levels.set(item, { around: loops.length, inside: 0 })
            loops.forEach((loop, index) => {
                const level = levels.get(loop)
                if (level) level.inside = Math.max(level.inside, loops.length - index)
            })
        }
        for (const [key, value] of Object.entries(item)) {
            if (key !== 'parent' && key !== 'loc' && key !== 'range') visit(value, isFunction ? [] : inside, isFunction ? new Map() : named)
        }
    }
    visit(program, [], new Map())
    // A loop in a loop: each one has a word, so a sentence can say which loop it is about.
    const nests = new Map<ESTree.Node, LoopPlace>()
    for (const [loop, { around, inside }] of levels) {
        if (around + inside > 0) nests.set(loop, around === 0 ? 'outer' : inside === 0 ? 'inner' : 'middle')
    }
    return { jumps, nests }
}

// Where a loop is among the loops written inside each other, in the same function.
export type LoopPlace = 'outer' | 'middle' | 'inner'

// The parts of the code that have variables of their own, each with what it is in a word or
// two: a loop, the { } of an if, a catch. A { } block that stands alone is not listed.
export const findBlockWords = (program: ESTree.Node) => {
    const words = new Map<ESTree.Node, string>()
    const name = (node: ESTree.Node | null | undefined, word: string) => { if (node) words.set(node, word) }
    const visit = (node: unknown) => {
        if (!node || typeof node !== 'object') return
        if (Array.isArray(node)) {
            node.forEach(visit)
            return
        }
        const item = node as ESTree.Node
        if (typeof item.type !== 'string') return
        const loop = LOOP_WORDS[item.type]
        if (loop) {
            name(item, loop)
            name((item as ESTree.ForStatement).body, loop)
        }
        if (item.type === 'IfStatement') {
            name(item.consequent, 'if')
            if (item.alternate?.type === 'BlockStatement') name(item.alternate, 'else')
        }
        if (item.type === 'TryStatement') {
            name(item.block, 'try')
            name(item.handler?.body, 'catch')
            name(item.finalizer, 'finally')
        }
        if (item.type === 'SwitchStatement') name(item, 'switch')
        for (const [key, value] of Object.entries(item)) {
            if (key !== 'parent' && key !== 'loc' && key !== 'range') visit(value)
        }
    }
    visit(program)
    return words
}

// What a function written inside an object or a class is: a method, a getter or a setter, and its name.
// `start` is where it is written: its function starts later, at the `(` after the name.
export type Member = { kind: 'method' | 'get' | 'set', name: string, start: number }

export const findMembers = (program: ESTree.Node, code: string) => {
    const members = new Map<ESTree.Node, Member>()
    const visit = (node: unknown) => {
        if (!node || typeof node !== 'object') return
        if (Array.isArray(node)) {
            node.forEach(visit)
            return
        }
        const item = node as ESTree.Node
        if (typeof item.type !== 'string') return
        const isMember = (item.type === 'Property' && (item.method || item.kind !== 'init')) || (item.type === 'MethodDefinition' && item.kind !== 'constructor')
        if (isMember) {
            const kind = item.kind === 'get' || item.kind === 'set' ? item.kind : 'method'
            members.set(item.value as ESTree.Node, { kind, name: squash(code.slice(...(item.key as RangedNode).range)), start: (item as RangedNode).range[0] })
        }
        for (const [key, value] of Object.entries(item)) {
            if (key !== 'parent' && key !== 'loc' && key !== 'range') visit(value)
        }
    }
    visit(program)
    return members
}

// Code on one line, for a sentence: each run of spaces and line ends becomes one space. A text
// in quotes keeps its spaces ("a  b" is not "a b"), and a `.method` that starts a line of a
// chain joins the line before it without a space.
export const squash = (text: string) => {
    if (!/["'`\n]/.test(text)) return text.replace(/\s+/g, ' ').trim()
    let result = ''
    let index = 0
    while (index < text.length) {
        const char = text[index]
        if (char === '"' || char === "'" || char === '`') {
            // the end of the text, when it is on the same line
            let end = index + 1
            while (end < text.length && text[end] !== char && text[end] !== '\n') end += text[end] === '\\' ? 2 : 1
            if (text[end] === char) {
                result += text.slice(index, end + 1)
                index = end + 1
                continue
            }
        }
        if (/\s/.test(char)) {
            let end = index + 1
            while (end < text.length && /\s/.test(text[end])) end++
            const isChain = text.slice(index, end).includes('\n') && /^(\?\.|\.(?![.\d]))/.test(text.slice(end, end + 2))
            if (!isChain) result += ' '
            index = end
            continue
        }
        result += char
        index++
    }
    return result.trim()
}

export const rangeKey = (range: [number, number]) => `${range[0]}:${range[1]}`

export const isInside = (inner: [number, number], outer: [number, number]) => inner[0] >= outer[0] && inner[1] <= outer[1]

export const lineStart = (code: string, position: number) => code.lastIndexOf('\n', position - 1) + 1

export const getRootRange = (code: string, root: RangedNode): [number, number] => {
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
export const outermostSubs = (subs: Iterable<Sub>, range: [number, number]) => {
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

// The longest code of a link that a sentence keeps as written.
const MAX_LINK_CODE = 24

export const renderWithSubs = (code: string, range: [number, number], subs: Iterable<Sub>, keepsLinks = false, say?: (sub: Sub) => string | undefined) => {
    let text = ''
    let cursor = range[0]
    for (const sub of outermostSubs(subs, range)) {
        const written = code.slice(sub.range[0], sub.range[1])
        // A date, a pattern or a formatter in front of a dot keeps its code too: "day.format(date)"
        // reads better than "DateTimeFormat en-GB.format(date)".
        const isLink = (sub.ref !== undefined && sub.type !== 'function') || (sub.type === 'object' && code[sub.range[1]] === '.')
        text += code.slice(cursor, sub.range[0]) + (say?.(sub) ?? (keepsLinks && isLink && written.length <= MAX_LINK_CODE ? written : sub.text))
        cursor = sub.range[1]
    }
    return squash(text + code.slice(cursor, range[1]))
}

// The code as a sentence says it. A link to an object keeps the code that gave it, like the
// name `user`: "user.name" tells more than "object.name". Long code does not: it takes the
// word for the object.
// `say` can give other words for one of the values, like a short array written out.
export const renderInWords = (code: string, range: [number, number], subs: Iterable<Sub>, say?: (sub: Sub) => string | undefined) => renderWithSubs(code, range, subs, true, say)

// Code longer than this is not quoted in a sentence: it is on the line that runs, and a
// phone shows two lines of words.
export const MAX_QUOTE = 60

// The beginner words, then the advanced ones.
const LONG_CODE_WORDS: Partial<Record<ESTree.Node['type'], [string, string]>> = {
    ObjectExpression: ['this object', 'this object literal'],
    ArrayExpression: ['this array', 'this array literal'],
    FunctionExpression: ['this function', 'this function expression'],
    ArrowFunctionExpression: ['this function', 'this arrow function'],
    ClassExpression: ['this class', 'this class expression'],
    TemplateLiteral: ['this text', 'this template literal'],
}

// What a sentence calls code that is too long to quote, like "this object". null for code
// that has no word of its own, such as a long sum.
export const nameLongCode = (node: ESTree.Node): string | null => {
    const words = LONG_CODE_WORDS[node.type]
    return words ? say(...words) : null
}

