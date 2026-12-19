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
    write: { label: 'Change a variable', cheatSheetId: 'exp-write-var' },
    declaration: { label: 'Name of a new variable', cheatSheetId: 'st-dec-var' },
    parameter: { label: 'Input of the function', cheatSheetId: 'st-dec-func' },
    'function-name': { label: 'Name of the function', cheatSheetId: 'st-dec-func' },
    'class-name': { label: 'Name of the class', cheatSheetId: 'st-dec-class' },
    'property-key': { label: 'Name of a property', cheatSheetId: 'exp-read-prop-static' },
    'method-name': { label: 'Name of a method' },
}

const COMPARISONS = ['<', '<=', '>', '>=', '==', '===', '!=', '!==']
const MATH = ['+', '-', '*', '/', '%', '**']

const SIDE_EFFECTS = ['CallExpression', 'NewExpression', 'AssignmentExpression', 'UpdateExpression', 'AwaitExpression', 'YieldExpression']

const getLiteralKind = (node: ESTree.Literal): Kind => {
    if (node.value === null) return { label: 'Nothing, on purpose (null)', cheatSheetId: 'data-null' }
    if (typeof node.value === 'boolean') return { label: 'True or false', cheatSheetId: 'data-boolean' }
    if (typeof node.value === 'number' || typeof node.value === 'bigint') return { label: 'Number', cheatSheetId: 'data-number' }
    if (typeof node.value === 'string') return { label: 'Text', cheatSheetId: 'data-string' }
    return { label: 'Pattern' }
}

const getBinaryKind = (operator: string): Kind => {
    if (COMPARISONS.includes(operator)) return { label: 'Comparison', cheatSheetId: 'exp-op-binary' }
    if (MATH.includes(operator)) return { label: 'Math', cheatSheetId: 'exp-op-binary' }
    return { label: 'Operation', cheatSheetId: 'exp-op-binary' }
}

const UNARY_LABELS: Record<string, string> = {
    '!': 'Not',
    '-': 'Negative',
    '+': 'Turn into a number',
    typeof: 'Type of',
    delete: 'Delete a property',
}

export const getKind = (node: ESTree.Node, role?: Role): Kind => {
    switch (node.type) {
        case 'Identifier':
            if (node.name === 'undefined') return { label: 'No value yet (undefined)', cheatSheetId: 'data-undefined' }
            return NAME_KINDS[role ?? 'read']
        case 'PrivateIdentifier':
            return NAME_KINDS[role ?? 'property-key']
        case 'Literal':
            return getLiteralKind(node)
        case 'TemplateLiteral':
            return { label: 'Text with values in it', cheatSheetId: 'data-string' }
        case 'TemplateElement':
            return { label: 'Text', cheatSheetId: 'data-string' }
        case 'ArrayExpression':
            return { label: 'New array (a list)', cheatSheetId: 'data-array' }
        case 'ObjectExpression':
            return { label: 'New object', cheatSheetId: 'data-object' }
        case 'Property':
            return { label: 'Property', cheatSheetId: 'data-object' }
        case 'FunctionExpression':
            return { label: 'New function', cheatSheetId: 'data-function' }
        case 'ArrowFunctionExpression':
            return { label: 'New arrow function', cheatSheetId: 'data-arrow' }
        case 'BinaryExpression':
            return getBinaryKind(node.operator)
        case 'LogicalExpression':
            return { label: node.operator === '&&' ? 'And' : node.operator === '||' ? 'Or' : 'Fallback value', cheatSheetId: 'exp-op-binary' }
        case 'UnaryExpression':
            return { label: UNARY_LABELS[node.operator] ?? 'Operation', cheatSheetId: 'exp-op-unary' }
        case 'UpdateExpression':
            return { label: node.operator === '++' ? 'Add one' : 'Take away one', cheatSheetId: 'exp-op-unary' }
        case 'AssignmentExpression':
            return node.left.type === 'MemberExpression'
                ? { label: 'Change a property', cheatSheetId: 'exp-write-prop' }
                : { label: 'Change a variable', cheatSheetId: 'exp-write-var' }
        case 'ConditionalExpression':
            return { label: 'Pick one of two values', cheatSheetId: 'exp-op-ternary' }
        case 'CallExpression':
            return { label: 'Function call', cheatSheetId: 'exp-func' }
        case 'NewExpression':
            return { label: 'Make a new object (new)', cheatSheetId: 'exp-func' }
        case 'MemberExpression':
            return node.computed
                ? { label: 'Read an item by position or name', cheatSheetId: 'exp-read-prop-dynamic' }
                : { label: 'Read a property', cheatSheetId: 'exp-read-prop-static' }
        case 'ChainExpression':
            return { label: 'Read if it exists (?.)', cheatSheetId: 'exp-read-prop' }
        case 'SequenceExpression':
            return { label: 'Several values in a row' }
        case 'SpreadElement':
            return { label: 'Spread the items (...)' }
        case 'AwaitExpression':
            return { label: 'Wait for a promise (await)' }
        case 'YieldExpression':
            return { label: node.delegate ? 'Hand over every item of another one (yield*)' : 'Pause and hand over a value (yield)' }
        case 'ThisExpression':
            return { label: 'The object this runs for (this)' }
        case 'AssignmentPattern':
            return { label: 'Input with a default value', cheatSheetId: 'st-dec-func' }

        case 'Program':
            return { label: 'The program' }
        case 'ExpressionStatement':
            return SIDE_EFFECTS.includes(node.expression.type)
                ? { label: 'Do this', cheatSheetId: 'st-exp-useful' }
                : { label: 'Work this out (the answer is not kept)', cheatSheetId: 'st-exp-useless' }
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
            return { label: 'Give back an answer (return)', cheatSheetId: 'st-flow-return' }
        case 'IfStatement':
            return node.alternate
                ? { label: 'If … else', cheatSheetId: 'st-cond-else' }
                : { label: 'If', cheatSheetId: 'st-cond-if' }
        case 'BlockStatement':
            return { label: 'Block of code { }' }
        case 'ForStatement':
            return { label: 'Loop (for)', cheatSheetId: 'st-loop-for-3statements' }
        case 'ForInStatement':
            return { label: 'Loop over names (for … in)', cheatSheetId: 'st-loop-for-in' }
        case 'ForOfStatement':
            return { label: 'Loop over items (for … of)', cheatSheetId: 'st-loop-for-of' }
        case 'WhileStatement':
            return { label: 'Loop (while)', cheatSheetId: 'st-loop-while-standard' }
        case 'DoWhileStatement':
            return { label: 'Loop (do … while)', cheatSheetId: 'st-loop-while-dowhile' }
        case 'BreakStatement':
            return { label: 'Leave the loop (break)', cheatSheetId: 'st-flow-break' }
        case 'ContinueStatement':
            return { label: 'Go to the next round (continue)', cheatSheetId: 'st-flow-continue' }
        case 'ThrowStatement':
            return { label: 'Throw an error', cheatSheetId: 'st-flow-throw' }
        case 'TryStatement':
            return node.finalizer
                ? { label: 'Try … catch … finally', cheatSheetId: 'st-error-trycatchfinally' }
                : { label: 'Try … catch', cheatSheetId: 'st-error-trycatch' }
        case 'CatchClause':
            return { label: 'If an error happens (catch)', cheatSheetId: 'st-error-trycatch' }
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
