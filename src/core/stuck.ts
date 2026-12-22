import * as ESTree from 'estree'

// Why a loop that the simulator had to stop never ends, read from its code. A beginner sees
// that the rounds go on and on. What they need is the part of the loop that is missing or
// turned the wrong way.

// `isSure`: once the loop goes around, nothing in its code can end it. Without it the reason
// is only the likely one: a break or a return may still end the loop.
export type Stuck = { isSure: boolean } & (
    // nothing inside the loop gives a new value to a name its test reads
    | { why: 'unchanged', names: string[] }
    // the name moves away from the value that would end the loop: `i < 3` with `i--`
    | { why: 'way', name: string, way: 'smaller' | 'bigger' }
    // `i < list.length` while the loop adds items to list
    | { why: 'grows', name: string, list: string }
    // the line that changes the name stands after the loop, which has no { }
    | { why: 'outside', line: ESTree.Node, names: string[] }
)

type Way = 'up' | 'down' | 'other'

// Objects of JavaScript whose functions change no variable of the program, and methods of
// arrays and texts that only work with the value they are called on.
const OWN_OBJECTS = ['console', 'Math', 'JSON', 'Number', 'String', 'Object', 'Array']
const OWN_METHODS = ['push', 'pop', 'shift', 'unshift', 'slice', 'splice', 'join', 'concat', 'includes', 'indexOf', 'at', 'reverse', 'fill', 'toUpperCase', 'toLowerCase', 'trim', 'charAt', 'repeat', 'padStart', 'padEnd', 'split', 'startsWith', 'endsWith', 'toFixed', 'toString']
// what leaves a loop from the middle of a round
const LEAVERS = ['BreakStatement', 'ReturnStatement', 'ThrowStatement']

const FUNCTIONS = ['FunctionDeclaration', 'FunctionExpression', 'ArrowFunctionExpression']
const ORDERS = ['<', '<=', '>', '>=']
const GROWERS = ['push', 'unshift']
const SHRINKERS = ['pop', 'shift', 'splice', 'fill']

const isNode = (value: unknown): value is ESTree.Node => typeof value === 'object' && value !== null && typeof (value as { type?: unknown }).type === 'string'

const eachChild = (node: ESTree.Node, visit: (child: ESTree.Node) => void) => {
    for (const [key, value] of Object.entries(node)) {
        if (key === 'parent' || key === 'loc' || key === 'range') continue
        for (const item of Array.isArray(value) ? value : [value]) if (isNode(item)) visit(item)
    }
}

// The names a piece of code reads: not the `length` of `list.length`, not the key of `{ a: 1 }`.
const namesIn = (node: ESTree.Node, found = new Set<string>()): Set<string> => {
    if (node.type === 'Identifier') found.add(node.name)
    else if (node.type === 'MemberExpression') {
        namesIn(node.object, found)
        if (node.computed) namesIn(node.property, found)
    } else eachChild(node, child => { namesIn(child, found) })
    return found
}

const isPositive = (node: ESTree.Node) => node.type === 'Literal' && typeof node.value === 'number' && node.value > 0

type Facts = {
    // each name the code gives a new value, with the way every such change moves it
    writes: Map<string, Way[]>
    // A call of a function of the program, an await or a yield: other code runs, and can change
    // any name.
    isOpen: boolean
    // the arrays the code adds items to: `list.push(x)`
    grown: Set<string>
    // a break, a return or a throw can end the loop, whatever its test says
    canLeave: boolean
    // names that change by more than 1 at a time (`i += 2`), and arrays that can lose items
    jumps: Set<string>
    shrunk: Set<string>
}

const newFacts = (): Facts => ({ writes: new Map(), isOpen: false, grown: new Set(), canLeave: false, jumps: new Set(), shrunk: new Set() })

// A call that runs no code of the program: `console.log(n)`, `list.push(n)`.
const isOwnCall = (callee: ESTree.Node) => {
    if (callee.type !== 'MemberExpression' || callee.computed || callee.property.type !== 'Identifier') return false
    if (callee.object.type === 'Identifier' && OWN_OBJECTS.includes(callee.object.name)) return true
    return OWN_METHODS.includes(callee.property.name)
}

const note = (facts: Facts, name: string, way: Way) => facts.writes.set(name, [...(facts.writes.get(name) ?? []), way])

const readFacts = (node: ESTree.Node, facts: Facts, isInner = false) => {
    if (node.type === 'UpdateExpression') {
        if (node.argument.type === 'Identifier') note(facts, node.argument.name, isInner ? 'other' : node.operator === '++' ? 'up' : 'down')
    } else if (node.type === 'AssignmentExpression') {
        const isStep = (node.operator === '+=' || node.operator === '-=') && isPositive(node.right) && !isInner
        if (node.left.type === 'Identifier') {
            note(facts, node.left.name, isStep ? (node.operator === '+=' ? 'up' : 'down') : 'other')
            facts.jumps.add(node.left.name)
        } else if (node.left.type === 'MemberExpression' && node.left.object.type === 'Identifier') {
            // `list.length = 0` and `list[i] = x` can change how long the array is
            facts.shrunk.add(node.left.object.name)
        }
        else if (node.left.type !== 'MemberExpression') for (const name of namesIn(node.left)) note(facts, name, 'other')
    } else if ((node.type === 'ForOfStatement' || node.type === 'ForInStatement') && node.left.type !== 'VariableDeclaration') {
        for (const name of namesIn(node.left)) note(facts, name, 'other')
    } else if (node.type === 'VariableDeclaration') {
        // a name made inside the loop hides the one the test reads: too unsure to tell
        for (const made of node.declarations) for (const name of namesIn(made.id)) note(facts, name, 'other')
    } else if (node.type === 'CallExpression') {
        const callee = node.callee
        if (!isOwnCall(callee)) facts.isOpen = true
        else if (callee.type === 'MemberExpression' && callee.object.type === 'Identifier' && callee.property.type === 'Identifier') {
            if (GROWERS.includes(callee.property.name)) facts.grown.add(callee.object.name)
            if (SHRINKERS.includes(callee.property.name)) facts.shrunk.add(callee.object.name)
        }
    } else if (node.type === 'NewExpression' || node.type === 'TaggedTemplateExpression' || node.type === 'AwaitExpression' || node.type === 'YieldExpression') {
        facts.isOpen = true
    } else if (!isInner && (LEAVERS.includes(node.type) || (node.type === 'ContinueStatement' && node.label))) {
        facts.canLeave = true
    }
    const inner = isInner || FUNCTIONS.includes(node.type)
    eachChild(node, child => { readFacts(child, facts, inner) })
}

// A test made of names, written values and signs only: its answer changes only when one of
// its names gets a new value.
const isPlain = (node: ESTree.Node): boolean => {
    if (node.type === 'Identifier' || node.type === 'Literal') return true
    if (node.type === 'BinaryExpression') return node.left.type !== 'PrivateIdentifier' && isPlain(node.left) && isPlain(node.right)
    if (node.type === 'LogicalExpression') return isPlain(node.left) && isPlain(node.right)
    if (node.type === 'UnaryExpression') return node.operator !== 'delete' && isPlain(node.argument)
    return false
}

const WRONG_WAY: Record<string, Way> = { '<': 'down', '<=': 'down', '>': 'up', '>=': 'up' }
const MIRROR: Record<string, string> = { '<': '>', '<=': '>=', '>': '<', '>=': '<=' }

// `after` is the statement that follows a loop written without { }.
export const findStuck = (loop: ESTree.Node, after?: ESTree.Node): Stuck | null => {
    if (loop.type !== 'WhileStatement' && loop.type !== 'DoWhileStatement' && loop.type !== 'ForStatement') return null
    const test = loop.test
    if (!test) return null
    const facts = newFacts()
    readFacts(test, facts)
    readFacts(loop.body, facts)
    if (loop.type === 'ForStatement' && loop.update) readFacts(loop.update, facts)
    if (facts.isOpen) return null
    const names = [...namesIn(test)].filter(name => name !== 'undefined' && name !== 'NaN' && name !== 'Infinity')
    const isKept = (name: string) => !facts.writes.has(name)
    const isSure = !facts.canLeave

    if (isPlain(test) && names.length > 0 && names.every(isKept)) {
        // The line under a loop without { } was meant to be in it.
        const later = newFacts()
        if (after?.type === 'ExpressionStatement' && loop.body.type !== 'BlockStatement') readFacts(after, later)
        const moved = names.filter(name => later.writes.has(name))
        return after && moved.length > 0 ? { why: 'outside', line: after, names: moved, isSure } : { why: 'unchanged', names, isSure }
    }

    if (test.type !== 'BinaryExpression' || !ORDERS.includes(test.operator) || test.left.type === 'PrivateIdentifier') return null
    // the name on one side, and what it is compared with on the other
    const sides: [ESTree.Node, ESTree.Node, string][] = [[test.left, test.right, test.operator], [test.right, test.left, MIRROR[test.operator]]]
    for (const [side, other, operator] of sides) {
        if (side.type !== 'Identifier') continue
        const ways = facts.writes.get(side.name) ?? []
        const way = ways[0] as Way | undefined
        if (!way || way === 'other' || ways.some(item => item !== way)) continue
        const length = other.type === 'MemberExpression' && !other.computed && other.property.type === 'Identifier' && other.property.name === 'length' && other.object.type === 'Identifier' ? other.object.name : undefined
        if (length !== undefined && facts.grown.has(length) && way === 'up' && WRONG_WAY[operator] === 'down') {
            // One item more in every round, and the counter goes up by one: it never catches up.
            const adds = (statement: ESTree.Node) => statement.type === 'ExpressionStatement' && statement.expression.type === 'CallExpression' && statement.expression.arguments.length > 0
                && statement.expression.callee.type === 'MemberExpression' && statement.expression.callee.object.type === 'Identifier' && statement.expression.callee.object.name === length
                && statement.expression.callee.property.type === 'Identifier' && GROWERS.includes(statement.expression.callee.property.name)
            const always = loop.body.type === 'BlockStatement' ? loop.body.body.some(adds) : adds(loop.body)
            return { why: 'grows', name: side.name, list: length, isSure: isSure && always && ways.length === 1 && !facts.jumps.has(side.name) && !facts.shrunk.has(length) && !facts.writes.has(length) }
        }
        if (isPlain(other) && [...namesIn(other)].every(isKept) && WRONG_WAY[operator] === way) return { why: 'way', name: side.name, way: way === 'down' ? 'smaller' : 'bigger', isSure }
    }
    return null
}

const sure = new WeakMap<ESTree.Node, boolean>()

// Whether the code of a loop shows that it can never end, once it goes around: the simulator
// then stops it after some rounds, long before the step limit.
export const neverEnds = (loop: ESTree.Node): boolean => {
    const known = sure.get(loop)
    if (known !== undefined) return known
    const answer = findStuck(loop)?.isSure === true
    sure.set(loop, answer)
    return answer
}

// Whether every way through a piece of code ends with a return.
const alwaysReturns = (node: ESTree.Node | null | undefined): boolean => {
    if (!node) return false
    if (node.type === 'ReturnStatement') return true
    if (node.type === 'BlockStatement') return node.body.some(alwaysReturns)
    if (node.type === 'IfStatement') return alwaysReturns(node.consequent) && alwaysReturns(node.alternate)
    return false
}

// A loop whose every round ends with a return never gets to a second round: most often an
// `else { return false }` that was meant to stand after the loop. A loop that is nothing but
// a return is written that way on purpose (`for (const key in object) return false`).
export const endsInOneRound = (loop: ESTree.Node): boolean => {
    if (!('body' in loop) || !isNode(loop.body) || loop.type === 'Program') return false
    const body = loop.body as ESTree.Node
    const only = body.type === 'BlockStatement' && body.body.length === 1 ? body.body[0] : body
    return only.type !== 'ReturnStatement' && alwaysReturns(body)
}
