import * as ESTree from 'estree'
import { ExecStep, Heap, JSValue, Scope } from '@/types/simulator'

// A beginner-friendly view of the engine steps.
// Each walkthrough step has one plain sentence, the code to highlight,
// and one card per function call, with each card's line of code
// rewritten in place as its parts get values (like solving an equation).

export type WalkVariable = {
    name: string
    value: string
    isEmpty: boolean
    isFunction: boolean
    changed: boolean
}

export type WalkFrameStatus = 'running' | 'waiting' | 'done'

export type WalkFrame = {
    id: number
    title: string
    variables: WalkVariable[]
    lines: string[]
    status: WalkFrameStatus
    waitingFor?: string
    result?: string
}

export type WalkStep = {
    engineIndex: number
    sentence: string
    highlight: [number, number] | null
    frames: WalkFrame[]
    output: string[]
}

type RangedNode = ESTree.Node & { range: [number, number] }

type FrameState = {
    id: number
    title: string
    root: RangedNode | null
    subs: Map<string, { range: [number, number], text: string }>
    lines: string[]
    status: WalkFrameStatus
    waitingFor?: string
    result?: string
}

type PendingCall = {
    title: string
    params: string[]
    args: string[]
    header: [number, number] | null
}

const MAIN_TITLE = 'the main program'

const COMPARISON_WORDS: Record<string, string> = {
    '<': 'less than',
    '<=': 'less than or equal to',
    '>': 'greater than',
    '>=': 'greater than or equal to',
    '===': 'equal to',
    '==': 'equal to',
    '!==': 'not equal to',
    '!=': 'not equal to',
}

const isTdz = (value: JSValue) => value.type === 'primitive' && value.value === 'not_initialized'

const formatValue = (value: JSValue | undefined, heap: Heap, depth = 0): string => {
    if (!value) return 'undefined'
    if (value.type === 'primitive') {
        const raw = value.value
        if (typeof raw === 'string') return JSON.stringify(raw)
        if (raw === null) return 'null'
        if (raw === undefined) return 'undefined'
        return String(raw)
    }
    const object = heap[value.ref]
    if (!object) return '…'
    if (object.type === 'function') return 'function'
    if (depth > 0) return object.type === 'array' ? '[…]' : '{…}'
    if (object.type === 'array') {
        return `[${object.elements.map(element => formatValue(element, heap, depth + 1)).join(', ')}]`
    }
    const entries = Object.entries(object.properties)
    if (entries.length === 0) return '{}'
    return `{ ${entries.map(([key, item]) => `${key}: ${formatValue(item, heap, depth + 1)}`).join(', ')} }`
}

const isFunctionValue = (value: JSValue | undefined, heap: Heap) =>
    value?.type === 'reference' && heap[value.ref]?.type === 'function'

const topOfMemval = (step: ExecStep) => {
    const memval = step.memorySnapshot.memval
    return memval[memval.length - 1]
}

const rangeKey = (range: [number, number]) => `${range[0]}:${range[1]}`

const squash = (text: string) => text.replace(/\s+/g, ' ').trim()

const getRootRange = (code: string, root: RangedNode): [number, number] => {
    if (root.type === 'IfStatement' || root.type === 'WhileStatement') {
        const test = root.test as RangedNode
        const closeParen = code.indexOf(')', test.range[1])
        return [root.range[0], closeParen === -1 ? test.range[1] : closeParen + 1]
    }
    const [start, end] = root.range
    const newline = code.indexOf('\n', start)
    return [start, newline !== -1 && newline < end ? newline : end]
}

// Rewrites the source of `range`, replacing every part that already has a value.
const renderWithSubs = (code: string, range: [number, number], frame: FrameState) => {
    const inside = [...frame.subs.values()]
        .filter(sub => sub.range[0] >= range[0] && sub.range[1] <= range[1])
        .sort((a, b) => a.range[0] - b.range[0] || b.range[1] - a.range[1])

    let text = ''
    let cursor = range[0]
    for (const sub of inside) {
        if (sub.range[0] < cursor) continue
        text += code.slice(cursor, sub.range[0]) + sub.text
        cursor = sub.range[1]
    }
    text += code.slice(cursor, range[1])
    return squash(text)
}

const renderRoot = (code: string, frame: FrameState) =>
    frame.root ? renderWithSubs(code, getRootRange(code, frame.root), frame) : ''

const pushLine = (code: string, frame: FrameState) => {
    const line = renderRoot(code, frame)
    if (line && line !== frame.lines[frame.lines.length - 1]) frame.lines.push(line)
}

// Groups the engine's scopes into one list of variables per call card.
const groupScopesByFrame = (scopes: Scope[]) => {
    const groups: { scope: Scope, scopeIndex: number }[][] = []
    scopes.forEach((scope, scopeIndex) => {
        if (scope.type === 'block' && groups.length > 0) {
            groups[groups.length - 1].push({ scope, scopeIndex })
        } else {
            groups.push([{ scope, scopeIndex }])
        }
    })
    return groups
}

const getChangedVariables = (step: ExecStep) => {
    const changed = new Set<string>()
    const change = step.memoryChange
    if (change.type === 'write_variable') changed.add(`${change.scopeIndex}:${change.variableName}`)
    if (change.type === 'declaration') {
        change.declarations.forEach(declaration => changed.add(`${declaration.scopeIndex}:${declaration.variableName}`))
    }
    return changed
}

const snapshotFrames = (step: ExecStep, frames: FrameState[]): WalkFrame[] => {
    const { scopes, heap } = step.memorySnapshot
    const groups = groupScopesByFrame(scopes)
    const changed = getChangedVariables(step)

    return frames.map((frame, frameIndex) => {
        const variables: WalkVariable[] = []
        for (const { scope, scopeIndex } of groups[frameIndex] || []) {
            for (const [name, variable] of Object.entries(scope.variables)) {
                const isEmpty = isTdz(variable.value)
                variables.push({
                    name,
                    value: isEmpty ? '' : formatValue(variable.value, heap),
                    isEmpty,
                    isFunction: isFunctionValue(variable.value, heap),
                    changed: changed.has(`${scopeIndex}:${name}`),
                })
            }
        }
        return {
            id: frame.id,
            title: frame.title,
            variables,
            lines: [...frame.lines],
            status: frame.status,
            waitingFor: frame.waitingFor,
            result: frame.result,
        }
    })
}

const describeBinary = (node: ESTree.BinaryExpression, left: string, right: string, value: string) => {
    const comparison = COMPARISON_WORDS[node.operator]
    if (comparison) {
        const answer = value === 'true' ? 'Yes' : 'No'
        return `Is ${left} ${comparison} ${right}? ${answer}, so this is ${value}.`
    }
    return `Work out ${left} ${node.operator} ${right}. The answer is ${value}.`
}

const describeIfOutcome = (value: string) =>
    value === 'true'
        ? 'Yes, so run the code inside the if.'
        : 'No, so skip the code inside the if.'

export const buildWalkthrough = (steps: ExecStep[], code: string): WalkStep[] => {
    const walk: WalkStep[] = []
    const frames: FrameState[] = []
    let nextFrameId = 0
    let pendingCall: PendingCall | null = null
    let isFirstCall = true

    const src = (node: ESTree.Node) => squash(code.slice((node as RangedNode).range[0], (node as RangedNode).range[1]))
    const top = () => frames[frames.length - 1]
    const frameName = (frame: FrameState) => frame.id === 0 ? MAIN_TITLE : frame.title

    const emit = (step: ExecStep, sentence: string, highlight: [number, number] | null) => {
        walk.push({
            engineIndex: step.index,
            sentence,
            highlight,
            frames: snapshotFrames(step, frames),
            output: step.consoleSnapshot.map(entry =>
                entry.values.map(value =>
                    value.type === 'primitive' && typeof value.value === 'string'
                        ? value.value
                        : formatValue(value, step.memorySnapshot.heap)
                ).join(' ')
            ),
        })
    }

    const newFrame = (title: string): FrameState => ({
        id: nextFrameId++,
        title,
        root: null,
        subs: new Map(),
        lines: [],
        status: 'running',
    })

    for (const step of steps) {
        const node = step.node as RangedNode
        const heap = step.memorySnapshot.heap
        const frame = top()

        switch (step.type) {
            case 'script_execution': {
                frames.push(newFrame('Main program'))
                emit(step, 'The computer runs this code one small step at a time. Press Next to take the first step.', null)
                break
            }

            case 'push_scope': {
                break
            }

            case 'hoisting': {
                if (step.memoryChange.type !== 'declaration') break
                const declarations = step.memoryChange.declarations

                if (node.type === 'Program') {
                    const functions = declarations.filter(d => d.declarationType === 'function').map(d => d.variableName)
                    const variables = declarations.filter(d => d.declarationType !== 'function').map(d => d.variableName)
                    const parts = ['First, the computer reads all the code.']
                    if (functions.length) parts.push(`It saves the function ${functions.join(', ')} so it can use it later.`)
                    if (variables.length) parts.push(`It makes room for ${variables.join(', ')}, empty for now.`)
                    if (functions.length || variables.length) emit(step, parts.join(' '), null)
                    break
                }

                if (pendingCall) {
                    const call: PendingCall = pendingCall
                    pendingCall = null
                    const caller = frame
                    const child = newFrame(call.title)
                    caller.status = 'waiting'
                    caller.waitingFor = call.title
                    frames.push(child)

                    const inputs = call.params.map((param, index) => `${param} = ${call.args[index] ?? 'undefined'}`)
                    const parts = [
                        `${caller.id === 0 ? 'The main program' : caller.title} pauses here and waits.`,
                        `A new call starts: ${call.title}${inputs.length ? `, with ${inputs.join(' and ')}` : ''}.`,
                    ]
                    if (isFirstCall) parts.push('Each call gets its own card and its own variables.')
                    isFirstCall = false
                    emit(step, parts.join(' '), call.header)
                }
                break
            }

            case 'function_call': {
                const memval = step.memorySnapshot.memval
                const fnRef = memval[memval.length - 1]
                const countValue = memval[memval.length - 2]
                const count = countValue?.type === 'primitive' && typeof countValue.value === 'number' ? countValue.value : 0
                const args = memval.slice(memval.length - 2 - count, memval.length - 2).map(value => formatValue(value, heap))

                const callNode = node as unknown as ESTree.CallExpression
                const fnObject = fnRef?.type === 'reference' ? heap[fnRef.ref] : undefined
                const fnNode = fnObject?.type === 'function' ? fnObject.node as ESTree.Function & RangedNode : undefined
                const name = callNode.callee.type === 'Identifier'
                    ? callNode.callee.name
                    : fnNode && 'id' in fnNode && fnNode.id ? fnNode.id.name : 'function'
                const params = fnNode
                    ? fnNode.params.map(param => param.type === 'Identifier' ? param.name : src(param))
                    : []
                const bodyStart = (fnNode?.body as RangedNode | undefined)?.range[0]

                pendingCall = {
                    title: `${name}(${args.join(', ')})`,
                    params,
                    args,
                    header: fnNode && bodyStart ? [fnNode.range[0], bodyStart - 1] : null,
                }
                break
            }

            case 'pop_scope': {
                if (step.memoryChange.type === 'pop_scope' && step.memoryChange.kind === 'function') {
                    frames.pop()
                    const caller = top()
                    caller.status = 'running'
                    caller.waitingFor = undefined
                }
                break
            }

            case 'executing': {
                if (!frame) break
                const statement = node as ESTree.Statement
                const isLineRoot = ['VariableDeclaration', 'ReturnStatement', 'ExpressionStatement', 'IfStatement', 'ThrowStatement'].includes(statement.type)
                if (!isLineRoot) break

                frame.root = node
                frame.subs.clear()
                frame.lines = []
                pushLine(code, frame)

                if (statement.type === 'VariableDeclaration') {
                    const declarator = statement.declarations[0]
                    const init = declarator?.init
                    if (init && init.type !== 'Literal' && declarator.id.type === 'Identifier') {
                        emit(step, `To find the value of ${declarator.id.name}, work out ${src(init)}.`, (init as RangedNode).range)
                    }
                }
                if (statement.type === 'IfStatement') {
                    emit(step, `Check the if: is ${src(statement.test)}?`, (statement.test as RangedNode).range)
                }
                break
            }

            case 'evaluated': {
                if (!frame) break
                const value = topOfMemval(step)
                const valueText = formatValue(value, heap)
                const expression = node as ESTree.Expression

                if (expression.type === 'Literal') break
                if (isFunctionValue(value, heap) && expression.type !== 'CallExpression') break

                const before = renderWithSubs(code, node.range, frame)
                const setSub = () => {
                    frame.subs.set(rangeKey(node.range), { range: node.range, text: valueText })
                    pushLine(code, frame)
                }

                if (expression.type === 'Identifier') {
                    setSub()
                    const where = frame.id === 0 ? '' : ' in this call'
                    emit(step, `Look up ${expression.name}${where}: it is ${valueText}.`, node.range)
                    break
                }

                if (expression.type === 'BinaryExpression') {
                    const left = renderWithSubs(code, (expression.left as RangedNode).range, frame)
                    const right = renderWithSubs(code, (expression.right as RangedNode).range, frame)
                    setSub()
                    const root = frame.root
                    const isIfTest = root?.type === 'IfStatement' && rangeKey((root.test as RangedNode).range) === rangeKey(node.range)
                    if (isIfTest) {
                        const comparison = COMPARISON_WORDS[expression.operator]
                        const question = comparison ? `Is ${left} ${comparison} ${right}?` : `${left} ${expression.operator} ${right} is ${valueText}.`
                        emit(step, `${question} ${describeIfOutcome(valueText)}`, node.range)
                    } else {
                        emit(step, describeBinary(expression, left, right, valueText), node.range)
                    }
                    break
                }

                if (expression.type === 'CallExpression') {
                    setSub()
                    emit(step, `Back in ${frameName(frame)}. Replace ${before} with its answer, ${valueText}.`, node.range)
                    break
                }

                if (expression.type === 'AssignmentExpression') {
                    setSub()
                    emit(step, `Put ${valueText} in ${src(expression.left)}.`, node.range)
                    break
                }

                setSub()
                emit(step, `${before} is ${valueText}.`, node.range)
                break
            }

            case 'executed': {
                if (!frame) break
                const statement = node as ESTree.Statement

                if (statement.type === 'ReturnStatement' && step.bubbleUp === 'return') {
                    const valueText = formatValue(topOfMemval(step), heap)
                    frame.status = 'done'
                    frame.result = valueText
                    emit(step, `${frame.title} is done. It gives back ${valueText}.`, node.range)
                    break
                }

                if (statement.type === 'VariableDeclaration' && step.memoryChange.type === 'write_variable') {
                    const { variableName, value } = step.memoryChange
                    emit(step, `Put ${formatValue(value, heap)} in the variable ${variableName}.`, node.range)
                    break
                }

                if (step.bubbleUp === 'throw') {
                    emit(step, 'Something went wrong here, so the computer stops this part of the code.', node.range)
                }
                break
            }

            case 'script_executed': {
                if (frames[0]) frames[0].status = 'done'
                const globals = groupScopesByFrame(step.memorySnapshot.scopes)[0] || []
                const results = globals
                    .flatMap(({ scope }) => Object.entries(scope.variables))
                    .filter(([, variable]) => !isFunctionValue(variable.value, heap))
                    .map(([name, variable]) => `${name} is ${formatValue(variable.value, heap)}`)
                emit(step, `Done! ${results.length ? results.join(', ') + '.' : 'The program has finished.'}`, null)
                break
            }
        }
    }

    return walk
}
