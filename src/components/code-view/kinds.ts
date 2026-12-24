import * as ESTree from 'estree'

// What each part of the code is, in plain words for someone who has never coded,
// and which cheat sheet entry explains it.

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
    label: string
    cheatSheetId?: string
}

const NAME_KINDS: Record<Role, Kind> = {
    read: { label: 'Read a variable', cheatSheetId: 'exp-read-var' },
    callee: { label: 'The function to call', cheatSheetId: 'exp-read-var' },
    // the change around it says which kind of change it is
    write: { label: 'Change a variable', cheatSheetId: 'exp-write' },
    declaration: { label: 'Name of a new variable', cheatSheetId: 'st-dec-var' },
    parameter: { label: 'Input of the function', cheatSheetId: 'st-dec-func' },
    'function-name': { label: 'Name of the function', cheatSheetId: 'st-dec-func' },
    'class-name': { label: 'Name of the class', cheatSheetId: 'st-dec-class' },
    'property-key': { label: 'Name of a property', cheatSheetId: 'exp-read-static' },
    'method-name': { label: 'Name of a method' },
}

const COMPARISONS = ['<', '<=', '>', '>=', '==', '===', '!=', '!==']
const MATH = ['+', '-', '*', '/', '%', '**']

const CALLS = ['CallExpression', 'NewExpression', 'AwaitExpression', 'YieldExpression']

// What an expression that stands alone is there for: a call, a change, or nothing.
const getLoneKind = (expression: ESTree.Expression): Kind => {
    if (expression.type === 'ChainExpression') return getLoneKind(expression.expression as ESTree.Expression)
    if (CALLS.includes(expression.type)) return { label: 'Do this', cheatSheetId: 'st-exp-call' }
    const isWrite = expression.type === 'AssignmentExpression' || expression.type === 'UpdateExpression'
        || (expression.type === 'UnaryExpression' && expression.operator === 'delete')
    if (isWrite) return { label: 'Do this', cheatSheetId: 'st-exp-write' }
    return { label: 'Work this out (the answer is not kept)', cheatSheetId: 'st-exp-useless' }
}

// Whether the code itself shows that a value is text. A name could hold anything.
const isText = (node: ESTree.Node): boolean =>
    node.type === 'TemplateLiteral'
    || (node.type === 'Literal' && typeof node.value === 'string')
    || (node.type === 'BinaryExpression' && node.operator === '+' && (isText(node.left) || isText(node.right)))

const getLiteralKind = (node: ESTree.Literal): Kind => {
    if (node.value === null) return { label: 'Nothing, on purpose (null)', cheatSheetId: 'data-value-null' }
    if (typeof node.value === 'boolean') return { label: 'True or false', cheatSheetId: 'data-value-boolean' }
    if (typeof node.value === 'number' || typeof node.value === 'bigint') return { label: 'Number', cheatSheetId: 'data-value-number' }
    if (typeof node.value === 'string') return { label: 'Text', cheatSheetId: 'data-value-string' }
    return { label: 'Pattern' }
}

const getBinaryKind = (node: ESTree.BinaryExpression): Kind => {
    if (COMPARISONS.includes(node.operator)) return { label: 'Comparison', cheatSheetId: 'exp-logic-compare' }
    if (node.operator === 'in') return { label: 'Operation', cheatSheetId: 'exp-oop-in' }
    if (node.operator === 'instanceof') return { label: 'Operation', cheatSheetId: 'exp-oop-instanceof' }
    if (isText(node)) return { label: 'Join text', cheatSheetId: 'exp-num-join' }
    return { label: MATH.includes(node.operator) ? 'Math' : 'Operation', cheatSheetId: 'exp-num-math' }
}

const UNARY_KINDS: Record<string, Kind> = {
    '!': { label: 'Not', cheatSheetId: 'exp-logic-not' },
    '-': { label: 'Negative', cheatSheetId: 'exp-num-negate' },
    '+': { label: 'Turn into a number', cheatSheetId: 'exp-num-plus' },
    '~': { label: 'Operation', cheatSheetId: 'exp-num-math' },
    typeof: { label: 'Type of', cheatSheetId: 'exp-oop-typeof' },
    delete: { label: 'Delete a property', cheatSheetId: 'exp-oop-delete' },
}

export const getKind = (node: ESTree.Node, role?: Role): Kind => {
    switch (node.type) {
        case 'Identifier':
            if (node.name === 'undefined') return { label: 'No value yet (undefined)', cheatSheetId: 'data-value-undefined' }
            return NAME_KINDS[role ?? 'read']
        case 'PrivateIdentifier':
            return NAME_KINDS[role ?? 'property-key']
        case 'Literal':
            return getLiteralKind(node)
        case 'TemplateLiteral':
            return { label: 'Text with values in it', cheatSheetId: 'data-value-string' }
        case 'TemplateElement':
            return { label: 'Text', cheatSheetId: 'data-value-string' }
        case 'ArrayExpression':
            return { label: 'New array (a list)', cheatSheetId: 'exp-new-array' }
        case 'ObjectExpression':
            return { label: 'New object', cheatSheetId: 'exp-new-object' }
        case 'Property':
            return { label: 'Property', cheatSheetId: 'exp-new-object' }
        case 'FunctionExpression':
            return { label: 'New function', cheatSheetId: 'exp-new-func-classic' }
        case 'ArrowFunctionExpression':
            return { label: 'New arrow function', cheatSheetId: 'exp-new-func-arrow' }
        case 'BinaryExpression':
            return getBinaryKind(node)
        case 'LogicalExpression':
            return { label: node.operator === '&&' ? 'And' : node.operator === '||' ? 'Or' : 'Fallback value', cheatSheetId: 'exp-logic-andor' }
        case 'UnaryExpression':
            return UNARY_KINDS[node.operator] ?? { label: 'Operation' }
        case 'UpdateExpression':
            return { label: node.operator === '++' ? 'Add one' : 'Take away one', cheatSheetId: 'exp-write-update' }
        case 'AssignmentExpression':
            return {
                label: node.left.type === 'MemberExpression' ? 'Change a property' : 'Change a variable',
                cheatSheetId: node.operator === '=' ? 'exp-write-assign' : 'exp-write-short',
            }
        case 'ConditionalExpression':
            return { label: 'Pick one of two values', cheatSheetId: 'exp-logic-pick' }
        case 'CallExpression':
            return {
                label: 'Function call',
                cheatSheetId: ['FunctionExpression', 'ArrowFunctionExpression'].includes(node.callee.type) ? 'exp-call-iife' : 'exp-call-func',
            }
        case 'NewExpression':
            return { label: 'Make a new object (new)', cheatSheetId: 'exp-new-constructed' }
        case 'MemberExpression':
            return node.computed
                ? { label: 'Read an item by position or name', cheatSheetId: 'exp-read-dynamic' }
                : { label: 'Read a property', cheatSheetId: 'exp-read-static' }
        case 'ChainExpression':
            return { ...getKind(node.expression), label: 'Read if it exists (?.)' }
        case 'SequenceExpression':
            return { label: 'Several values in a row' }
        case 'SpreadElement':
            return { label: 'Spread the items (...)', cheatSheetId: 'exp-oop-spread' }
        case 'AwaitExpression':
            return { label: 'Wait for a promise (await)' }
        case 'YieldExpression':
            return { label: node.delegate ? 'Hand over every item of another one (yield*)' : 'Pause and hand over a value (yield)' }
        case 'ThisExpression':
            return { label: 'The object this runs for (this)', cheatSheetId: 'exp-read-var' }
        case 'AssignmentPattern':
            return { label: 'Input with a default value', cheatSheetId: 'st-dec-func' }

        case 'Program':
            return { label: 'The program' }
        case 'ExpressionStatement':
            return getLoneKind(node.expression)
        case 'VariableDeclaration':
        case 'VariableDeclarator': {
            const hasValue = node.type === 'VariableDeclaration' ? node.declarations.some(declaration => declaration.init) : Boolean(node.init)
            return hasValue
                ? { label: 'Make a variable and put a value in it', cheatSheetId: 'st-dec-assign' }
                : { label: 'Make a variable', cheatSheetId: 'st-dec-var' }
        }
        case 'FunctionDeclaration':
            return { label: node.generator ? 'Make a generator function (function*)' : node.async ? 'Make an async function' : 'Make a function', cheatSheetId: 'st-dec-func' }
        case 'ReturnStatement':
            return { label: 'Give back an answer (return)', cheatSheetId: node.argument ? 'st-end-value' : 'st-end-empty' }
        case 'IfStatement':
            return node.alternate
                ? { label: 'If … else', cheatSheetId: 'st-cond-else' }
                : { label: 'If', cheatSheetId: 'st-cond-if' }
        case 'BlockStatement':
            return { label: 'Block of code { }' }
        case 'ForStatement':
            return { label: 'Loop (for)', cheatSheetId: 'st-loop-for' }
        case 'ForInStatement':
            return { label: 'Loop over names (for … in)', cheatSheetId: 'st-loop-in' }
        case 'ForOfStatement':
            return { label: 'Loop over items (for … of)', cheatSheetId: 'st-loop-of' }
        case 'WhileStatement':
            return { label: 'Loop (while)', cheatSheetId: 'st-loop-while' }
        case 'DoWhileStatement':
            return { label: 'Loop (do … while)', cheatSheetId: 'st-loop-do' }
        case 'BreakStatement':
            return { label: 'Leave the loop (break)', cheatSheetId: 'st-loop-break' }
        case 'ContinueStatement':
            return { label: 'Go to the next round (continue)', cheatSheetId: 'st-loop-continue' }
        case 'ThrowStatement':
            return { label: 'Throw an error', cheatSheetId: 'st-end-throw' }
        case 'TryStatement':
            return node.finalizer
                ? { label: 'Try … catch … finally', cheatSheetId: 'st-error-finally' }
                : { label: 'Try … catch', cheatSheetId: 'st-error-catch' }
        case 'CatchClause':
            return { label: 'If an error happens (catch)', cheatSheetId: 'st-error-catch' }
        case 'SwitchStatement':
            return { label: 'Switch', cheatSheetId: 'st-cond-switch' }
        case 'SwitchCase':
            return { label: 'Case', cheatSheetId: 'st-cond-switch' }
        case 'ClassDeclaration':
        case 'ClassExpression':
            return { label: 'Make a class', cheatSheetId: 'st-dec-class' }
        case 'ClassBody':
            return { label: 'Inside the class' }
        case 'MethodDefinition':
            return { label: node.kind === 'constructor' ? 'Constructor' : 'Method' }
        case 'PropertyDefinition':
            return { label: 'Class property' }
        case 'EmptyStatement':
            return { label: 'Empty statement', cheatSheetId: 'st-exp-useless' }
        default:
            return { label: node.type }
    }
}
