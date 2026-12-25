import * as ESTree from 'estree'
import { say, type Words } from '@/lib/level'

// What each part of the code is, in the words of each level, and which cheat sheet entry
// explains it. A part never has the name of the part right around it, unless both are the same
// kind of code, like a call inside a call.

// What a name does where it stands. The node that holds the name decides it.
export type Role =
    | 'read'
    | 'callee'
    | 'write'
    | 'declaration'
    | 'parameter'
    | 'function-name'
    | 'class-name'
    | 'property-key'
    | 'method-name'

export type Kind = {
    label: Words
    cheatSheetId?: string
}

const NAME_KINDS: Record<Role, Kind> = {
    read: { label: say('Read a variable', 'Variable reference'), cheatSheetId: 'exp-read-var' },
    callee: { label: say('The function to call', 'Callee'), cheatSheetId: 'exp-read-var' },
    // the change around it says which kind of change it is
    write: { label: say('The variable to change', 'Assignment target'), cheatSheetId: 'exp-write' },
    declaration: { label: say('Name of a new variable', 'Variable name'), cheatSheetId: 'st-dec-var' },
    parameter: { label: say('Input of the function', 'Parameter'), cheatSheetId: 'st-dec-func' },
    'function-name': { label: say('Name of the function', 'Function name'), cheatSheetId: 'st-dec-func' },
    'class-name': { label: say('Name of the class', 'Class name'), cheatSheetId: 'st-dec-class' },
    'property-key': { label: say('Name of a property', 'Property key'), cheatSheetId: 'exp-read-static' },
    'method-name': { label: say('Name of a method', 'Method name') },
}

const COMPARISONS = ['<', '<=', '>', '>=', '==', '===', '!=', '!==']
const MATH = ['+', '-', '*', '/', '%', '**']

const CALLS = ['CallExpression', 'NewExpression', 'AwaitExpression', 'YieldExpression']

// What an expression that stands alone is there for: a call, a change, or nothing.
const getLoneKind = (expression: ESTree.Expression): Kind => {
    if (expression.type === 'ChainExpression') return getLoneKind(expression.expression as ESTree.Expression)
    if (CALLS.includes(expression.type)) return { label: say('Do this', 'Expression statement'), cheatSheetId: 'st-exp-call' }
    const isWrite = expression.type === 'AssignmentExpression' || expression.type === 'UpdateExpression'
        || (expression.type === 'UnaryExpression' && expression.operator === 'delete')
    if (isWrite) return { label: say('Do this', 'Expression statement'), cheatSheetId: 'st-exp-write' }
    return { label: say('Work this out (the answer is not kept)', 'Expression statement (value dropped)'), cheatSheetId: 'st-exp-useless' }
}

// Whether the code itself shows that a value is text. A name could hold anything.
const isText = (node: ESTree.Node): boolean =>
    node.type === 'TemplateLiteral'
    || (node.type === 'Literal' && typeof node.value === 'string')
    || (node.type === 'BinaryExpression' && node.operator === '+' && (isText(node.left) || isText(node.right)))

const getLiteralKind = (node: ESTree.Literal): Kind => {
    if (node.value === null) return { label: say('Nothing, on purpose (null)', 'null'), cheatSheetId: 'data-value-null' }
    if (typeof node.value === 'boolean') return { label: say('True or false', 'Boolean'), cheatSheetId: 'data-value-boolean' }
    if (typeof node.value === 'number' || typeof node.value === 'bigint') return { label: say('Number'), cheatSheetId: 'data-value-number' }
    if (typeof node.value === 'string') return { label: say('Text', 'String'), cheatSheetId: 'data-value-string' }
    return { label: say('Pattern', 'Regular expression') }
}

const getBinaryKind = (node: ESTree.BinaryExpression): Kind => {
    if (COMPARISONS.includes(node.operator)) return { label: say('Comparison'), cheatSheetId: 'exp-logic-compare' }
    if (node.operator === 'in') return { label: say('Operation', 'in operator'), cheatSheetId: 'exp-oop-in' }
    if (node.operator === 'instanceof') return { label: say('Operation', 'instanceof operator'), cheatSheetId: 'exp-oop-instanceof' }
    if (isText(node)) return { label: say('Join text', 'Concatenation'), cheatSheetId: 'exp-num-join' }
    return { label: MATH.includes(node.operator) ? say('Math', 'Arithmetic') : say('Operation', 'Bitwise operation'), cheatSheetId: 'exp-num-math' }
}

const UNARY_KINDS: Record<string, Kind> = {
    '!': { label: say('Not', 'Logical NOT'), cheatSheetId: 'exp-logic-not' },
    '-': { label: say('Negative', 'Negation'), cheatSheetId: 'exp-num-negate' },
    '+': { label: say('Turn into a number', 'Conversion to number'), cheatSheetId: 'exp-num-plus' },
    '~': { label: say('Operation', 'Bitwise NOT'), cheatSheetId: 'exp-num-math' },
    typeof: { label: say('Type of', 'typeof operator'), cheatSheetId: 'exp-oop-typeof' },
    delete: { label: say('Delete a property', 'delete operator'), cheatSheetId: 'exp-oop-delete' },
}

export const getKind = (node: ESTree.Node, role?: Role): Kind => {
    switch (node.type) {
        case 'Identifier':
            if (node.name === 'undefined') return { label: say('No value yet (undefined)', 'undefined'), cheatSheetId: 'data-value-undefined' }
            return NAME_KINDS[role ?? 'read']
        case 'PrivateIdentifier':
            return NAME_KINDS[role ?? 'property-key']
        case 'Literal':
            return getLiteralKind(node)
        case 'TemplateLiteral':
            return { label: say('Text with values in it', 'Template literal'), cheatSheetId: 'data-value-string' }
        case 'TemplateElement':
            return { label: say('Text', 'String'), cheatSheetId: 'data-value-string' }
        case 'ArrayExpression':
            return { label: say('New array (a list)', 'Array literal'), cheatSheetId: 'exp-new-array' }
        case 'ObjectExpression':
            return { label: say('New object', 'Object literal'), cheatSheetId: 'exp-new-object' }
        case 'Property':
            return { label: say('Property'), cheatSheetId: 'exp-new-object' }
        case 'FunctionExpression':
            return { label: say('New function', 'Function expression'), cheatSheetId: 'exp-new-func-classic' }
        case 'ArrowFunctionExpression':
            return { label: say('New arrow function', 'Arrow function'), cheatSheetId: 'exp-new-func-arrow' }
        case 'BinaryExpression':
            return getBinaryKind(node)
        case 'LogicalExpression':
            return { label: node.operator === '&&' ? say('And', 'Logical AND') : node.operator === '||' ? say('Or', 'Logical OR') : say('Fallback value', 'Nullish coalescing'), cheatSheetId: 'exp-logic-andor' }
        case 'UnaryExpression':
            return UNARY_KINDS[node.operator] ?? { label: say('Operation', `${node.operator} operator`) }
        case 'UpdateExpression':
            return { label: node.operator === '++' ? say('Add one', 'Increment') : say('Take away one', 'Decrement'), cheatSheetId: 'exp-write-update' }
        case 'AssignmentExpression':
            return {
                label: node.left.type === 'MemberExpression' ? say('Change a property', 'Property assignment') : say('Change a variable', 'Assignment'),
                cheatSheetId: node.operator === '=' ? 'exp-write-assign' : 'exp-write-short',
            }
        case 'ConditionalExpression':
            return { label: say('Pick one of two values', 'Conditional (ternary)'), cheatSheetId: 'exp-logic-pick' }
        case 'CallExpression':
            return {
                label: say('Function call', 'Call expression'),
                cheatSheetId: ['FunctionExpression', 'ArrowFunctionExpression'].includes(node.callee.type) ? 'exp-call-iife' : 'exp-call-func',
            }
        case 'NewExpression':
            return { label: say('Make a new object (new)', 'Constructor call (new)'), cheatSheetId: 'exp-new-constructed' }
        case 'MemberExpression':
            return node.computed
                ? { label: say('Read an item by position or name', 'Property access, computed key'), cheatSheetId: 'exp-read-dynamic' }
                : { label: say('Read a property', 'Property access'), cheatSheetId: 'exp-read-static' }
        case 'ChainExpression':
            return { ...getKind(node.expression), label: say('Read if it exists (?.)', 'Optional chaining (?.)') }
        case 'SequenceExpression':
            return { label: say('Several values in a row', 'Comma expression') }
        case 'SpreadElement':
            return { label: say('Spread the items (...)', 'Spread (...)'), cheatSheetId: 'exp-oop-spread' }
        case 'AwaitExpression':
            return { label: say('Wait for a promise (await)', 'await expression') }
        case 'YieldExpression':
            return { label: node.delegate ? say('Hand over every item of another one (yield*)', 'yield* expression') : say('Pause and hand over a value (yield)', 'yield expression') }
        case 'ThisExpression':
            return { label: say('The object this runs for (this)', 'this'), cheatSheetId: 'exp-read-var' }
        case 'AssignmentPattern':
            return { label: say('Input with a default value', 'Default value'), cheatSheetId: 'st-dec-func' }

        case 'Program':
            return { label: say('The program', 'Program') }
        case 'ExpressionStatement':
            return getLoneKind(node.expression)
        case 'VariableDeclaration':
            return node.declarations.some(declaration => declaration.init)
                ? { label: say('Make a variable and put a value in it', `${node.kind} declaration`), cheatSheetId: 'st-dec-assign' }
                : { label: say('Make a variable', `${node.kind} declaration`), cheatSheetId: 'st-dec-var' }
        case 'VariableDeclarator':
            if (!node.init) return { label: say('The new variable', 'Binding'), cheatSheetId: 'st-dec-var' }
            return {
                label: node.id.type === 'Identifier'
                    ? say('The name and its first value', 'Name and initializer')
                    : say('The names and their first values', 'Names and initializer'),
                cheatSheetId: 'st-dec-assign',
            }
        case 'FunctionDeclaration':
            return { label: node.generator ? say('Make a generator function (function*)', 'Generator declaration') : node.async ? say('Make an async function', 'Async function declaration') : say('Make a function', 'Function declaration'), cheatSheetId: 'st-dec-func' }
        case 'ReturnStatement':
            return { label: say('Give back an answer (return)', 'return statement'), cheatSheetId: node.argument ? 'st-end-value' : 'st-end-empty' }
        case 'IfStatement':
            return node.alternate
                ? { label: say('If … else', 'if … else statement'), cheatSheetId: 'st-cond-else' }
                : { label: say('If', 'if statement'), cheatSheetId: 'st-cond-if' }
        case 'BlockStatement':
            return { label: say('Block of code { }', 'Block statement { }') }
        case 'ForStatement':
            return { label: say('Loop (for)', 'for statement'), cheatSheetId: 'st-loop-for' }
        case 'ForInStatement':
            return { label: say('Loop over names (for … in)', 'for … in statement'), cheatSheetId: 'st-loop-in' }
        case 'ForOfStatement':
            return { label: say('Loop over items (for … of)', 'for … of statement'), cheatSheetId: 'st-loop-of' }
        case 'WhileStatement':
            return { label: say('Loop (while)', 'while statement'), cheatSheetId: 'st-loop-while' }
        case 'DoWhileStatement':
            return { label: say('Loop (do … while)', 'do … while statement'), cheatSheetId: 'st-loop-do' }
        case 'BreakStatement':
            return { label: say('Leave the loop (break)', 'break statement'), cheatSheetId: 'st-loop-break' }
        case 'ContinueStatement':
            return { label: say('Go to the next round (continue)', 'continue statement'), cheatSheetId: 'st-loop-continue' }
        case 'ThrowStatement':
            return { label: say('Throw an error', 'throw statement'), cheatSheetId: 'st-end-throw' }
        case 'TryStatement':
            return node.finalizer
                ? { label: say('Try … catch … finally', 'try … catch … finally statement'), cheatSheetId: 'st-error-finally' }
                : { label: say('Try … catch', 'try … catch statement'), cheatSheetId: 'st-error-catch' }
        case 'CatchClause':
            return { label: say('If an error happens (catch)', 'catch clause'), cheatSheetId: 'st-error-catch' }
        case 'SwitchStatement':
            return { label: say('Switch', 'switch statement'), cheatSheetId: 'st-cond-switch' }
        case 'SwitchCase':
            return { label: say('Case', 'case clause'), cheatSheetId: 'st-cond-switch' }
        case 'ClassDeclaration':
        case 'ClassExpression':
            return { label: say('Make a class', node.type === 'ClassExpression' ? 'Class expression' : 'Class declaration'), cheatSheetId: 'st-dec-class' }
        case 'ClassBody':
            return { label: say('Inside the class', 'Class body') }
        case 'MethodDefinition':
            return { label: node.kind === 'constructor' ? say('Constructor') : say('Method') }
        case 'PropertyDefinition':
            return { label: say('Class property', 'Class field') }
        case 'EmptyStatement':
            return { label: say('Empty statement'), cheatSheetId: 'st-exp-useless' }
        default:
            return { label: say(node.type) }
    }
}
