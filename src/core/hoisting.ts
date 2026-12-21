import * as ESTree from 'estree'
import Simulator from '@/core/simulator'
import { DECLARATION_TYPE, JS_VALUE_TDZ, JS_VALUE_UNDEFINED, JSValue, Scope } from '@/core/types'

// Before the code of a scope runs, JavaScript makes room for every name declared in it.
// - `var` names belong to the whole function (or the main program), even when written in an
//   inner block, and start as undefined.
// - Functions written as `function f() {}` are ready to use from the start.
// - `let`, `const` and `class` names belong to their own block and cannot be read before
//   their line has run (they start "not initialized").

type Statement = ESTree.Statement | ESTree.Directive | ESTree.ModuleDeclaration

type HoistOptions = {
    // the body of a function or the main program, where `var` names live
    isFunctionScope: boolean
    strict: boolean
}

// `export const a = 1`, `export function f() {}`, `export default class A {}`: the declaration
// behind the word export. It runs like any other: export only says that other files may use it.
// Any other statement is given back as it is.
export const unwrapExport = (statement: Statement): Statement => {
    if (statement.type === 'ExportNamedDeclaration' && statement.declaration) return statement.declaration
    if (statement.type === 'ExportDefaultDeclaration') {
        const { declaration } = statement
        if ((declaration.type === 'FunctionDeclaration' || declaration.type === 'ClassDeclaration') && declaration.id) return declaration as Statement
    }
    return statement
}

// Whether a statement is one that only a module has: an import or an export.
export const isModuleStatement = (statement: Statement): boolean =>
    statement.type === 'ImportDeclaration' || statement.type === 'ExportNamedDeclaration'
    || statement.type === 'ExportDefaultDeclaration' || statement.type === 'ExportAllDeclaration'

// Every name in a pattern like `x`, `[a, b]` or `{ name, age = 1 }`.
export const getPatternNames = (pattern: ESTree.Pattern): string[] => {
    switch (pattern.type) {
        case 'Identifier': return [pattern.name]
        case 'AssignmentPattern': return getPatternNames(pattern.left)
        case 'RestElement': return getPatternNames(pattern.argument)
        case 'ArrayPattern': return pattern.elements.flatMap(element => element ? getPatternNames(element) : [])
        case 'ObjectPattern': return pattern.properties.flatMap(property =>
            property.type === 'RestElement' ? getPatternNames(property) : getPatternNames(property.value))
        default: return []
    }
}

const getDeclaredNames = (declaration: ESTree.VariableDeclaration) =>
    declaration.declarations.flatMap(declarator => getPatternNames(declarator.id))

// The `var` names written anywhere inside a statement, except inside other functions.
// Outside strict mode a function written inside a block is also known to the whole function.
const collectVarNames = (written: Statement | null | undefined, strict: boolean, isNested: boolean, names: string[]) => {
    if (!written) return names
    const statement = unwrapExport(written)
    const visit = (child: Statement | null | undefined) => collectVarNames(child, strict, true, names)
    switch (statement.type) {
        case 'VariableDeclaration':
            if (statement.kind === 'var') names.push(...getDeclaredNames(statement))
            break
        case 'FunctionDeclaration':
            if (isNested && !strict && statement.id) names.push(statement.id.name)
            break
        case 'BlockStatement':
            statement.body.forEach(visit)
            break
        case 'IfStatement':
            visit(statement.consequent)
            visit(statement.alternate)
            break
        case 'ForStatement':
            if (statement.init?.type === 'VariableDeclaration') visit(statement.init)
            visit(statement.body)
            break
        case 'ForInStatement':
        case 'ForOfStatement':
            if (statement.left.type === 'VariableDeclaration') visit(statement.left)
            visit(statement.body)
            break
        case 'WhileStatement':
        case 'DoWhileStatement':
        case 'LabeledStatement':
            visit(statement.body)
            break
        case 'TryStatement':
            visit(statement.block)
            visit(statement.handler?.body)
            visit(statement.finalizer)
            break
        case 'SwitchStatement':
            statement.cases.forEach(item => item.consequent.forEach(visit))
            break
    }
    return names
}

// The scope that holds `var` names for the code running now: the nearest function or the main program.
const findFunctionScope = (simulator: Simulator): Scope | undefined => {
    let scope: Scope | undefined = simulator.getCurrentScope()
    while (scope && scope.type === 'block') {
        scope = scope.parentId === null ? undefined : simulator.getScopeById(scope.parentId)
    }
    return scope
}

// Makes room for the names declared directly in `statements`, in the scope that just opened.
export function hoistDeclarations(this: Simulator, statements: Statement[], { isFunctionScope, strict }: HoistOptions) {
    const scopeIndex = this.getLastScopeIndex()
    const scope = this.getCurrentScope()
    const declare = (name: string, value: JSValue, type: typeof DECLARATION_TYPE[keyof typeof DECLARATION_TYPE]) =>
        this.newDeclaration(name, value, type, scopeIndex)
    const declareVar = (name: string) => {
        if (!Object.prototype.hasOwnProperty.call(scope.variables, name)) declare(name, JS_VALUE_UNDEFINED, DECLARATION_TYPE.VAR)
    }

    for (const written of statements) {
        const statement = unwrapExport(written)
        if (statement.type === 'VariableDeclaration' && statement.kind !== 'var') {
            const type = statement.kind === 'const' ? DECLARATION_TYPE.CONST : DECLARATION_TYPE.LET
            getDeclaredNames(statement).forEach(name => declare(name, JS_VALUE_TDZ, type))
        } else if (statement.type === 'ClassDeclaration' && statement.id) {
            declare(statement.id.name, JS_VALUE_TDZ, DECLARATION_TYPE.CLASS)
        } else if (statement.type === 'FunctionDeclaration' && statement.id) {
            const fnRef = this.createFunction(statement, strict)
            declare(statement.id.name, fnRef, DECLARATION_TYPE.FUNCTION)
            // Outside strict mode, the whole function can call it once this block has run.
            if (!isFunctionScope && !strict) {
                const functionScope = findFunctionScope(this)
                const outer = functionScope?.variables[statement.id.name]
                if (functionScope && outer?.declarationType === DECLARATION_TYPE.VAR) {
                    this.newDeclaration(statement.id.name, fnRef, DECLARATION_TYPE.VAR, this.getScopeIndex(functionScope))
                }
            }
        } else if (isFunctionScope) {
            collectVarNames(statement, strict, false, []).forEach(declareVar)
        }
    }
}

// Whether a { } block declares names of its own: let, const, class or a function.
export const declaresNames = (statements: Statement[]): boolean => statements.map(unwrapExport).some(statement =>
    (statement.type === 'VariableDeclaration' && statement.kind !== 'var')
    || statement.type === 'ClassDeclaration'
    || statement.type === 'FunctionDeclaration')

// Makes room for `let i` or `const item` of a loop head, in the loop's own scope.
export function hoistLoopHead(this: Simulator, head: ESTree.VariableDeclaration | ESTree.Expression | ESTree.Pattern | null | undefined) {
    if (!head || head.type !== 'VariableDeclaration' || head.kind === 'var') return
    const type = head.kind === 'const' ? DECLARATION_TYPE.CONST : DECLARATION_TYPE.LET
    getDeclaredNames(head).forEach(name => this.newDeclaration(name, JS_VALUE_TDZ, type, this.getLastScopeIndex()))
}

const argumentsUse = new WeakMap<ESTree.Function, boolean>()

// Whether the code of a function reads `arguments`, the list of every value it was called with.
// A function written inside it (not an arrow function) has its own, so it is not looked into.
export const usesArguments = (fn: ESTree.Function): boolean => {
    const known = argumentsUse.get(fn)
    if (known !== undefined) return known
    const visit = (node: unknown): boolean => {
        if (!node || typeof node !== 'object') return false
        if (Array.isArray(node)) return node.some(visit)
        const { type, name } = node as { type?: string, name?: string }
        if (type === 'Identifier') return name === 'arguments'
        if (type === 'FunctionDeclaration' || type === 'FunctionExpression') return false
        return Object.entries(node).some(([key, child]) => key !== 'loc' && key !== 'range' && key !== 'parent' && visit(child))
    }
    const uses = visit(fn.params) || visit(fn.body)
    argumentsUse.set(fn, uses)
    return uses
}
