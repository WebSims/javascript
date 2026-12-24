import * as ESTree from 'estree'
import { errorName, formatHeld, isGlobalObject, formatPrint, formatSaid, isBuiltin, isClassValue, isFunctionValue, isSameValue, isTaken, listRowKeys, readDialog } from '@/core/stepViews/values'
import { HEADED, LINE_ROOTS, LOOPS, LoopNode, RangedNode, getRootRange, isInside, listPatternNames, MAX_QUOTE, nameLongCode, rangeKey, renderInWords, squash, findCallGiven, usesThis } from '@/core/stepViews/code'
import { findProperty, findRow, findScopeIndexOf, findVariable } from '@/core/stepViews/memory'
import { Side, TYPE_WORDS, describeBinary, describeDialog, describeNative, describePrint, listAll, namePlaces, sayPromise } from '@/core/stepViews/words'
import { ExecStep, Heap, JSValue, PrimitiveValue, isHole } from '@/core/types'
import type { Anchor, Sub } from '@/core/stepViews/types'
import { FrameState, Moment, Reader, Tools, forgetTraces, nameOf } from '@/core/stepViews/reading'
import { isSpecialKey, keyLabel } from '@/core/keys'
import { readAwaited, readYielded } from '@/core/stepViews/readPauses'
import { ARROW_GIVES, readNative } from '@/core/stepViews/readQueues'
import { explainError, readThis, suggestBuiltinKey, suggestKey, suggestName } from '@/core/stepViews/errorHelp'
import { describeClass, describeMethodHome, describeThis } from '@/core/stepViews/readClasses'
import { describeHeld, describeSameLink, describeSharedChange, describeSpread } from '@/core/stepViews/readShared'
import { endsInOneRound } from '@/core/stuck'
import { NativeAnswer, adviseSecondTest, explainComparison, explainJoinOrder, explainNative, warnOfCounting, warnOfJsonText, warnOfOtherKey } from '@/core/stepViews/hints'
import { CHANGES_ARRAY, readArrayChange } from '@/core/stepViews/readArrays'
import { describeItemsAnswer } from '@/core/stepViews/readItems'
import { describeTaken, findPlace, followPlace } from '@/core/stepViews/readPatterns'
import { describeJump, describeJumped, describeLoopSource, nameLoop, nameLoopItems, ofLoop } from '@/core/stepViews/readLoops'
import { say } from '@/core/stepViews/level'

// The steps inside a card: a statement runs, a part of it gets its value.

// A statement is about to run: it becomes the line the card is on.
// The for...of loop that gives this variable its value each round, when the call is in one.
const findLoopOf = (frame: FrameState, left: ESTree.Node) => [...(frame.loops ?? [])].reverse().find(loop => (loop.node.type === 'ForOfStatement' || loop.node.type === 'ForInStatement') && loop.node.left === left)

// The array a for...of loop goes through, when that array is in a variable, and the place of
// the item of this round.
const findLoopArray = (loop: NonNullable<FrameState['loops']>[number], memory: Moment['memory']) => {
    if (loop.node.type !== 'ForOfStatement') return null
    const { right } = loop.node
    if (right.type !== 'Identifier') return null
    const scope = memory.scopes[findScopeIndexOf(memory.scopes, right.name)]
    const list = scope?.variables[right.name].value
    const array = list?.type === 'reference' ? memory.heap[list.ref] : undefined
    const index = loop.rounds - 1
    if (list?.type !== 'reference' || array?.type !== 'array' || index >= array.elements.length) return null
    return { list, array, index, name: right.name }
}

// Where the item of this round of a for...of loop comes from: the item of the array the loop
// goes through, when that array is in a variable and still holds the item there.
const findLoopItem = (loop: NonNullable<FrameState['loops']>[number], memory: Moment['memory'], written: JSValue) => {
    const at = findLoopArray(loop, memory)
    if (!at || loop.node.type !== 'ForOfStatement') return null
    const { list, array, index, name } = at
    const right = { name }
    // A for await loop hands over what a promise in the array was fulfilled with.
    const held = array.elements[index] as JSValue | undefined
    const state = loop.node.await && held?.type === 'reference' ? memory.heap[held.ref]?.promise : undefined
    const isAwaited = state?.status === 'fulfilled' && isSameValue(state.value, written)
    if (!isAwaited && !isSameValue(held, written)) return null
    const row = findRow(memory, list.ref, index)
    return row && { row, ref: list.ref, index, name: right.name, isAwaited }
}

// A statement starts: it becomes the line its card is on, and the loops and ifs around it move on.
const startStatement = ({ node, frame }: Moment) => {
    const statement = node as ESTree.Statement
    // A loop the code has left without finishing it, by an error, is over.
    if (frame.loops) frame.loops = frame.loops.filter(loop => isInside(node.range, (loop.node as RangedNode).range))
    // This code starts again: what it left behind the last time goes.
    forgetTraces(frame, node.range)
    // A loop starts. Or a for...of loop starts its next round, with the variable in its head.
    // A do-while loop is in its first round at once: it runs before it tests.
    if (LOOPS.includes(statement.type)) {
        frame.loops = [...(frame.loops ?? []).filter(loop => loop.node !== statement), { node: statement as LoopNode, rounds: statement.type === 'DoWhileStatement' ? 1 : 0 }]
    } else {
        const loop = findLoopOf(frame, statement)
        if (loop) {
            loop.rounds++
            loop.item = undefined
            forgetTraces(frame, (loop.node as RangedNode).range)
        }
    }
    // An if the code has left without finishing it, by a break or an error, is over too.
    // So is one that starts again: a `continue` took the code out of it in the last round.
    if (frame.choices) frame.choices = frame.choices.filter(choice => choice.node !== (statement as ESTree.Node) && isInside(node.range, (choice.node as RangedNode).range))
    if (LINE_ROOTS.includes(statement.type) || HEADED.includes(statement.type)) {
        frame.root = node
        frame.subs.clear()
        frame.functions = undefined
    }
}

export const readExecuting: Reader = (tools, moment) => {
    const { code, src } = tools
    const { node, frame, note, memory } = moment
    const statement = node as ESTree.Statement
    const lineBefore = frame.root
    startStatement(moment)
    // `export` in front of a declaration changes nothing in this file.
    const isExported = /\bexport\s+(default\s+)?$/.test(code.slice(0, node.range[0]))
    const exportNote = isExported ? ' export lets other files use it.' : ''
    if (statement.type === 'VariableDeclaration') {
        // Each variable of `let a = 1, b = 2` has its own step: the one after the last one made.
        const isNext = frame.declaring?.node === (statement as ESTree.Node) && moment.before?.type === 'executed' && (moment.before.node as ESTree.Node) === (statement as ESTree.Node)
        const index = isNext && frame.declaring ? (frame.declaring.index + 1) % statement.declarations.length : 0
        frame.declaring = { node: statement, index }
        const declarator = statement.declarations[index]
        const name = declarator?.id.type === 'Identifier' ? declarator.id.name : 'a variable'
        note.sentence = (declarator?.init ? `Next: put ${describeRightSide(declarator.init, src)} in ${name}.` : `Next: create ${name}.`) + exportNote
        // `const { name, age } = user`: the names take their values out of the object.
        const taken = declarator && declarator.id.type !== 'Identifier' ? listPatternNames(declarator.id) : []
        if (declarator && taken.length > 0) {
            const written = declarator.init ? src(declarator.init) : ''
            // In the head of a for...of loop they come out of the item of the round.
            const source = !declarator.init ? describeLoopSource(findLoopOf(frame, statement), memory, src)
                : written.length <= MAX_QUOTE ? written : nameLongCode(declarator.init) ?? 'the right side'
            note.sentence = `Next: take ${listAll(taken)} out of ${source}.${exportNote}`
        }
    } else if (statement.type === 'IfStatement') {
        // An if written right after an else is the next question of the same chain.
        const isElseIf = /\belse\s*$/.test(code.slice(0, node.range[0]))
        const warning = warnOfAssignment(statement.test, src)
        note.sentence = `Next: check the ${isElseIf ? 'else if' : 'if'}.${warning ? ` ${warning}` : askTest(statement.test, src)}`
    } else if (statement.type === 'ReturnStatement') {
        const lost = tools.deciders.dead.get(statement)
        note.sentence = statement.argument ? `Next: give back ${describeGiven(statement.argument, src)}.`
            : lost ? `Careful: return is alone on its line, so it gives back nothing. ${nameLost(lost, src)} never runs.`
                : 'Next: stop and give back nothing.'
    } else if (statement.type === 'ExpressionStatement') {
        // A very long line is on the screen, marked: the sentence does not read it out.
        const written = src(statement.expression)
        note.sentence = written.length > 2 * MAX_QUOTE ? 'Next: run this line.' : `Next: run ${written}.`
    } else if (statement.type === 'ForStatement') {
        note.sentence = statement.test ? `Next: a for loop. It repeats while ${src(statement.test)}.` : 'Next: a for loop.'
    } else if (statement.type === 'WhileStatement') {
        note.sentence = `Next: a while loop. It repeats while ${src(statement.test)}.`
    } else if (statement.type === 'DoWhileStatement') {
        note.sentence = `Next: a do-while loop. Round 1 runs right away, with no test. Then the loop repeats while ${src(statement.test)}.`
    } else if (statement.type === 'ForOfStatement') {
        note.sentence = statement.await
            ? `Next: go through each item of ${src(statement.right)}, and wait for each one.`
            : `Next: go through each ${nameLoopItems(statement, memory, src)?.kind ?? 'item'} of ${src(statement.right)}, one at a time.`
    } else if (statement.type === 'ForInStatement') {
        note.sentence = `Next: go through each property name of ${src(statement.right)}, one at a time.`
    } else if (statement.type === 'SwitchStatement') {
        note.sentence = `Next: find the case that matches ${src(statement.discriminant)}.`
    } else if (statement.type === 'BreakStatement' || statement.type === 'ContinueStatement') {
        note.sentence = describeJump(tools, frame, statement)
    } else if (statement.type === 'ThrowStatement') {
        note.sentence = `Next: throw ${src(statement.argument)} as an error.`
    } else if (statement.type === 'TryStatement') {
        note.sentence = 'Next: try the code inside try.'
    } else if (statement.type === 'ClassDeclaration') {
        note.sentence = `Next: make the class ${statement.id?.name ?? ''}.${exportNote}`
    } else if ((statement as ESTree.Node).type === 'ExportDefaultDeclaration') {
        const exported = (statement as unknown as ESTree.ExportDefaultDeclaration).declaration
        note.sentence = `Next: work out ${squash(src(exported as ESTree.Node))}, the value this file exports.`
    } else if ((statement as ESTree.Node).type === 'PropertyDefinition') {
        const field = statement as unknown as ESTree.PropertyDefinition
        note.sentence = field.static
            ? `Next: give the class itself the field ${src(field.key)}. It is static: the class holds it, not its objects.`
            : `Next: give the new object its field ${src(field.key)}.${field.key.type === 'PrivateIdentifier' ? ' The # makes it private: only code inside the class can use it.' : ''}`
    } else {
        note.sentence = `Next: ${squash(code.slice(...getRootRange(code, node)))}.`
    }
    // Two lines that JavaScript reads as one, since no ; stands between them.
    const joined = findJoined(tools, node.range)
    if (joined) note.sentence = `Careful: ${joined}`
    // `if (x > 5); { ... }`: the ; is all the if decides about.
    if (tools.deciders.emptied.has(statement)) {
        note.sentence = statement.type === 'IfStatement'
            ? 'Careful: the ; after the ) ends this if. The { } block under it is not part of it and always runs.'
            : 'Careful: the ; after the ) is the whole body of this loop. The { } block under it runs once, after the loop.'
    }
    // The first line of a case that the code runs into from the case above: that one has no break.
    const fall = tools.deciders.falls.get(statement)
    if (fall && lineBefore && isInside(lineBefore.range, (fall.from as unknown as RangedNode).range)) {
        note.sentence = `No break ends ${nameCase(fall.from, src)}, so the code runs on into ${nameCase(fall.to, src)}. ${note.sentence}`
    }
    // The first line of a finally. It runs after the try and its catch, whatever happened.
    const ended = tools.deciders.finals.get(statement)
    if (ended) note.sentence = passCatch(frame, ended) ? 'No error, so the catch is skipped. The finally block always runs.' : `The finally block always runs. ${note.sentence}`
}

// A case of a switch as a sentence names it: "case 2", "default".
const nameCase = (part: ESTree.SwitchCase, src: Tools['src']) => {
    const written = part.test ? src(part.test) : ''
    return !part.test ? 'default' : written.length > MAX_QUOTE / 2 ? 'this case' : `case ${written}`
}

// The line under a `return` that stands alone, as a sentence names it.
const nameLost = (lost: ESTree.Node, src: Tools['src']) => {
    const written = src(lost).replace(/;$/, '')
    return written.length > MAX_QUOTE / 2 ? 'The line under it' : written
}

// A try has run its block without an error: its catch is passed over. False when the try
// has picked its way before, by an error.
const passCatch = (frame: FrameState, statement: ESTree.TryStatement) => {
    if (!statement.handler || frame.choices?.some(choice => choice.node === statement)) return false
    frame.choices = [...(frame.choices ?? []), { node: statement, skipped: (statement.handler as RangedNode).range, isOver: false }]
    return true
}

const MEMBER_WORDS = { method: 'method', get: 'getter', set: 'setter' }

// What a method, a getter or a setter is, said once where it is made.
const MEMBER_MEANINGS = {
    method: 'a function that belongs to the object',
    get: 'a function that runs when the code reads this property',
    set: 'a function that runs when the code gives this property a value',
}

// Back to the head of a loop: its test is the line the computer is on now.
const goToHead = (tools: Tools, moment: Moment) => {
    const { step, frame } = moment
    const head = tools.heads.get(step.node as ESTree.Node)
    if (head && frame.root !== head) {
        frame.root = head as RangedNode
        frame.subs.clear()
        frame.functions = undefined
    }
}

const COMPARISONS = ['<', '>', '<=', '>=', '==', '===', '!=', '!==']

// A test as a question, with a space before it: " Is n > 3?". A test that compares nothing,
// like a name or a call, is asked as " Is ready true?". '' for a test too long to quote.
const askTest = (test: ESTree.Node, src: Tools['src']) => {
    const written = src(test)
    if (written.length > MAX_QUOTE) return ''
    return test.type === 'BinaryExpression' && COMPARISONS.includes(test.operator) ? ` Is ${written}?` : ` Is ${written} true?`
}

// A test like `count = 0` asks nothing: one = puts the value in. With a plain value on its
// right it is almost always meant as ===, so the sentence warns in place of the question.
const warnOfAssignment = (test: ESTree.Node, src: Tools['src']): string | null => {
    if (test.type !== 'AssignmentExpression' || test.operator !== '=' || test.right.type !== 'Literal') return null
    return `Careful: one = puts ${src(test.right)} in ${src(test.left)}. To compare, write ===.`
}

// The test of a loop, or the last part of a for, is about to be worked out: the sentence says
// when the loop does that. null for any other code, and for a test that is only a name or a value.
const describeLoopPart = (tools: Tools, moment: Moment): string | null => {
    const { step, node, frame } = moment
    const loop = tools.heads.get(step.node as ESTree.Node)
    if (!loop || node.type === 'Identifier' || node.type === 'Literal') return null
    const rounds = [...(frame.loops ?? [])].reverse().find(item => item.node === loop)?.rounds ?? 0
    const written = tools.src(node)
    const warning = warnOfAssignment(node, tools.src)
    if (warning) return `The loop checks its test. ${warning}`
    const asks = askTest(node, tools.src)
    if ((loop.type === 'ForStatement' || loop.type === 'WhileStatement') && loop.test === (step.node as ESTree.Node)) {
        if (rounds === 0) return `Before each round, the loop checks its test.${asks}`
        // the last part of a for has said that the round is over
        return loop.type === 'ForStatement' && loop.update ? `Then the loop checks its test again.${asks}` : `Round ${rounds}${ofLoop(tools, loop)} is over. The loop checks its test again.${asks}`
    }
    if (loop.type === 'DoWhileStatement' && loop.test === (step.node as ESTree.Node)) {
        return rounds <= 1 ? `After each round, the loop checks its test.${asks}` : `Round ${rounds}${ofLoop(tools, loop)} is over. The loop checks its test again.${asks}`
    }
    if (loop.type === 'ForStatement' && loop.update === (step.node as ESTree.Node)) {
        return `Round ${rounds}${ofLoop(tools, loop)} is over. The for loop runs its last part${written.length > MAX_QUOTE ? '' : `, ${written}`}.`
    }
    return null
}

// A part of the line is about to be worked out.
export const readEvaluating: Reader = (tools, moment) => {
    const { code, members, src } = tools
    const { step, node, frame, note } = moment
    const expression = node as ESTree.Expression
    const member = members.get(step.node as ESTree.Node)
    goToHead(tools, moment)
    // The rest is only said: a step nobody looks at needs no words.
    if (!moment.isShown) return
    const loopPart = describeLoopPart(tools, moment)
    if (loopPart) {
        note.sentence = loopPart
    } else if (expression.type === 'Identifier') {
        // Only a name built into JavaScript that is a test, like `while (undefined)`.
        note.sentence = `Read ${expression.name}.`
    } else if (expression.type === 'Literal') {
        note.sentence = tools.deciders.cases.has(expression) ? `Look at case ${src(expression)}.` : `Read the value ${src(expression)}.`
    } else if (expression.type === 'CallExpression') {
        note.sentence = `${describeWaitingCall(tools, moment)}Get ready to call ${src(expression.callee)}.`
    } else if (expression.type === 'AwaitExpression') {
        note.sentence = `An await: work out ${src(expression.argument)} first, then wait for it.`
    } else if (expression.type === 'TaggedTemplateExpression') {
        note.sentence = `Get ready to call ${src(expression.tag)} with the pieces of the text.`
    } else if (expression.type === 'YieldExpression') {
        const what = expression.argument ? src(expression.argument) : 'nothing'
        note.sentence = expression.delegate
            ? `A yield*: hand over every item of ${what}, one at a time.`
            : `A yield: work out ${what}, then pause and hand it over.`
    } else if (member) {
        note.sentence = `Read the ${MEMBER_WORDS[member.kind]} ${member.name}.`
    } else {
        const words = renderInWords(code, node.range, frame.subs.values())
        const isFunction = expression.type === 'FunctionExpression' || expression.type === 'ArrowFunctionExpression'
        note.sentence = isFunction ? `Look at ${words.length > MAX_QUOTE / 2 ? 'this function' : nameFunction(words)}.`
            : `Work out ${words.length > MAX_QUOTE ? nameLongCode(expression) ?? 'this part of the line' : words}.`
    }
}

// What a new variable gets, as its "Next:" sentence says it. Long code is not quoted.
const describeRightSide = (init: ESTree.Expression, src: Tools['src']) => {
    const written = src(init)
    // a value written as it is, like 12 or "hi", is no sum to work out
    if (init.type === 'Literal' && written.length <= MAX_QUOTE) return written
    // a function is no value to work out either: it is made as it is written
    if (init.type === 'FunctionExpression' || init.type === 'ArrowFunctionExpression') return written.length <= MAX_QUOTE / 2 ? nameFunction(written) : 'this function'
    // an object or an array is made as it is written too: "the object { name: "Tom" }"
    if (init.type === 'ObjectExpression' || init.type === 'ArrayExpression') {
        const kind = init.type === 'ObjectExpression' ? 'object' : 'array'
        const isEmpty = (init.type === 'ObjectExpression' ? init.properties : init.elements).length === 0
        if (isEmpty) return `an empty ${kind}`
        if (written.length <= MAX_QUOTE) return `the ${kind} ${written}`
    }
    if (written.length <= MAX_QUOTE) return `the value of ${written}`
    return nameLongCode(init) ?? 'the value of the right side'
}

// A function as its code writes it, said as one: "the function n => n * 2", "function (n) { … }".
const nameFunction = (written: string) => written.startsWith('function') ? written : `the function ${written}`

// A call that is written as an input of another call runs first: "add needs its inputs first. "
// Said for the first such call among the inputs.
const describeWaitingCall = (tools: Tools, { node, frame }: Moment) => {
    let found = ''
    const visit = (item: unknown) => {
        if (found || !item || typeof item !== 'object') return
        if (Array.isArray(item)) {
            item.forEach(visit)
            return
        }
        const part = item as ESTree.Node
        if (typeof part.type !== 'string') return
        if ((part.type === 'CallExpression' || part.type === 'NewExpression') && part.arguments.includes(node as ESTree.Expression)) {
            const callee = tools.src(part.callee)
            const isFirst = !part.arguments.slice(0, part.arguments.indexOf(node as ESTree.Expression)).some(argument => argument.type === 'CallExpression')
            if (isFirst && callee.length <= MAX_QUOTE / 2) found = `${callee} needs its ${part.arguments.length > 1 ? 'inputs' : 'input'} first. `
            return
        }
        for (const [key, value] of Object.entries(part)) if (key !== 'parent' && key !== 'loc' && key !== 'range') visit(value)
    }
    visit(frame.root)
    return found
}

// What a return gives back, as its "Next:" sentence says it. Long code is not quoted.
const describeGiven = (argument: ESTree.Expression, src: Tools['src']) => {
    const written = src(argument)
    if (written.length <= MAX_QUOTE) return written
    const callee = argument.type === 'NewExpression' ? src(argument.callee) : ''
    return callee !== '' && callee.length <= MAX_QUOTE / 2 ? `a new ${callee}` : nameLongCode(argument) ?? 'the value of this line'
}

// "x is y" for a call of a built-in. A long call goes by the name of what was called.
const describeAnswer = (expression: ESTree.Expression, written: string, valueText: string, src: Tools['src']) => {
    const callee = expression.type === 'CallExpression' || expression.type === 'NewExpression' ? src(expression.callee) : ''
    if (written.length <= MAX_QUOTE || callee === '' || callee.length > MAX_QUOTE / 2) return `${written} is ${valueText}.`
    return expression.type === 'NewExpression' ? `new ${callee} makes ${valueText}.` : `${callee} gives back ${valueText}.`
}

const isSameRange = (a: [number, number] | undefined, b: [number, number]) => !!a && a[0] === b[0] && a[1] === b[1]

// Whether nothing uses the value of this part of the code: it is a line of its own, or the
// last part of a for loop's head. `count++` on its own line only changes count.
const isOnItsOwn = (frame: FrameState, range: [number, number]) => {
    const root = frame.root as ESTree.Node | null
    if (root?.type === 'ExpressionStatement') return isSameRange((root.expression as RangedNode).range, range)
    if (root?.type === 'ForStatement') return isSameRange((root.update as RangedNode | null | undefined)?.range, range)
    return false
}

// `count = 0` in reset(count), with nothing that reads count afterwards: only the function's
// own variable changes, and the function ends with it.
const warnOfLostInput = ({ deciders, code }: Tools, { frame }: Moment, assign: ESTree.AssignmentExpression) => {
    const position = deciders.lost.get(assign)
    if (position === undefined || assign.left.type !== 'Identifier' || frame.id === 0) return ''
    const name = assign.left.name
    const range = frame.calledBy ? undefined : frame.argRanges[position] as [number, number] | undefined
    const given = range ? code.slice(range[0], range[1]) : ''
    const outside = frame.itemCall ? ' The item in the array stays as it is.'
        : !/^[A-Za-z_$][\w$]*$/.test(given) ? ' Nothing outside the function changes.'
            : given === name ? ` The ${given} outside is another variable, and stays as it is.` : ` The ${given} that the call passed in stays as it is.`
    return ` Careful: this changes only ${name}, the function's own variable.${outside}`
}

const SUM_SIGNS = ['+', '-', '*', '/', '%', '**']
// the value of a name is said again in a hint when it is at most this long
const MAX_STILL = 20

// `i + 1` on a line of its own, or as the last part of a for loop: the answer goes nowhere.
// `held` is the value of the left side, as the sentence says it.
const warnOfDropped = ({ src, code, deciders }: Tools, { frame, node }: Moment, sum: ESTree.BinaryExpression, held: string) => {
    if (!isOnItsOwn(frame, node.range)) return ''
    const written = src(sum)
    // The last line of a function that has no return: the answer was meant to go back.
    const isLast = frame.id !== 0 && frame.root?.type === 'ExpressionStatement' && code.slice(frame.root.range[1], frame.codeRange[1]).trim() === '}'
    if (isLast && !deciders.returns.has(frame.codeRange[1])) {
        return ` Careful: nothing keeps this answer.${written.length <= MAX_QUOTE / 2 ? ` To give it back, write return ${written}.` : ''}`
    }
    const target = sum.left.type === 'Identifier' || sum.left.type === 'MemberExpression' ? src(sum.left) : null
    // `2 + 3` or `a === b` on a line of its own is someone trying a thing out, not a mistake.
    if (!target || !SUM_SIGNS.includes(sum.operator)) return ''
    const advice = `${target} ${sum.operator}= ${src(sum.right)}`
    const still = sum.left.type === 'Identifier' && held.length <= MAX_STILL ? `, so ${target} is still ${held}` : ''
    return ` Careful: nothing keeps this answer${still}.${advice.length <= MAX_QUOTE / 2 ? ` To change ${target}, write ${advice}.` : ''}`
}

// The code a call wrote for one input of the function it called: `twice(5)` for fn in apply(twice(5), 5).
const readGiven = ({ code }: Tools, frame: FrameState, name: string): string | undefined => {
    const position = frame.calledBy ? -1 : frame.params?.indexOf(name) ?? -1
    const range = position < 0 ? undefined : frame.argRanges[position] as [number, number] | undefined
    return range ? code.slice(range[0], range[1]) : undefined
}

// The calls that wait inside each other when there is no room for one more: the two newest
// cards, and whether the function on top calls itself every time it runs.
const readCalls = ({ deciders }: Tools, frames: FrameState[]) => {
    const top = frames[frames.length - 1]
    const below = frames[frames.length - 2] as FrameState | undefined
    const isSelf = !!below && below.codeRange[0] === top.codeRange[0] && below.codeRange[1] === top.codeRange[1]
    return { titles: [below?.title, top.title], isEndless: deciders.endless.has(top.codeRange[1]), isSelf }
}

// A function named on a line of its own, like `greet` or `name.trim`: without ( ) nothing runs.
const warnOfNoCall = ({ src }: Tools, { frame, node }: Moment) => {
    if (!isOnItsOwn(frame, node.range) || (frame.root as ESTree.Node).type !== 'ExpressionStatement') return ''
    const written = src(node)
    return written.length > MAX_QUOTE / 2 ? ' Without ( ) it is not called.' : ` Without ( ) it is not called: write ${written}().`
}

// The longest code of an object that the note on a method taken off it names.
const MAX_TAKEN_HOLDER = 24

// A method that works with `this`, taken off the object `holder`: undefined when it is none.
const takenOff = (taken: ESTree.Node | null | undefined, value: JSValue | undefined, heap: Heap, src: Tools['src']): string | undefined => {
    const method = value?.type === 'reference' ? heap[value.ref] : undefined
    if (taken?.type !== 'MemberExpression' || taken.object.type === 'Super' || method?.type !== 'function' || !method.node || !usesThis(method.node)) return undefined
    const holder = src(taken.object)
    return holder.length > MAX_TAKEN_HOLDER ? undefined : holder === 'this' ? 'this object' : holder
}

// `setTimeout(user.greet, 100)` hands the method over without its object.
const warnOfLostThis = ({ src }: Tools, { frame, node, value, memory, isShown }: Moment) => {
    if (!isShown || !frame.root) return ''
    const holder = takenOff(node, value, memory.heap, src)
    const call = holder ? findCallGiven(frame.root, node) : undefined
    if (!call || !holder) return ''
    const getter = call.type === 'CallExpression' && src(call.callee).length <= MAX_TAKEN_HOLDER ? src(call.callee) : 'The call'
    return ` Careful: ${getter} gets the function alone. When it runs, this is not ${holder}.`
}

// `user.pet?.name` where user.pet is null: the `?.` stops there, and the whole chain is
// undefined. The sentence names the part that is missing and says what the `?.` left out.
const describeChainStop = ({ src, deciders }: Tools, { frame, step }: Moment, chain: ESTree.ChainExpression) => {
    // the parts with a ?., the first one that runs first
    const asked: (ESTree.MemberExpression | ESTree.CallExpression)[] = []
    for (let part: ESTree.Node = chain.expression; part.type === 'MemberExpression' || part.type === 'CallExpression';) {
        if (part.optional) asked.unshift(part)
        part = part.type === 'MemberExpression' ? part.object : part.callee
    }
    const headOf = (part: ESTree.MemberExpression | ESTree.CallExpression) => part.type === 'MemberExpression' ? part.object : part.callee
    const isMissing = (part: ESTree.MemberExpression | ESTree.CallExpression) => ['null', 'undefined'].includes(sideOf(frame, headOf(part))?.type ?? '')
    const stop = asked.find(isMissing) ?? (asked.length === 1 ? asked[0] : undefined)
    const whole = src(chain).length <= MAX_QUOTE ? src(chain) : 'the answer'
    // `?? 0` comes next and says what happens to the undefined: this sentence stays short
    const end = deciders.lefts.has(step.node as ESTree.Node) ? '.' : ', not an error.'
    if (!stop) return `A ?. found no value and stopped: ${whole} is undefined${end}`
    const head = headOf(stop)
    const nothing = sideOf(frame, head)?.type === 'null' ? 'null' : 'undefined'
    const named = src(head).length <= MAX_QUOTE / 2 ? src(head) : 'The part before the ?.'
    const skips = stop !== chain.expression ? 'skips the rest'
        : stop.type === 'CallExpression' ? 'calls nothing'
            : !stop.computed && stop.property.type === 'Identifier' ? `does not look for ${stop.property.name}` : 'does not look inside'
    return `${named} is ${nothing}, so the ?. ${skips}: ${whole} is undefined${end}`
}

// A value as a hint about an operator needs it: its type and, for an object, which one.
const sideOfValue = (value: JSValue, heap: Heap): Side => {
    if (value.type === 'reference') return { type: heap[value.ref]?.type ?? 'object', ref: value.ref }
    const type = value.value === null ? 'null' : typeof value.value
    return type === 'bigint' ? { type: 'number' } : { type }
}

// What a side of an operator is at this moment: the value that stands in its place by now, or
// the value written there. undefined when that is not known.
const sideOf = (frame: FrameState, part: ESTree.Node): Side => {
    const shown = frame.subs.get(rangeKey((part as RangedNode).range))
    if (shown) return shown
    if (frame.functions?.has(rangeKey((part as RangedNode).range))) return { type: 'function' }
    if (part.type === 'Literal' && !('regex' in part)) return sideOfValue({ type: 'primitive', value: part.value as PrimitiveValue }, {})
    if (part.type === 'TemplateLiteral') return { type: 'string' }
    if (part.type === 'Identifier' && part.name === 'undefined') return { type: 'undefined' }
    return undefined
}

// `let b = 2` and under it `[a, b] = [b, a]`: no ; ends the first line, so JavaScript reads
// the [ as part of it. The words for that, when such a [ or ( is in the code of `range`.
const findJoined = ({ deciders, code }: Tools, range: [number, number]): string | undefined => {
    for (const [part, sign] of deciders.joined) {
        if (!isInside((part as RangedNode).range, range)) continue
        // What JavaScript reads, when it is short: 2[a, b].
        const read = code.slice(...(part as RangedNode).range).replace(/\s*\n\s*/, '')
        return `no ; ends the line above the ${sign}, so JavaScript reads both lines as one${read.length <= MAX_QUOTE / 2 ? `: ${read}` : ''}. Put a ; in front of the ${sign}.`
    }
    return undefined
}

// A promise that stands where the value in it is meant: the words that say so. '' when `part`
// holds no promise. A name says which call made it: `const user = getUser()`.
const warnOfPromise = ({ src, deciders }: Tools, { frame, frames }: Moment, part: ESTree.Node): string => {
    if (frame.subs.get(rangeKey((part as RangedNode).range))?.type !== 'promise') return ''
    const init = part.type === 'Identifier' ? deciders.inits.get(part.name) : undefined
    const made = init?.type === 'CallExpression' ? src(init) : src(part)
    return sayPromise(src(part), made.length > MAX_QUOTE / 2 ? 'in front of it' : made, {
        gave: part.type === 'CallExpression',
        // await works in the main program and in an async function.
        needsAsync: frame !== frames[0] && !frame.isAsync,
    })
}

// The operators that work on the value in a promise, never on the promise itself.
const VALUE_OPERATORS = ['+', '-', '*', '/', '%', '**', '<', '<=', '>', '>=', '==', '===', '!=', '!==']

// `getPrice() + 1` where getPrice() gave a promise: the reason for the odd answer. '' when no
// side is a promise, when both are, and for a check against null or undefined.
const warnOfPromiseSide = (tools: Tools, moment: Moment, operator: string, left: ESTree.Node | null, right: ESTree.Node): string => {
    if (!VALUE_OPERATORS.includes(operator)) return ''
    const warnings = [left ? warnOfPromise(tools, moment, left) : '', warnOfPromise(tools, moment, right)]
    if (warnings.every(Boolean)) return ''
    const other = warnings[0] ? right : left
    const side = other ? sideOf(moment.frame, other) : undefined
    return side?.type === 'null' || side?.type === 'undefined' ? '' : warnings[0] || warnings[1]
}

// `score =+ 2`: the = and the + stand the wrong way round, so the line is `score = +2`.
const warnOfSwapped = ({ code, src }: Tools, expression: ESTree.AssignmentExpression): string => {
    const { left, right } = expression
    if (expression.operator !== '=' || right.type !== 'UnaryExpression' || (right.operator !== '+' && right.operator !== '-')) return ''
    const between = code.slice((left as RangedNode).range[1], (right.argument as RangedNode).range[0])
    if (!/^\s*=[+-]\s+$/.test(between)) return ''
    const sign = right.operator
    return ` Careful: =${sign} is not ${sign}=. To ${sign === '+' ? 'add' : 'take away'} ${src(right.argument)}, write ${src(left)} ${sign}= ${src(right.argument)}.`
}

// `name = name` in a constructor: the input is given its own value back, and the object gets
// nothing. Most likely `this.name = name` is meant.
const warnOfSelf = ({ memory }: Moment, expression: ESTree.AssignmentExpression): string => {
    const { left, right } = expression
    if (expression.operator !== '=' || left.type !== 'Identifier' || right.type !== 'Identifier' || left.name !== right.name) return ''
    const name = left.name
    return ` Careful: this gives ${name} its own value back, so nothing changes.${readThis(memory) ? ` To keep it in the object, write this.${name} = ${name}.` : ''}`
}

// The shorthands that work a new value out from the old one: `+=` and the like.
const MATH_SHORTHANDS = ['+=', '-=', '*=', '/=', '%=', '**=']

const isNumber = (value: JSValue | undefined) => value?.type === 'primitive' && (typeof value.value === 'number' || typeof value.value === 'bigint')

// The place a key leads to, written after the object: `.name`, `[2]`, `["first name"]`.
const sayPlace = (key: string) => /^\d+$/.test(key) ? `[${key}]` : /^[A-Za-z_$][\w$]*$/.test(key) ? `.${key}` : `[${JSON.stringify(key)}]`

// `counts[word]`: the key comes from a value, not from the code.
const hasValueKey = (member: ESTree.MemberExpression) => member.computed && member.property.type !== 'Literal'

// The name of the property a part like `user.name` or `list[0]` reads, or null when the code
// does not say it in a way that names a row.
const getMemberKey = (expression: ESTree.MemberExpression, frame: FrameState): string | null => {
    const property = expression.property
    if (!expression.computed) return property.type === 'Identifier' ? property.name : null
    if (property.type === 'Literal') return String(property.value)
    // `list[-1]`
    if (property.type === 'UnaryExpression' && property.operator === '-' && property.argument.type === 'Literal' && typeof property.argument.value === 'number') return `-${property.argument.value}`
    const sub = frame.subs.get(rangeKey((property as RangedNode).range))
    if (sub?.type === 'number') return sub.text
    if (sub?.type !== 'string') return null
    try {
        return String(JSON.parse(sub.text))
    } catch {
        return null
    }
}

// The object of `grid[row][col]` as a sentence names it: grid[0], with each key that comes from
// a value filled in, as long as the line still shows that value.
const sayHolder = (object: ESTree.Expression | ESTree.Super, frame: FrameState, src: Tools['src']): string => {
    if (object.type !== 'MemberExpression' || !hasValueKey(object)) return src(object)
    const key = getMemberKey(object, frame)
    return key === null ? src(object) : `${sayHolder(object.object, frame, src)}${sayPlace(key)}`
}

// A right side of these kinds needs ( ) when `a += right` is written out as `a = a + right`.
const WHOLES: ESTree.Node['type'][] = ['BinaryExpression', 'LogicalExpression', 'ConditionalExpression', 'AssignmentExpression', 'ArrowFunctionExpression', 'YieldExpression', 'SequenceExpression']

// `count++`, `count += 2` and the like: the step takes the old value, works the new one out and
// puts it back, all at once. The sentence spells that out, and the new value flies to its place.
// Returns false when the step is not such a change.
const readChange = (tools: Tools, moment: Moment): boolean => {
    const { code, src, show, findOwner, keptPlace } = tools
    const { reading, frames, step, before, frame, node, memory, heap, note } = moment
    const expression = node as ESTree.Expression
    const change = step.memoryChange
    if (!before || (change.type !== 'write_variable' && change.type !== 'write_property')) return false
    const isUpdate = expression.type === 'UpdateExpression'
    if (!isUpdate && !(expression.type === 'AssignmentExpression' && MATH_SHORTHANDS.includes(expression.operator))) return false

    const target = isUpdate ? expression.argument : expression.left
    const name = src(target)
    const old = change.type === 'write_variable'
        ? findVariable(before.memorySnapshot, change.scopeId, change.variableName)
        : findProperty(before.memorySnapshot, change.ref, change.property)
    const ownerId = change.type === 'write_variable' ? findOwner(frames, step, change.scopeIndex, change.scopeId) : undefined
    // only said: a step nobody looks at needs no words
    if (moment.isShown) {
        const oldText = formatSaid(old, before.memorySnapshot.heap)
        const newText = formatSaid(change.value, heap)
        // a variable of another card: said where it lives, like a read says where it was found
        const owner = frames.find(item => item.id === ownerId)
        const where = change.type !== 'write_variable' || ownerId === undefined ? ''
            : change.scopeIndex < 0 ? `, in ${keptPlace(ownerId, reading)}`
                : owner && owner !== frame ? `, in ${nameOf(owner)}'s memory` : ''
        // `counts[word] += 1`: the place the key leads to this time, like counts.the
    let place = name
    if (change.type === 'write_property' && target.type === 'MemberExpression' && src(target.object).length <= MAX_QUOTE / 2) {
        const holder = sayHolder(target.object, frame, src)
        if (hasValueKey(target)) place = `${holder}${sayPlace(String(change.property))}`
        else if (name.startsWith(src(target.object))) place = `${holder}${name.slice(src(target.object).length)}`
    }
    const holds = `${place} now holds ${newText}${where}.`

        if (isUpdate) {
            const isUp = expression.operator === '++'
            const does = isUp ? `adds 1 to ${name}` : `takes 1 away from ${name}`
            const math = isNumber(old) ? `: ${oldText} ${isUp ? '+' : '-'} 1 is ${newText}` : ''
            note.sentence = `${src(expression)} ${does}${math}. ${holds}`
            if (old?.type === 'primitive' && old.value === undefined) note.sentence += ` ${name} had no value yet. Give it one to start from, like ${name} = 0.`
            // Where the line goes on with the value, it matters which one: the old or the new.
            if (!isOnItsOwn(frame, node.range)) {
                note.sentence += expression.prefix ? ' The line goes on with this new value.' : ` The line goes on with the old value, ${oldText}.`
            }
        } else {
            const operator = expression.operator.slice(0, -1)
            const right = renderInWords(code, (expression.right as RangedNode).range, frame.subs.values())
            // A long line is not said twice: the sum alone tells what happens.
            const written = src(expression)
            // `total *= a + b` is total * (a + b): the right side is worked out first, as a whole.
            const asWhole = WHOLES.includes(expression.right.type) ? `(${src(expression.right)})` : src(expression.right)
            const meaning = written.length > MAX_QUOTE / 2 ? '' : `${written} means ${name} = ${name} ${operator} ${asWhole}. `
            const plain = describeBinary(operator, oldText, right, newText)
            // `let total` and then `total += 5`: the sum starts from undefined.
            const isText = change.value.type === 'primitive' && typeof change.value.value === 'string'
            const noStart = old?.type === 'primitive' && old.value === undefined ? `${name} has no value yet. Give it one to start from, like ${name} = ${isText ? '""' : 0}.` : ''
            const told = describeBinary(operator, oldText, right, newText, [old && sideOfValue(old, before.memorySnapshot.heap), sideOf(frame, expression.right)], warnOfPromiseSide(tools, moment, operator, null, expression.right) || noStart)
            // An answer that needs a why, like "03" for 0 + '3', gets the room of the first sentence.
            note.sentence = told === plain ? `${meaning}${plain.slice(0, -1)}, so ${holds[0].toLowerCase()}${holds.slice(1)}` : `${told} ${holds}`
            // A long text that grows: the sentence does not write it out three times.
            const grown = change.value.type === 'primitive' && typeof change.value.value === 'string' ? change.value.value : undefined
            if (operator === '+' && grown !== undefined && old?.type === 'primitive' && typeof old.value === 'string' && grown.length > MAX_QUOTE && told === plain) {
                const added = right.length <= MAX_QUOTE / 2 ? right : src(expression.right).length <= MAX_QUOTE / 2 ? src(expression.right) : 'the right side'
                note.sentence = `${written.length <= MAX_QUOTE / 2 ? written : 'This line'} adds ${added} to the end of ${name}. ${name} now has ${grown.length.toLocaleString('en-US')} letters${where}.`
            }
        }
    }
    const to: Anchor | null = change.type === 'write_property'
        ? findRow(memory, change.ref, change.property)
        : ownerId !== undefined ? { layerId: ownerId, place: 'memory', name: change.variableName, scope: change.scopeId } : null
    if (to && !isFunctionValue(change.value, heap)) {
        note.flights.push({ kind: 'write', ...show(change.value, memory), from: { layerId: frame.id, place: 'code', range: node.range }, to })
    }
    return true
}

// More values than this do not fly into a new object one by one: the air would be too full.
const MAX_MADE_FLIGHTS = 6

// `{ name: "Ada" }` or `[1, 2]`: a new object or array is made. Each value flies from the code
// into its row. Returns false when the step is not that.
const readMade = (tools: Tools, moment: Moment): boolean => {
    const { show } = tools
    const { step, frame, node, memory, heap, note } = moment
    const expression = node as ESTree.Expression
    const change = step.memoryChange
    if (change.type !== 'create_heap_object') return false
    if (expression.type !== 'ObjectExpression' && expression.type !== 'ArrayExpression') return false
    const made = heap[change.ref]
    const word = expression.type === 'ArrayExpression' ? 'array' : 'object'
    const parts: (ESTree.Node | null)[] = expression.type === 'ArrayExpression' ? expression.elements : expression.properties
    note.sentence = parts.length === 0 ? `A new, empty ${word} is made.` : `A new ${word} is made: ${moment.valueText}.`
    note.sentence += describeSpread(expression, change.ref, memory, tools.src)
    if (!made || parts.length > MAX_MADE_FLIGHTS) return true

    // What a `...` part copies: the object or array its code leads to, when that is known.
    const sourceOf = (part: ESTree.Node | null) => {
        if (part?.type !== 'SpreadElement') return undefined
        const shown = frame.subs.get(rangeKey((part.argument as RangedNode).range))
        const source = shown?.ref === undefined ? undefined : heap[shown.ref]
        return source && shown?.ref !== undefined && source.type === made.type ? { ref: shown.ref, object: source } : undefined
    }
    const nameOfKey = (part: ESTree.Property) => {
        const isPlain = part.kind === 'init' && !part.method && !part.computed
        return !isPlain ? null : part.key.type === 'Identifier' ? part.key.name : part.key.type === 'Literal' ? String(part.key.value) : null
    }
    // A property that a later part writes again does not keep this value.
    const isWrittenLater = (key: string, index: number) => parts.slice(index + 1).some(later => {
        if (later?.type === 'Property') return nameOfKey(later) === key || later.computed
        const source = sourceOf(later)
        return later?.type === 'SpreadElement' && (!source || source.object.type !== 'object' || key in source.object.properties)
    })

    // Each value flies into its row: from the code, or from the row a `...` copies it from.
    const flights: typeof note.flights = []
    let position = 0
    for (const [index, part] of parts.entries()) {
        if (!part) {
            position += 1
            continue
        }
        if (part.type === 'SpreadElement') {
            const source = sourceOf(part)
            // a text or a Set between the items: the places after it are not known from the code
            if (!source) {
                if (made.type === 'array') break
                continue
            }
            const keys = source.object.type === 'array' ? source.object.elements.map((_, place) => String(place)) : listRowKeys(source.object)
            for (const [place, key] of keys.entries()) {
                const target = made.type === 'array' ? String(position + place) : key
                const held = made.type === 'array' ? made.elements[position + place] : made.properties[key]
                const [from, to] = [findRow(memory, source.ref, key), findRow(memory, change.ref, target)]
                if (from && to && held && !isWrittenLater(key, index)) flights.push({ kind: 'write', ...show(held, memory), from, to })
            }
            position += keys.length
            continue
        }
        const key = part.type === 'Property' ? nameOfKey(part) : String(position)
        const from = (part.type === 'Property' ? part.value : part) as RangedNode
        position += 1
        if (key === null || (made.type !== 'array' && isWrittenLater(key, index))) continue
        const held = made.type === 'array' ? made.elements[Number(key)] : made.properties[key]
        const row = findRow(memory, change.ref, key)
        if (!row || !held || isFunctionValue(held, heap)) continue
        flights.push({ kind: 'write', ...show(held, memory), from: { layerId: frame.id, place: 'code', range: from.range }, to: row })
    }
    if (flights.length <= MAX_MADE_FLIGHTS) note.flights.push(...flights)
    return true
}

// `user.name`: the value is read from the object the link points to, and flies from its row
// into the code. The sentence names the part as the code writes it.
// `cuont = 5` where no variable is named cuont makes a new variable, without a word. Said
// only when a name the code does have comes close: then it is most likely a typing mistake.
const warnOfNewName = (name: string, { before, memory }: Moment): string => {
    if (!before || before.memorySnapshot.scopes.some(scope => Object.keys(scope.variables).includes(name))) return ''
    const close = suggestName(memory, name)
    return close && say(`Careful: this makes a new variable, ${name}.${close}`, `Careful: ${name} is not declared, so this creates a global variable.${close}`)
}

// `user.key` where key is a variable that holds the name of a property: the dot reads the
// property that is called "key". And `user.length` for an object, which has no length.
const warnOfNamedKey = ({ src }: Tools, { memory, heap }: Moment, expression: ESTree.MemberExpression, ref: number): string => {
    if (expression.computed || expression.property.type !== 'Identifier') return ''
    const { name } = expression.property
    const holder = src(expression.object)
    const held = memory.scopes[findScopeIndexOf(memory.scopes, name)]?.variables[name]?.value
    const object = heap[ref]
    if (held?.type === 'primitive' && (typeof held.value === 'string' || typeof held.value === 'number')) {
        const isKey = object?.type === 'array' ? typeof held.value === 'number' && held.value in object.elements : Object.prototype.hasOwnProperty.call(object?.properties ?? {}, String(held.value))
        if (isKey) return say(` To use the variable ${name}, which holds ${formatSaid(held, heap)}, write ${holder}[${name}].`, ` The dot takes the name literally. For the key in ${name}, ${formatSaid(held, heap)}, use ${holder}[${name}].`)
    }
    if (name === 'length' && object?.type === 'object' && !object.kind) return say(` Only arrays and texts have a length. For the number of properties, write Object.keys(${holder}).length.`, ` Only arrays and strings have a length. To count properties, use Object.keys(${holder}).length.`)
    return ''
}

// Where the items of an array or the characters of a text are: said when the code reads past them.
const sayPlaces = (count: number, item: 'item' | 'character') => {
    const kind = say(item, item === 'item' ? 'element' : item)
    return count === 1 ? say(` Its 1 ${kind} is at place 0.`, ` Its 1 ${kind} is at index 0.`) : say(` Its ${count} ${kind}s are at places 0 to ${count - 1}.`, ` Its ${count} ${kind}s are at indexes 0 to ${count - 1}.`)
}

// The text behind the way a sentence writes it ("hey"), when it is written in full.
const readText = (written: string): string | undefined => {
    try {
        const text: unknown = JSON.parse(written)
        return typeof text === 'string' ? text : undefined
    } catch {
        return undefined
    }
}

const readMember = (tools: Tools, moment: Moment) => {
    const { src, show } = tools
    const { frame, node, memory, heap, value, note, isShown } = moment
    const expression = node as ESTree.MemberExpression
    const text = src(expression)
    // "user.name is" for a beginner, "user.name evaluates to" in the words of JavaScript
    const is = say(`${text} is`, `${text} evaluates to`)
    const isUndefined = `${is} undefined`
    const ofText = say('the text', 'the string')
    const aText = say('a text', 'a string')
    // The value is written out only for the step on the screen: it can be a long array.
    if (isShown) note.sentence = `${is} ${formatHeld(value, heap)}.`
    const target = frame.subs.get(rangeKey((expression.object as RangedNode).range))
    const key = getMemberKey(expression, frame)
    // `cat[key]`: which property that is this time.
    if (isShown && hasValueKey(expression) && key !== null && text.length <= MAX_QUOTE / 2) {
        const place = `${sayHolder(expression.object, frame, src)}${sayPlace(key)}`
        note.sentence = say(`${text} is ${place} here: ${formatHeld(value, heap)}.`, `${text} resolves to ${place} here: ${formatHeld(value, heap)}.`)
    }
    // `word.length` and `word[0]`: what the number counts, and that a text has places too.
    const count = key === 'length' && value?.type === 'primitive' && typeof value.value === 'number' ? value.value : null
    if (isShown && count !== null && target?.type === 'string') {
        note.sentence = `${is} ${count}: ${ofText} has ${count === 1 ? '1 character' : `${count} characters`}.`
    } else if (isShown && count !== null && target?.type === 'array') {
        const items = say(count === 1 ? '1 item' : `${count} items`, count === 1 ? '1 element' : `${count} elements`)
        note.sentence = `${is} ${count}: the array has ${items}.`
    } else if (isShown && target?.type === 'string' && key !== null && /^\d+$/.test(key) && value?.type === 'primitive' && typeof value.value === 'string') {
        note.sentence = note.sentence.replace(/\.$/, say(`, the character at place ${key} of the text.`, `, the character at index ${key} of the string.`))
    }
    const isMissing = value?.type === 'primitive' && value.value === undefined
    // `word[word.length]`: one place past the last character
    const letters = target?.type === 'string' ? readText(target.text) : undefined
    if (isShown && isMissing && letters !== undefined && key !== null && /^\d+$/.test(key)) {
        note.sentence = letters.length === 0 ? `${isUndefined}: ${ofText} is empty.`
            : `${isUndefined}: ${ofText} has no character at ${say('place', 'index')} ${key}.${sayPlaces(letters.length, 'character')}`
    }
    // `list[-1]`: other languages count from the end this way, JavaScript does not.
    const isBefore = isMissing && key !== null && /^-\d+$/.test(key) && (target?.type === 'array' || target?.type === 'string')
    if (isBefore) {
        const holder = src(expression.object)
        const advice = expression.property.type !== 'UnaryExpression' ? '' : holder.length <= MAX_QUOTE / 2 ? say(` To count from the end, write ${holder}.at(${key}).`, ` To count from the end, use ${holder}.at(${key}).`) : ` To count from the end, use .at(${key}).`
        const holds = target.type === 'array' ? 'the array' : aText
        note.sentence = say(`${text} is undefined: places start at 0, so ${holds} has no place ${key}.${advice}`, `${isUndefined}: indexes start at 0 and do not count back, so ${holds} has no index ${key}.${advice}`)
    } else if (target?.type === 'string' && isMissing && key !== null && !/^\d+$/.test(key)) {
        const hint = warnOfJsonText(target.text, key, src(expression.object)) || suggestKey(memory, { type: 'primitive', value: '' }, key)
        note.sentence = say(`${text} is undefined: a text has no ${key}.${hint}`, `${isUndefined}: a string has no property ${key}.${hint}`)
    }
    if ((target?.type === 'number' || target?.type === 'boolean') && isMissing && key !== null) {
        note.sentence = say(`${text} is undefined: ${target.text} is ${TYPE_WORDS[target.type]}, and has no ${key}.`, `${isUndefined}: ${target.text} is ${TYPE_WORDS[target.type]} primitive, with no property ${key}.`)
    }
    // `user.name` where user is a promise: the property is on the value in it.
    if (target?.type === 'promise' && isMissing && key !== null) {
        note.sentence = `${isUndefined}: ${warnOfPromise(tools, moment, expression.object)}`
    }
    // `Math.pi`: an object of JavaScript's own, read under a name it does not have.
    const missed = !target && isMissing && key !== null && expression.object.type === 'Identifier' ? suggestBuiltinKey(memory, expression.object.name, key) : undefined
    if (missed !== undefined) note.sentence = `${isUndefined}: ${src(expression.object)} has no ${say('', 'property ')}${key}.${missed}`
    if (target?.ref === undefined || key === null) return
    const row = findRow(memory, target.ref, key)
    const held = heap[target.ref]
    if (row && held?.type === 'array' && isHole(held.elements[Number(key)])) {
        note.sentence = say(`${text} is undefined: place ${key} of the array is empty.`, `${isUndefined}: index ${key} of the array is an empty slot.`)
    } else if (row) {
        note.flights.push({ kind: 'read', ...show(value, memory), from: row, to: { layerId: frame.id, place: 'code', range: node.range } })
    } else if (isMissing && !isBefore && (target.type === 'object' || target.type === 'array')) {
        // A name that is one or two letters off a name the object does have is most likely a typing mistake.
        // A key that comes from a value is data, not a name someone typed: it is said in quotes
        // ("the object has no the" reads badly), and no other name is offered for it.
        const hidden = warnOfOtherKey(heap[target.ref], key, src(expression.object))
        const length = held?.type === 'array' ? held.elements.length : 0
        const property = say('', 'property ')
        note.sentence = hidden ? `${isUndefined}: ${hidden}` : target.type === 'array' && /^\d+$/.test(key)
            ? length === 0 ? `${isUndefined}: the array is empty.` : `${isUndefined}: the array has no ${say(`item ${key}`, `element at index ${key}`)}.${sayPlaces(length, 'item')}`
            : hasValueKey(expression) ? `${isUndefined}: the ${target.type} has no property named ${JSON.stringify(key)}.`
                : `${isUndefined}: the ${target.type} has no ${property}${key}.${warnOfNamedKey(tools, moment, expression, target.ref) || suggestKey(memory, { type: 'reference', ref: target.ref }, key)}`
    }
}

// How many rows a shorter `length` may cut off and still show them leaving.
const MAX_CUT_ROWS = 6

const describeResize = (change: ExecStep['memoryChange'], moment: Moment): string => {
    const { heap, before } = moment
    if (change.type !== 'write_property') return ''
    const old = before?.memorySnapshot.heap[change.ref]
    const array = heap[change.ref]
    if (old?.type !== 'array' || array?.type !== 'array') return ''
    const was = old.elements.length
    const now = array.elements.length
    if (change.property === 'length') {
        const isOne = now - was === 1
        if (now > was) return say(` The array gets longer: ${namePlaces(was, now - 1)} ${isOne ? 'is' : 'are'} empty.`, ` The array grows: ${namePlaces(was, now - 1)} ${isOne ? 'is an empty slot' : 'are empty slots'}.`)
        if (now < was) {
            // the rows that are cut off stay on the stage for this one step
            if (was - now <= MAX_CUT_ROWS) moment.note.taken = { ref: change.ref, index: now, values: old.elements.slice(now) }
            return now === 0 ? say(' The array loses all its items.', ' The array is truncated to no elements.')
                : say(` The array is cut: it keeps its first ${now === 1 ? 'item' : `${now} items`}.`, ` The array is truncated to its first ${now === 1 ? 'element' : `${now} elements`}.`)
        }
        return ''
    }
    const index = Number(change.property)
    if (!Number.isInteger(index) || index <= was) return ''
    const isOne = index - was === 1
    return say(` Nothing was put in ${namePlaces(was, index - 1)}: ${isOne ? 'it stays' : 'they stay'} empty.`, ` ${namePlaces(was, index - 1)} ${isOne ? 'is left as an empty slot' : 'are left as empty slots'}.`.replace(/^ ./, letter => letter.toUpperCase()))
}

// The methods of an array that call a function for each item, and call it for no empty place.
const SKIPS_EMPTY = ['forEach', 'map', 'filter', 'reduce', 'reduceRight', 'some', 'every', 'flatMap']

// A note for a call like `list.forEach(…)` on an array with empty places: the method passes
// over them. '' for any other call.
// The call of a built-in that has just given its answer, as a hint about that answer needs it.
const readAnswer = ({ src }: Tools, { step, frame, value, heap, node }: Moment, call: ESTree.CallExpression): NativeAnswer => {
    const holder = call.callee.type === 'MemberExpression' ? frame.subs.get(rangeKey((call.callee.object as RangedNode).range)) : undefined
    const first = call.arguments[0] as ESTree.Node | undefined
    const sub = first && frame.subs.get(rangeKey((first as RangedNode).range))
    const given = first && (sub?.text ?? (first.type === 'Literal' ? src(first) : undefined))
    // -2 is written as a minus before a number
    const isPlain = (part: ESTree.Node) => part.type === 'Literal' || (part.type === 'UnaryExpression' && part.operator === '-' && part.argument.type === 'Literal')
    const givens = call.arguments.map(part => frame.subs.get(rangeKey((part as RangedNode).range))?.text ?? (isPlain(part) ? src(part) : undefined))
    return { name: step.nativeCall as string, call, holder, given, givenList: sub?.type === 'array', givens, value, heap, isAlone: isOnItsOwn(frame, node.range) }
}

const describeSkipped = (expression: ESTree.Node, { frame, heap }: Moment): string => {
    if (expression.type !== 'CallExpression' || expression.callee.type !== 'MemberExpression') return ''
    const { object, property, computed } = expression.callee
    if (computed || property.type !== 'Identifier' || !SKIPS_EMPTY.includes(property.name)) return ''
    const target = frame.subs.get(rangeKey((object as RangedNode).range))
    const array = target?.ref !== undefined ? heap[target.ref] : undefined
    if (array?.type !== 'array' || !array.elements.some(isHole)) return ''
    return say(' It passed over the empty places.', ' It skipped the empty slots.')
}

// " That counts as true.": a value that is no true or false, in a test.
const sayCounts = (isYes: boolean) => say(` That counts as ${isYes}.`, ` That is ${isYes ? 'truthy' : 'falsy'}.`)

// The test of an if or of a `? :` has its value: the code picks its way. The side it passes
// over is noted, and the sentence says where the code goes on.
const readChoice = (tools: Tools, moment: Moment) => {
    const { tests, src, code } = tools
    const { step, frame, value, note } = moment
    const choice = tests.get(step.node as ESTree.Node)
    if (!choice || !value || step.bubbleUp === 'throw') return
    const isYes = isTaken(value)
    const isPlain = value.type === 'primitive' && typeof value.value === 'boolean'
    const passed = (isYes ? choice.alternate : choice.consequent) as RangedNode | null | undefined
    const answer = choice.type === 'IfStatement' ? { range: (choice.test as RangedNode).range, isYes } : undefined
    frame.choices = [...(frame.choices ?? []).filter(item => item.node !== choice), { node: choice, skipped: passed?.range ?? null, isOver: false, ...(answer ? { answer } : null) }]
    const counts = isPlain ? '' : warnOfCounting(choice.test, value, moment.heap, src) || sayCounts(isYes)
    if (choice.type === 'ConditionalExpression') {
        // The stage marks the part the ? picks: the sentence says which one, not its code. A
        // value written as it is, like "cozy", is no code: it is said.
        const picked = isYes ? choice.consequent : choice.alternate
        if (picked.type === 'Literal' && src(picked).length <= MAX_QUOTE / 2) note.sentence += say(`${counts} The ? picks ${src(picked)}.`, `${counts} So the conditional evaluates to ${src(picked)}.`)
        else note.sentence += isYes ? say(`${counts} The ? picks the first choice, after the ?.`, `${counts} So the conditional evaluates the expression after the ?.`)
            : say(`${counts} The ? picks the second choice, after the :.`, `${counts} So the conditional evaluates the expression after the :.`)
    } else if (isYes) {
        const isElseIf = /\belse\s*$/.test(code.slice(0, (choice as RangedNode).range[0]))
        note.sentence += say(`${counts} Run the code inside the ${isElseIf ? 'else if' : 'if'}.`, `${counts} The ${isElseIf ? 'else if' : 'if'} block runs.`)
    } else {
        note.sentence += `${counts} ${choice.alternate?.type === 'IfStatement' ? 'Skip to the else if' : choice.alternate ? say('Skip to the else', 'The else block runs') : say('Skip the code inside the if', 'The if block is skipped')}.`
    }
}

// The left side of `&&`, `||` or `??` has its value. When that value decides the answer,
// JavaScript does not look at the right side: it is passed over. The sentence says which way it goes.
const readLeftSide = (tools: Tools, moment: Moment) => {
    const { step, frame, value, note } = moment
    const logic = tools.deciders.lefts.get(step.node as ESTree.Node)
    if (!logic || !value || step.bubbleUp === 'throw') return
    const isYes = isTaken(value)
    const isEmpty = value.type === 'primitive' && (value.value === null || value.value === undefined)
    const isDecided = logic.operator === '&&' ? !isYes : logic.operator === '||' ? isYes : !isEmpty
    const does = isDecided ? say('skips the right side', 'short-circuits') : say('goes on to the right side', 'evaluates the right operand')
    if (isDecided) frame.choices = [...(frame.choices ?? []), { node: logic, skipped: (logic.right as RangedNode).range, isOver: false }]
    const isPlain = value.type === 'primitive' && typeof value.value === 'boolean'
    // "Yes, so it is true." comes before: a second "so" would stutter
    const lead = note.sentence.includes(', so ') ? 'Then' : 'So'
    if (logic.operator === '??') note.sentence += say(isDecided ? ` That is a value, so the ?? ${does}.` : ` That is no value, so the ?? ${does}.`, isDecided ? ` That is not nullish, so ?? ${does}.` : ` That is nullish, so ?? ${does}.`)
    else note.sentence += isPlain ? say(` ${lead} the ${logic.operator} ${does}.`, ` ${lead} ${logic.operator} ${does}.`)
        : say(` That counts as ${isYes}, so the ${logic.operator} ${does}.`, ` That is ${isYes ? 'truthy' : 'falsy'}, so ${logic.operator} ${does}.`)
}

// The value after a `case` is read: the switch compares it with its own value. A case that
// does not match is passed over. The sentence says whether it matches, and what runs if none does.
const readCase = (tools: Tools, moment: Moment) => {
    const { step, frame, node, value, note } = moment
    const found = tools.deciders.cases.get(step.node as ESTree.Node)
    const asked = found && frame.subs.get(rangeKey((found.statement.discriminant as RangedNode).range))
    if (!found || !asked || !value || step.bubbleUp === 'throw') return
    const shown = tools.show(value, moment.memory)
    const isMatch = shown.type === asked.type && shown.text === asked.text && shown.ref === asked.ref && shown.text !== 'NaN'
    // The value of the case stays as written: the code of a switch is not an equation to solve.
    frame.subs.delete(rangeKey(node.range))
    if (isMatch) {
        note.sentence = say(`${asked.text} is ${moment.valueText}: this case matches. The code runs from here.`, `${asked.text} === ${moment.valueText}: this case matches, so execution starts here.`)
        return
    }
    frame.choices = [...(frame.choices ?? []), { node: found.statement, skipped: (found.case as RangedNode).range, isOver: false }]
    const tested = found.statement.cases.filter(part => part.test)
    const isLast = tested[tested.length - 1] === found.case
    const hasDefault = found.statement.cases.some(part => !part.test)
    // `case "3"` for the number 3: the same to the eye, but a case must match in type too.
    const isNear = (shown.type === 'number' && asked.type === 'string') || (shown.type === 'string' && asked.type === 'number')
    const [one, other] = [asked.text, shown.text].map(text => text.replace(/^(["'`])(.*)\1$/s, '$2'))
    const why = isNear && one === other ? say(`: ${TYPE_WORDS[asked.type]} never matches ${TYPE_WORDS[shown.type]}`, ': switch compares with ===, so the types must match too') : ''
    const next = !isLast ? say('Try the next case.', 'Test the next case.') : hasDefault ? say('No case matches, so default runs.', 'No case matches, so execution jumps to default.')
        : say('No case matches, so the switch does nothing.', 'No case matches and there is no default.')
    note.sentence = `${asked.text} ${say('is not', '!==')} ${moment.valueText}${why}. ${next}`
}

// From this many letters on, a sentence gets no more explanation added.
const LONG_SENTENCE = 80

// The one expression of an arrow function without { } has its value: that is the answer of
// the call, as if a return had given it back. Not when it is undefined: then there is no
// answer to show, as after a function that ends without a return.
const readShortAnswer = (tools: Tools, moment: Moment) => {
    const { step, frame, node, memory, value, note } = moment
    if (!tools.deciders.shorts.has(step.node as ESTree.Node) || step.bubbleUp || !value || frame.id === 0) return
    if (value.type === 'primitive' && value.value === undefined) return
    frame.status = 'returning'
    frame.result = moment.valueText
    frame.resultShown = tools.show(value, memory)
    tools.noteType(frame.resultShown.type)
    frame.resultRange = node.range
    // After a long sentence only the fact is said: a phone shows two lines.
    // The sentence of a timer says it already.
    if (!note.sentence.includes(ARROW_GIVES)) {
        note.sentence += note.sentence.length > LONG_SENTENCE ? say(' The arrow function gives that back.', ' The arrow function returns it.')
            : say(' No { }, so the arrow function gives that back.', ' An expression body, so the arrow function returns it.')
    }
    note.flights.push({
        kind: 'answer',
        ...frame.resultShown,
        from: { layerId: frame.id, place: 'code', range: node.range },
        to: { layerId: frame.id, place: 'result' },
    })
}

// The test of a loop has its value: the next round starts, or the loop ends. The sentence
// counts the rounds.
const readLoopTest = (tools: Tools, moment: Moment) => {
    const { step, frame, value, note } = moment
    const loop = tools.heads.get(step.node as ESTree.Node)
    const isTest = loop && (loop.type === 'ForStatement' || loop.type === 'WhileStatement' || loop.type === 'DoWhileStatement') && loop.test === (step.node as ESTree.Node)
    const entry = [...(frame.loops ?? [])].reverse().find(item => item.node === loop)
    if (!isTest || !entry || !value || step.bubbleUp === 'throw') return
    const isYes = isTaken(value)
    const counts = value.type === 'primitive' && typeof value.value === 'boolean' ? '' : warnOfCounting(step.node as ESTree.Node, value, moment.heap, tools.src) || sayCounts(isYes)
    if (isYes) {
        entry.rounds++
        forgetTraces(frame, (entry.node as RangedNode).range)
        note.sentence += `${counts} ${say('Round', 'Iteration')} ${entry.rounds}${ofLoop(tools, loop)} starts.`
    } else {
        const named = nameLoop(tools, loop).replace('t', 'T')
        const rounds = entry.rounds === 1 ? say('round', 'iteration') : say('rounds', 'iterations')
        note.sentence += `${counts} ${entry.rounds === 0 ? say(`${named} never runs`, `${named} body never runs`) : say(`${named} ends after ${entry.rounds} ${rounds}`, `${named} exits after ${entry.rounds} ${rounds}`)}.`
    }
}

// A part of the line has its value: the value takes its place in the code.
export const readEvaluated: Reader = (tools, moment) => {
    const { frame, node } = moment
    // A `? :` or a `&&` has its answer: nothing of it is left to pass over.
    if ((node.type === 'ConditionalExpression' || node.type === 'LogicalExpression') && frame.choices) frame.choices = frame.choices.filter(choice => choice.node !== (moment.step.node as ESTree.Node))
    // A name or a property is read in one step, so the head of a loop can start here.
    goToHead(tools, moment)
    // The map or the filter this card waited for is done: its new array is in memory now. The
    // stage showed it under that number all along.
    if (frame.building && moment.step.nativeCall) {
        const change = moment.step.memoryChange
        if (change.type === 'create_heap_object') tools.built.set(frame.building.start, change.ref)
        frame.building = undefined
    }
    readValue(tools, moment)
    // The list a for...of or for...in loop goes through: the loop holds it until it is over.
    if (moment.value?.type === 'reference' && frame.loops) {
        const loop = frame.loops.find(item => (item.node.type === 'ForOfStatement' || item.node.type === 'ForInStatement') && (item.node.right as ESTree.Node) === (moment.step.node as ESTree.Node))
        if (loop) loop.source = moment.value.ref
    }
    readLeftSide(tools, moment)
    readCase(tools, moment)
    readChoice(tools, moment)
    readLoopTest(tools, moment)
    readShortAnswer(tools, moment)
}

// `user.name = "Bo"` has written its value: what the property holds now. Says when the
// property is new, when the value is a link that another name holds too, and who else leads
// to the object that changed.
const describePropertyWrite = (tools: Tools, moment: Moment, left: ESTree.MemberExpression) => {
    const { src } = tools
    const { step, before, memory, heap, value } = moment
    const change = step.memoryChange
    if (change.type !== 'write_property') return ''
    const path = src(left)
    const same = describeSameLink(value, memory, path)
    const was = before?.memorySnapshot.heap[change.ref]
    const isNew = !!was && was.type === 'object' && !was.kind && left.object.type !== 'Super'
        && !Object.prototype.hasOwnProperty.call(was.properties, String(change.property))
    // `counts[word] = 1`: the sentence names the place the key leads to this time.
    const isByValue = hasValueKey(left) && src(left.object).length <= MAX_QUOTE / 2
    const name = isByValue && !/^\d+$/.test(String(change.property)) ? JSON.stringify(String(change.property)) : keyLabel(String(change.property))
    const holder = left.object.type === 'Super' ? path : sayHolder(left.object, moment.frame, src)
    const place = isByValue ? `${holder}${sayPlace(String(change.property))}` : path.startsWith(src(left.object)) ? `${holder}${path.slice(src(left.object).length)}` : path
    const holds = isNew
        ? say(`${src(left.object)} gets a new property, ${name}: ${same ?? `it holds ${formatHeld(value, heap)}`}.`, `${src(left.object)} gets a new property, ${name}: ${same ?? `it is assigned ${formatHeld(value, heap)}`}.`)
        : say(`${place} now holds ${same ?? formatHeld(value, heap)}.`, `${place} is assigned ${same ?? formatHeld(value, heap)}.`)
    const shared = left.object.type === 'Super' ? '' : describeSharedChange(change.ref, memory, left.object, src)
    // `scores["ana"] = 1` on a map: a plain property, which get, has and size do not see.
    const kept = heap[change.ref]
    const isMap = kept?.type === 'object' && (kept.kind === 'map' || kept.kind === 'weakmap') && typeof change.property === 'string' && !isSpecialKey(change.property)
    const written = `${src(left.object)}.set(${left.computed ? src(left.property) : JSON.stringify(String(change.property))}, ${src(moment.node.type === 'AssignmentExpression' ? (moment.node as ESTree.AssignmentExpression).right : left)})`
    const fix = written.length <= 2 * MAX_QUOTE / 3 ? say(` Write ${written}.`, ` Use ${written}.`) : say(' Use set.', ' Use set().')
    const asMap = isMap ? say(` Careful: this makes a plain property, not a key of the map.${fix}`, ` Careful: this sets an ordinary property, not a map entry.${fix}`) : ''
    return `${holds}${same ? say(' Nothing is copied.', ' Only the reference is copied.') : ''}${shared}${asMap}`
}

// `text.split("").reverse().join("")`: each call of a chain works on what the call before it
// gave. A short array of plain values is written out, as it was before this step: "array.join"
// tells less than `["l", "e"].join`. undefined for every other value.
const sayChainLink = ({ node, heap, before }: Moment, sub: Sub): string | undefined => {
    const call = node as ESTree.Node
    const holder = call.type === 'CallExpression' && call.callee.type === 'MemberExpression' ? call.callee.object : undefined
    if (holder?.type !== 'CallExpression' || sub.ref === undefined || rangeKey(sub.range) !== rangeKey((holder as RangedNode).range)) return undefined
    const then = before?.memorySnapshot.heap ?? heap
    const array = then[sub.ref]
    if (array?.type !== 'array' || !array.elements.every(item => item.type === 'primitive')) return undefined
    const text = formatSaid({ type: 'reference', ref: sub.ref }, then)
    return text.length <= MAX_QUOTE / 2 ? text : undefined
}

// Whether a call written with its values holds code of a function, like `list.map((n) => n * 2)`:
// the stage shows that code, a sentence does not read it out.
const hasFunctionCode = (written: string) => /=>|\bfunction\b/.test(written)

// A call as a sentence names it: as written, with the values it has by now, when that is short
// and holds no code of a function. Else by the name of what it calls: "the call to map".
const sayCall = (written: string, expression: ESTree.Node): string => {
    // a tagged template is a call without ( ): its text with the values in it reads as code
    if (written.length <= MAX_QUOTE && !hasFunctionCode(written) && expression.type !== 'TaggedTemplateExpression') return written
    const callee = expression.type === 'CallExpression' || expression.type === 'NewExpression' ? expression.callee
        : expression.type === 'TaggedTemplateExpression' ? expression.tag : expression.type === 'MemberExpression' ? expression : undefined
    const name = callee?.type === 'Identifier' ? callee.name
        : callee?.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier' ? callee.property.name : undefined
    if (expression.type === 'MemberExpression') return name ? say(`the property ${name}`, `the property ${name}`) : say('the property', 'the property')
    if (!name) return say('the call', 'the call')
    return expression.type === 'NewExpression' ? say(`the new ${name}`, `the new ${name}() expression`) : say(`the call to ${name}`, `the ${name}() call`)
}

// "Back in fib(3)" for a beginner, the global scope by its name in the words of JavaScript.
const sayBack = (frame: FrameState) => say(`Back in ${nameOf(frame)}`, frame.id === 0 ? 'Back in the global scope' : `Back in ${frame.title}`)

// Where a variable of another card lives: "fib(2)'s memory", or "the scope of fib(2)".
const sayMemoryOf = (frame: FrameState) => say(`${nameOf(frame)}'s memory`, frame.id === 0 ? 'the global scope' : `the scope of ${frame.title}`)

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

const readValue: Reader = (tools, moment) => {
    const { code, members, src, show, setSub, findOwner, keptPlace } = tools
    const { reading, frames, step, frame, node, memory, heap, value, note } = moment
    const expression = node as ESTree.Expression
    if (expression.type === 'YieldExpression') {
        readYielded(tools, moment)
        return
    }
    if (expression.type === 'AwaitExpression') {
        readAwaited(tools, moment)
        return
    }
    const member = members.get(step.node as ESTree.Node)
    const bare = frame.endedBare
    frame.endedBare = undefined
    // A getter ran for this read, or a setter for this write.
    const gotten = step.accessor?.kind === 'get' && expression.type === 'MemberExpression'
    const wasSet = step.accessor?.kind === 'set' && (expression.type === 'AssignmentExpression' || expression.type === 'UpdateExpression')
    // A call already shows its answer, put there when its layer closed.
    const isCall = expression.type === 'CallExpression' || expression.type === 'TaggedTemplateExpression'
    if (isCall || gotten) frame.subs.delete(rangeKey(node.range))
    // The code with the values it has by now. Only said, so a step nobody looks at does not need it.
    const before = moment.isShown ? renderInWords(code, node.range, frame.subs.values(), sub => sayChainLink(moment, sub)) : ''
    const isFunction = isFunctionValue(value, heap)
    const builtIn = isBuiltin(value, heap)
    const isPrint = step.nativeCall?.startsWith('console.')
    // alert, prompt or confirm: a box of the browser
    const box = step.nativeCall ? step.consoleAdded?.find(entry => entry.type === 'dialog') : undefined
    const dialog = box ? readDialog(box) : null

    // A built-in that changed an object, like `list.push(4)` or `ages.set("Ana", 9)`.
    const isChanger = !!step.nativeCall && isCall && (step.memoryChange.type === 'write_property' || step.memoryChange.type === 'delete_property' || CHANGES_ARRAY.includes(step.nativeCall))

    // Plain values stay as written. An assignment stays too: only its right side turns into a value.
    // console.log(…) stays too: what it prints goes to the screen, not into the code.
    // So do `count++`, `delete user.age` and `list.push(4)` on a line of their own: nothing uses their value.
    const staysAsCode = expression.type === 'Literal' || expression.type === 'AssignmentExpression' || isPrint || dialog?.[1] === 'alert'
        || ((expression.type === 'UpdateExpression' || (expression.type === 'UnaryExpression' && expression.operator === 'delete')) && isOnItsOwn(frame, node.range))
        || (isChanger && isOnItsOwn(frame, node.range))
    if (!staysAsCode && ((!isFunction && !builtIn) || isCall || expression.type === 'NewExpression')) {
        setSub(frame, node.range, show(value, memory))
    } else if ((isFunction || builtIn) && !staysAsCode) {
        (frame.functions ??= new Set()).add(rangeKey(node.range))
    }

    // What `this` is in a constructor or a method, when there is something to say about it.
    const thisWords = expression.type === 'ThisExpression' && !isGlobalObject(value, heap) && value?.type === 'reference'
        ? describeThis(frame, frames[frames.length - 2], moment.valueText)
        : undefined

    if (dialog) {
        note.sentence = describeDialog(dialog[1], dialog[0], dialog[2])
    } else if (isPrint) {
        const entry = step.consoleAdded?.[step.consoleAdded.length - 1]
        const printed = entry ? formatPrint(entry.values, heap) : ''
        // The whole line is on the screen: the sentence says how a long one starts.
        const line = printed.length <= 2 * MAX_QUOTE ? printed : `${printed.slice(0, MAX_QUOTE).trimEnd()}…`
        const length = printed.length.toLocaleString('en-US')
        note.sentence = describePrint(step.nativeCall as string, line, entry?.type === 'table')
            ?? (line ? say(`Print ${line} on the screen${line === printed ? '' : `, ${length} letters in all`}.`, `${step.nativeCall} writes ${line} to the console${line === printed ? '' : `, ${length} characters in all`}.`)
                : say('Print an empty line on the screen.', 'An empty line is printed to the console.'))
    } else if (step.nativeCall) {
        // `new Error("no")`: said like any other object that is made
        const made = step.memoryChange.type === 'create_heap_object' && value?.type === 'reference' ? heap[value.ref] : undefined
        const isError = made?.type === 'object' && errorName(made, heap) !== undefined
        if (isError) note.sentence = say(`A new error object is made: ${moment.valueText}.`, `An error object is created on the heap: ${moment.valueText}.`)
        else if (!readNative(tools, moment, before)) {
            // forEach with an async function: it starts each call and goes on, it does not wait.
            const given = expression.type === 'CallExpression' ? expression.arguments[0] as ESTree.Node | undefined : undefined
            const isAsyncEach = step.nativeCall === 'Array.prototype.forEach' && (given?.type === 'ArrowFunctionExpression' || given?.type === 'FunctionExpression') && given.async
            const said = isAsyncEach ? say('forEach is done. Careful: it did not wait for the async functions. Each one goes on later. To wait for each, use for...of with await.', 'forEach returns undefined. Careful: it does not await the async callbacks: each settles later. To await each, use for...of with await.')
                : describeNative(step.nativeCall, before, moment.valueText)
            // A plain "… is …" can say why the answer is not what the code seems to ask for.
            const hint = said === null && expression.type === 'CallExpression' ? explainNative(readAnswer(tools, moment, expression), () => moment.valueText) : ''
            if (said !== null || expression.type !== 'CallExpression' || !readArrayChange(tools, moment, expression, before, isOnItsOwn(frame, node.range), hint)) {
                note.sentence = said ?? describeItemsAnswer(step.nativeCall, value, moment.valueText, heap) ?? describeAnswer(expression, before, moment.valueText, src)
                if (hint) note.sentence = note.sentence.replace(/\.$/, hint)
            }
        }
        note.sentence += describeSkipped(expression, moment)
        // A built-in like push changed an object that another name leads to as well.
        const changed = step.memoryChange
        const callee = expression.type === 'CallExpression' ? expression.callee : undefined
        if (changed.type === 'write_property' && callee?.type === 'MemberExpression' && callee.object.type !== 'Super') {
            note.sentence += describeSharedChange(changed.ref, memory, callee.object, src)
        }
    } else if (expression.type === 'ChainExpression') {
        // The only step of a `?.` chain as a whole: it stopped early.
        note.sentence = describeChainStop(tools, moment, expression)
    } else if (isGlobalObject(value, heap) && (expression.type === 'ThisExpression' || expression.type === 'Identifier')) {
        // `this` with no object to work on, or globalThis by its name.
        if (expression.type !== 'ThisExpression') {
            note.sentence = say(`${src(expression)} is the global object: its properties are the names all the code knows, like console, and the variables the main program makes with var.`, `${src(expression)} is the global object: its properties are global bindings, like console and every top-level var.`)
        } else {
            // An arrow function's header ends in =>.
            const isArrow = frame.headerRange !== null && /=>\s*$/.test(code.slice(frame.headerRange[0], frame.headerRange[1] + 1))
            const why = frame.id === 0 ? say('the main program works on no object', 'top-level code has no receiver')
                : isArrow ? say('an arrow function uses the this of the code around it, and that code works on no object', 'an arrow function takes this from its enclosing scope, which has no receiver')
                    : say(`${nameOf(frame)} was called on its own, not as a method of an object`, `${nameOf(frame)} was called as a plain function, not as a method`)
            note.sentence = say(`this is the global object here, globalThis: ${why}.`, `this is globalThis here: ${why}.`)
            // A function with a capital letter that writes to `this` is meant to build an object.
            const name = frame.title.replace(/\(.*$/s, '')
            const builds = /^[A-Z]/.test(name) && /^\s*\.\s*[\w$]+\s*=(?!=)/.test(code.slice(node.range[1]))
            if (frame.id !== 0 && !isArrow && builds && !frame.missedNew) {
                frame.missedNew = true
                const fix = frame.title.length > MAX_QUOTE / 2 ? '' : say(` Write new ${frame.title}.`, ` Use new ${frame.title}.`)
                note.sentence = say(`Careful: ${name} was called without new, so this is not a new object.${fix}`, `Careful: ${name} was called without new, so this is no new instance.${fix}`)
            }
        }
    } else if (builtIn) {
        const what = isFunction ? say('a function built into JavaScript', 'a built-in function') : say('built into JavaScript', 'a built-in object')
        note.sentence = `${src(expression)} is ${what}.${isFunction ? warnOfNoCall(tools, moment) : ''}`
    } else if (expression.type === 'ClassExpression') {
        note.sentence = say('The class is ready.', 'The class expression evaluates to a class.')
    } else if (expression.type === 'Identifier') {
        const scopes = step.memorySnapshot.scopes
        const scopeIndex = step.lookup ? step.lookup.scopeIndex : findScopeIndexOf(scopes, expression.name)
        const scopeId = step.lookup ? step.lookup.scopeId : scopes[scopeIndex]?.id
        const ownerId = findOwner(frames, step, scopeIndex, scopeId)
        const owner = frames.find(item => item.id === ownerId)
        let where = owner && owner !== frame ? `, found in ${sayMemoryOf(owner)}` : ''
        if (scopeIndex < 0 && ownerId !== undefined) where = `, found in ${keptPlace(ownerId, reading)}`
        if (ownerId !== undefined && !isFunction) {
            note.flights.push({
                kind: 'read',
                ...show(value, memory),
                from: { layerId: ownerId, place: 'memory', name: expression.name, scope: scopeId },
                to: { layerId: frame.id, place: 'code', range: node.range },
            })
        }
        if (moment.isShown) {
            const kind = isClassValue(value, heap) ? 'class' : 'function'
            // `n * n`: the line has read this name already, and its value is the same.
            const shown = show(value, memory).text
            const isAgain = [...frame.subs.values()].some(sub => rangeKey(sub.range) !== rangeKey(node.range) && !!frame.root && isInside(sub.range, frame.root.range)
                && code.slice(...sub.range) === expression.name && sub.text === shown)
            note.sentence = isFunction
                ? `${say(`${expression.name} is a ${kind}${where || ' in memory'}`, `${expression.name} refers to a ${kind}${where}`)}.${kind === 'function' ? warnOfNoCall(tools, moment) : ''}`
                : isAgain ? say(`${expression.name} is ${formatHeld(value, heap)} here too.`, `${expression.name} still evaluates to ${formatHeld(value, heap)}.`)
                    : say(`${expression.name} is ${formatHeld(value, heap)}${where}.`, `${expression.name} evaluates to ${formatHeld(value, heap)}${where}.`)
        }
    } else if (expression.type === 'Literal') {
        note.sentence = say(`It is ${moment.valueText}.`, `The literal evaluates to ${moment.valueText}.`)
    } else if (expression.type === 'BinaryExpression' && !moment.isShown) {
        // only said: a step nobody looks at needs no words
    } else if (expression.type === 'BinaryExpression') {
        const left = renderInWords(code, (expression.left as RangedNode).range, frame.subs.values())
        const right = renderInWords(code, (expression.right as RangedNode).range, frame.subs.values())
        const sides: [Side, Side] = [sideOf(frame, expression.left), sideOf(frame, expression.right)]
        const reason = expression.left.type === 'PrivateIdentifier' ? '' : warnOfPromiseSide(tools, moment, expression.operator, expression.left, expression.right)
        const inner = expression.left.type === 'BinaryExpression' && code.slice(node.range[0], (expression.left as RangedNode).range[0]).trim() === '' ? sideOf(frame, expression.left.right) : undefined
        const why = reason || explainComparison(expression, sides, [left, right], src) || explainJoinOrder(expression, sides, inner, left, src)
        note.sentence = describeBinary(expression.operator, left, right, moment.valueText, sides, why) + warnOfDropped(tools, moment, expression, left)
        // Two texts joined into a long one: each side is said short, and the answer by its length.
        const joined = value?.type === 'primitive' && typeof value.value === 'string' ? value.value : undefined
        if (expression.operator === '+' && joined !== undefined && joined.length > MAX_QUOTE && !reason && sides.every(side => side?.type === 'string' || side?.type === 'number')) {
            const short = (part: ESTree.Node, text: string, side: string) => text.length <= MAX_QUOTE / 2 ? text : src(part).length <= MAX_QUOTE / 2 ? src(part) : say(`the ${side} side`, `the ${side} operand`)
            const sides = `${short(expression.left, left, 'left')} + ${short(expression.right, right, 'right')}`
            const length = joined.length.toLocaleString('en-US')
            note.sentence = say(`${sides} joins the two: a text of ${length} letters.`, `${sides} concatenates the strings: ${length} characters.`)
        }
    } else if (isCall && bare !== undefined && value?.type === 'primitive' && value.value === undefined) {
        // The function has no return. Where the line needs the answer, that is most likely a mistake.
        const call = sayCall(before, expression)
        const named = /^the /.test(call) ? capitalize(call) : call
        const gives = say(`${named} gives undefined`, `${named} returns undefined`)
        note.sentence = isOnItsOwn(frame, node.range)
            ? say(`Back in ${nameOf(frame)}: ${call} is done. It gives nothing back.`, `${sayBack(frame)}: ${call} returned without a return value.`)
            : bare.missedNew ? say(`${gives}: without new, no object is made.`, `${gives}: without new, no instance is created.`)
                : bare.returns === 'inner' ? say(`${gives}: the return inside belongs to the inner function, not to ${bare.name}.`, `${gives}: that return belongs to the inner function, not to ${bare.name}.`)
                    : bare.returns === 'empty' ? say(`${gives}: ${bare.name} stopped at a return with no value.`, `${gives}: ${bare.name} hit a bare return.`)
                        : bare.returns === 'own' ? say(`${gives}: ${bare.name} ended without running a return.`, `${gives}: ${bare.name} finished without reaching a return.`)
                        : say(`${gives}, because ${bare.name} has no return.`, `${gives}: ${bare.name} has no return statement.`)
    } else if (expression.type === 'CallExpression' && expression.callee.type === 'Super') {
        // super(...) on a line of its own gives no answer the line uses: it filled the new object.
        const call = sayCall(before, expression)
        note.sentence = say(`Back in ${nameOf(frame)}: ${call} is done. From here on, this is the new object: ${moment.valueText}.`, `${sayBack(frame)}: ${call} has run, so this is now initialized: ${moment.valueText}.`)
    } else if (isCall || gotten) {
        const call = sayCall(before, expression)
        note.sentence = say(`Back in ${nameOf(frame)}: ${call} is replaced by its answer, ${moment.valueText}.`,
            gotten ? `${sayBack(frame)}: ${call} evaluates to what its getter returned, ${moment.valueText}.` : `${sayBack(frame)}: ${call} evaluates to its return value, ${moment.valueText}.`)
    } else if (wasSet) {
        // the property the setter was for, not the whole line
        const target = expression.type === 'AssignmentExpression' ? expression.left : expression.type === 'UpdateExpression' ? expression.argument : expression
        const written = src(target).length <= MAX_QUOTE / 2 ? src(target) : 'the property'
        note.sentence = say(`Back in ${nameOf(frame)}: the setter ${step.accessor?.name} did the work of changing ${written}.`, `${sayBack(frame)}: the setter ${step.accessor?.name} has handled the assignment to ${written}.`)
    } else if (readChange(tools, moment)) {
        // the sentence and the flight are noted
    } else if (member) {
        note.sentence = say(`${member.name} is a ${MEMBER_WORDS[member.kind]}: ${MEMBER_MEANINGS[member.kind]}.`, `${member.name} is defined as a ${MEMBER_WORDS[member.kind]} on the object.`)
    } else if (expression.type === 'AssignmentExpression' && expression.left.type === 'MemberExpression' && step.memoryChange.type === 'none' && !step.bubbleUp) {
        // The write did nothing: the object is frozen, or the property is read-only.
        const target = frame.subs.get(rangeKey((expression.left.object as RangedNode).range))
        const locked = target?.ref !== undefined ? heap[target.ref]?.locked : undefined
        const why = locked === 'frozen' ? 'the object is frozen' : locked ? say('the object takes no new properties', 'the object is not extensible')
            : target?.type === 'string' ? say('a text cannot be changed', 'strings are immutable') : say('this property cannot be changed', 'the property is read-only')
        const written = src(expression.left).length <= MAX_QUOTE / 2 ? src(expression.left) : undefined
        note.sentence = say(`Nothing changes: ${why}, so JavaScript skips ${written ? `the change to ${written}` : 'this change'}.`, `The assignment${written ? ` to ${written}` : ''} is ignored: ${why}.`)
    } else if (expression.type === 'AssignmentExpression') {
        const held = formatHeld(value, heap)
        const change = step.memoryChange
        const isPattern = expression.left.type === 'ArrayPattern' || expression.left.type === 'ObjectPattern'
        note.sentence = say(`${src(expression.left)} now holds ${held}.`, `${src(expression.left)} is assigned ${held}.`) + describeResize(change, moment)
        // `[list[j], list[j + 1]] = [list[j + 1], list[j]]`: the pattern is code, so it is not read out.
        if (isPattern) note.sentence = say(`Each place on the left gets its part of ${formatSaid(value, heap)}.`, `Destructuring assignment: ${formatSaid(value, heap)} is unpacked into the targets on the left.`)
        // `[a, b] = [b, a]`: every name of the pattern gets its value in this one step.
        const taken = isPattern ? listPatternNames(expression.left) : []
        if (taken.length > 0) {
            const heldBy = (name: string) => formatHeld(memory.scopes[findScopeIndexOf(memory.scopes, name)]?.variables[name]?.value, heap)
            note.sentence = `${listAll(taken.map(name => say(`${name} now holds ${heldBy(name)}`, `${name} is assigned ${heldBy(name)}`)))}.`
        }
        if (expression.operator === '=' && expression.left.type === 'Identifier' && change.type === 'write_variable') {
            note.sentence = (warnOfNewName(expression.left.name, moment) || describeHeld(expression.left.name, value, memory)) + warnOfSwapped(tools, expression) + (warnOfSelf(moment, expression) || warnOfLostInput(tools, moment, expression))
        } else if (expression.operator === '=' && expression.left.type === 'MemberExpression' && change.type === 'write_property') {
            note.sentence = describePropertyWrite(tools, moment, expression.left) + describeResize(change, moment)
        }
        // A value written into an object flies to the row of its property.
        const row = change.type === 'write_property' && expression.operator === '=' && !isFunction ? findRow(memory, change.ref, change.property) : null
        if (row) {
            note.flights.push({
                kind: 'write',
                ...show(value, memory),
                from: { layerId: frame.id, place: 'code', range: (expression.right as RangedNode).range },
                to: row,
            })
        }
        if (change.type === 'write_variable') {
            const ownerId = findOwner(frames, step, change.scopeIndex, change.scopeId)
            const owner = frames.find(item => item.id === ownerId)
            if (change.scopeIndex < 0 && ownerId !== undefined) note.sentence = say(`${src(expression.left)} now holds ${held}, in ${keptPlace(ownerId, reading)}.`, `${src(expression.left)} is assigned ${held}, in ${keptPlace(ownerId, reading)}.`)
            // a variable of another card: said where it lives, like a read says where it was found
            else if (owner && owner !== frame && expression.left.type === 'Identifier') note.sentence += ` It lives in ${sayMemoryOf(owner)}.`
            // A property of the global object is a variable of the main program.
            if (expression.left.type === 'MemberExpression') {
                note.sentence = say(`${src(expression.left.object)} is the global object, so ${change.variableName} is a variable of the main program: it now holds ${held}.`, `${src(expression.left.object)} is the global object, so ${change.variableName} is a global variable: it is assigned ${held}.`)
            }
            if (ownerId !== undefined && expression.operator === '=' && !isFunction) {
                note.flights.push({
                    kind: 'write',
                    ...show(value, memory),
                    from: { layerId: frame.id, place: 'code', range: (expression.right as RangedNode).range },
                    to: { layerId: ownerId, place: 'memory', name: change.variableName, scope: change.scopeId },
                })
            }
        }
    } else if (expression.type === 'UnaryExpression' && expression.operator === 'delete' && step.memoryChange.type === 'delete_property') {
        const { ref, property } = step.memoryChange
        const object = heap[ref]
        const name = src(expression.argument)
        note.sentence = object?.type === 'array' && /^\d+$/.test(String(property))
            ? say(`${name} is taken out. Place ${property} stays, empty: the array keeps its length, ${object.elements.length}.`, `${name} is deleted. Index ${property} becomes an empty slot: the length stays ${object.elements.length}.`)
            : say(`${name} is taken out of the object.`, `${name} is deleted from the object.`)
        // The row of the property stays on the stage for this one step.
        const old = moment.before?.memorySnapshot.heap[ref]
        if (old?.type === 'object' && !old.kind && listRowKeys(old).includes(String(property))) note.dropped = { ref, key: String(property) }
        // Another name that leads to the object loses the property too.
        if (expression.argument.type === 'MemberExpression' && expression.argument.object.type !== 'Super') {
            note.sentence += describeSharedChange(ref, memory, expression.argument.object, src)
        }
    } else if (expression.type === 'ThisExpression' && value?.type === 'reference' && heap[value.ref]?.wraps !== undefined) {
        // A function that is not strict gets a plain value as an object: kind.call("hi").
        const wrapped = formatSaid({ type: 'primitive', value: heap[value.ref].wraps }, heap)
        note.sentence = say(`this is ${moment.valueText}, an object that holds ${wrapped}.`, `this is ${moment.valueText}, a wrapper object around ${wrapped}.`)
    } else if (readMade(tools, moment)) {
        // the sentence and the flights are noted
    } else if (isFunction) {
        const holder = expression.type === 'MemberExpression' ? frame.subs.get(rangeKey((expression.object as RangedNode).range))?.ref : undefined
        // The code of the function is on the line that runs, marked on the stage: it is not read out.
        const isMade = expression.type === 'ArrowFunctionExpression' || expression.type === 'FunctionExpression'
        const named = hasFunctionCode(before) || before.length > MAX_QUOTE ? say('This', 'This expression') : before
        note.sentence = isMade ? say('A new function is made. Its code runs only when something calls it.', 'A function object is created on the heap, closing over this scope. Its body runs only when called.')
            : `${say(`${named} is a function.`, `${named} evaluates to a function.`)}${expression.type === 'MemberExpression' ? warnOfNoCall(tools, moment) || warnOfLostThis(tools, moment) || describeMethodHome(value, holder === undefined ? undefined : heap[holder], heap) : ''}`
    } else if (thisWords !== undefined) {
        note.sentence = thisWords
    } else if (expression.type === 'MemberExpression') {
        readMember(tools, moment)
    } else if (expression.type === 'TemplateLiteral' && expression.expressions.length > 0) {
        // `Hi ${"Ada"}` reads like its own answer: said is what became of the text.
        note.sentence = say(`The ${expression.expressions.length === 1 ? 'hole is' : 'holes are'} filled: the text is ${moment.valueText}.`, `The template literal is interpolated: it evaluates to ${moment.valueText}.`)
        // `${user}` where user is a promise writes "[object Promise]".
        const warning = expression.expressions.map(part => warnOfPromise(tools, moment, part)).find(Boolean)
        if (warning) note.sentence += ` ${warning}`
    } else if (expression.type === 'LogicalExpression' && expression.right.type === 'Literal' && value?.type === 'primitive' && value.value === expression.right.value && adviseSecondTest(expression, src)) {
        // `role === "admin" || "owner"`: the mistake shows when the lone value is the answer.
        note.sentence = say(`Careful: the right side is only ${src(expression.right)}, not a comparison, so the answer is ${moment.valueText}. To compare both, ${adviseSecondTest(expression, src)}.`,
            `Careful: the right operand is just ${src(expression.right)}, not a comparison, so this evaluates to ${moment.valueText}. To compare both, ${adviseSecondTest(expression, src)}.`)
    } else {
        // `-n` with 2 in place of n reads "-2 is -2": then the code itself says more.
        const written = src(expression)
        const said = before === moment.valueText && written !== before && written.length <= MAX_QUOTE / 2 ? written : before
        // A part the code passed over is still code, like the right side of a `||` that stopped:
        // the sentence does not read it out.
        const isValue = (part: ESTree.Node) => part.type === 'Literal' || frame.subs.has(rangeKey((part as RangedNode).range))
        const isSkipped = expression.type === 'ConditionalExpression' ? ![expression.test, expression.consequent, expression.alternate].every(isValue)
            : expression.type === 'LogicalExpression' && !isValue(expression.right)
        const plain = isSkipped && expression.type === 'ConditionalExpression' ? say(`The ? : gives ${moment.valueText}.`, `The conditional expression evaluates to ${moment.valueText}.`)
            : isSkipped && expression.type === 'LogicalExpression' ? say(`The ${expression.operator} gives ${moment.valueText}, from its left side.`, `The ${expression.operator} expression short-circuits to ${moment.valueText}.`)
                : expression.type === 'NewExpression' ? say(`${sayCall(said, expression)} is ${moment.valueText}.`, `${sayCall(said, expression)} evaluates to a new instance, ${moment.valueText}.`)
                    : hasFunctionCode(said) ? say(`It is ${moment.valueText}.`, `It evaluates to ${moment.valueText}.`)
                        : say(`${said} is ${moment.valueText}.`, `${said} evaluates to ${moment.valueText}.`)
        note.sentence = `${plain}${explainPlain(tools, moment)}`.replace(/\.:/, ':')
    }
}

// Why a small sign gave its answer, where the sentence would only say "x is y": typeof, a !
// before a value that is no true or false, and a ||, && or ?? after a value written as it is.
// It starts with ':' to take the place of the full stop. '' when the answer needs no word.
const explainPlain = ({ src }: Tools, { node, frame, value }: Moment): string => {
    const expression = node as ESTree.Expression
    if (expression.type === 'UnaryExpression' && expression.operator === 'typeof' && value?.type === 'primitive') {
        const side = sideOf(frame, expression.argument)
        // the words of JavaScript need no words for "string" and "boolean"
        if (value.value === 'string') return say(': "string" is JavaScript\'s word for a text.', '')
        if (value.value === 'boolean') return say(': "boolean" is JavaScript\'s word for true or false.', '')
        if (value.value === 'object' && side?.type === 'null') return say(': null is no object, but typeof has always said so.', ': typeof null is "object", a known quirk of the language.')
        if (value.value === 'object' && side?.type === 'array') return say(': an array is a kind of object. Array.isArray tells them apart.', ': arrays are objects. Array.isArray tells them apart.')
        return ''
    }
    if (expression.type === 'UnaryExpression' && expression.operator === '!') {
        const side = sideOf(frame, expression.argument)
        const held = frame.subs.get(rangeKey((expression.argument as RangedNode).range))?.text ?? src(expression.argument)
        if (!side || side.type === 'boolean' || value?.type !== 'primitive' || held.length > MAX_QUOTE / 2) return ''
        // an object is said as what it is, not by the word on its badge
        const named = side.type === 'object' ? 'an object' : side.type === 'array' ? 'an array' : side.type === 'function' ? 'a function' : held
        return say(`: ${named} counts as ${value.value ? 'false' : 'true'}, and ! turns that around.`, `: ${named} is ${value.value ? 'falsy' : 'truthy'}, and ! negates it.`)
    }
    if (expression.type === 'LogicalExpression' && expression.left.type === 'Literal' && value) {
        const left = src(expression.left)
        const { operator } = expression
        const held = (expression.left as ESTree.Literal).value
        if (left.length > MAX_QUOTE / 2 || 'regex' in expression.left) return ''
        if (operator === '??') {
            return held === null ? say(`: ${left} is no value, so ?? takes the right side.`, `: ${left} is nullish, so ?? evaluates the right operand.`)
                : say(`: ${left} is a value, so ?? stops there.`, `: ${left} is not nullish, so ?? short-circuits.`)
        }
        const goesOn = operator === '||' ? !held : !!held
        const counts = typeof held === 'boolean' ? say(`${left} is ${left}`, `the left operand is ${left}`) : say(`${left} counts as ${held ? 'true' : 'false'}`, `${left} is ${held ? 'truthy' : 'falsy'}`)
        return `: ${counts}, so ${operator} ${goesOn ? say('takes the right side', 'evaluates the right operand') : say('stops there', 'short-circuits')}.`
    }
    return ''
}

// A statement has run.
// Whether a step already tells that this loop ends: its test came out false, or its memory closed.
const saysLoopEnds = (step: ExecStep, loop: ESTree.Statement) => {
    if (step.bubbleUp) return false
    if (step.type === 'pop_scope') return (step.node as ESTree.Node) === (loop as ESTree.Node)
    const test = loop.type === 'ForStatement' || loop.type === 'WhileStatement' || loop.type === 'DoWhileStatement' ? loop.test : null
    return step.type === 'evaluated' && test !== null && test !== undefined && (step.node as ESTree.Node) === (test as ESTree.Node)
}

export const readExecuted: Reader = (tools, moment) => {
    const { show, noteType, findOwner } = tools
    const { frames, step, frame, node, memory, heap, value, note } = moment
    const statement = node as ESTree.Statement
    // The variable of a for...of or for...in loop gets its item in one step: the round starts here.
    const isStart = moment.before?.type !== 'executing' || moment.before.node !== step.node
    if (isStart && findLoopOf(frame, statement)) startStatement(moment)
    // A loop is over. What its last round left behind goes: the other rounds may have gone
    // another way. The loop leaves its number of rounds, and its body when that never ran.
    if (LOOPS.includes(statement.type)) {
        const loop = frame.loops?.find(item => item.node === (statement as ESTree.Node))
        forgetTraces(frame, node.range)
        if (loop && !step.bubbleUp) {
            const skipped = loop.rounds === 0 ? (loop.node.body as RangedNode).range : null
            frame.traces = [...(frame.traces ?? []), { range: node.range, skipped, rounds: loop.rounds }]
        }
        frame.loops = frame.loops?.filter(item => item !== loop)
    }
    // An if, a loop or a switch is over: its head turns back into code. The marks beside it
    // say what its test came to, and how many rounds it ran.
    if (HEADED.includes(statement.type) && !step.bubbleUp) {
        for (const [key, sub] of frame.subs) if (isInside(sub.range, node.range)) frame.subs.delete(key)
    }
    // A try that ends without an error, and has no finally, passes over its catch only now.
    const isCalm = statement.type === 'TryStatement' && !step.bubbleUp && passCatch(frame, statement)
    // An if, a switch or a try is over, and so is every choice made inside it: the ifs of an
    // `else if` chain end with the first one.
    if (statement.type === 'IfStatement' || statement.type === 'SwitchStatement' || statement.type === 'TryStatement') {
        frame.choices?.forEach(choice => { if (isInside((choice.node as RangedNode).range, node.range)) choice.isOver = true })
    }
    // The whole line stops, not only the call in it that failed.
    if (step.bubbleUp === 'throw') {
        frame.failedAt = frame.root && isInside(node.range, frame.root.range) ? frame.root.range[1] : node.range[1]
        // No try of this card is around: the error ends the card, and the code after this line
        // never runs. Inside a loop that code may have run in a round before, so it stays.
        const end = frame.codeRange[1] - (frame === frames[0] ? 0 : 1)
        const isLeft = /[^\s}]/.test(tools.code.slice(frame.failedAt, end))
        if (!tools.deciders.tried.has(statement) && !frame.loops?.length && isLeft) {
            frame.traces = [...(frame.traces ?? []).filter(trace => !trace.isRest), { range: [frame.failedAt, end], skipped: [frame.failedAt, end], isRest: true }]
        }
    }
    if (statement.type === 'ReturnStatement' && step.bubbleUp === 'return') {
        // a return inside a finally puts an end to an error on its way out
        frame.failedAt = undefined
        frame.status = 'returning'
        // `return` with nothing after it only stops the function: there is no answer to show.
        frame.returnedNothing = !statement.argument && frame.id !== 0
        if (!frame.returnedNothing) {
            frame.result = moment.valueText
            frame.resultShown = show(value, memory)
            noteType(frame.resultShown.type)
        }
        frame.resultRange = statement.argument ? (statement.argument as RangedNode).range : undefined
        note.sentence = frame.id === 0 ? say(`Give back ${moment.valueText}.`, `Return ${moment.valueText}.`)
            : frame.returnedNothing ? say(`${frame.title} stops here. It gives nothing back.`, `${frame.title} returns here, with no value.`)
                : say(`${frame.title} is done. It gives back ${moment.valueText}.`, `${frame.title} returns ${moment.valueText === 'function' && isFunctionValue(value, heap) ? 'a function' : moment.valueText}.`)
        // `else { return false }` inside a loop: no round but the first ever runs
        const around = frame.loops?.[frame.loops.length - 1]
        if (around && endsInOneRound(around.node)) note.sentence += say(' Careful: every path through the loop ends with a return, so it never gets to a second round.', ' Careful: every path through the loop body returns, so it never reaches a second iteration.')
        if (frame.resultRange && frame.id !== 0) {
            note.flights.push({
                kind: 'answer',
                ...show(value, memory),
                from: { layerId: frame.id, place: 'code', range: frame.resultRange },
                to: { layerId: frame.id, place: 'result' },
            })
        }
    } else if (statement.type === 'VariableDeclaration' && step.memoryChange.type === 'write_variable') {
        const { variableName, value: written, scopeIndex, scopeId } = step.memoryChange
        note.sentence = describeHeld(variableName, written, memory)
        // `const hello = tom.hello` takes the method without its object.
        const taken = statement.declarations.find(item => item.id.type === 'Identifier' && item.id.name === variableName)?.init
        const holder = takenOff(taken, written, heap, tools.src)
        if (holder) note.sentence += say(` Careful: in a call like ${variableName}(), this is not ${holder}.`, ` Careful: the method is detached, so in a call like ${variableName}(), this is not ${holder}.`)
        const declarator = statement.declarations.find(item => item.id.type === 'Identifier' && item.id.name === variableName)
        const ownerId = findOwner(frames, step, scopeIndex, scopeId)
        if (declarator?.init && ownerId !== undefined && !isFunctionValue(written, heap)) {
            note.flights.push({
                kind: 'write',
                ...show(written, memory),
                from: { layerId: frame.id, place: 'code', range: (declarator.init as RangedNode).range },
                to: { layerId: ownerId, place: 'memory', name: variableName, scope: scopeId },
            })
        }
        // A name of a pattern, like the `age` of `const { name, age } = user`.
        const taker = declarator ? undefined : statement.declarations.find(item => item.id.type !== 'Identifier' && findPlace(item.id, variableName))
        const place = taker ? findPlace(taker.id, variableName) : null
        if (taker?.init && place) {
            const init = taker.init as RangedNode
            const from = frame.subs.get(rangeKey(init.range))
            const spot = followPlace(place, from?.ref !== undefined ? { type: 'reference', ref: from.ref } : undefined, heap)
            const isNamed = init.type === 'Identifier' || init.type === 'MemberExpression' || init.type === 'ThisExpression'
            note.sentence = describeTaken(variableName, formatHeld(written, heap), place, isNamed ? tools.src(init) : null, !!spot && spot.found === undefined, spot ? heap[spot.ref].type === 'array' ? 'array' : 'object' : undefined)
            // The value comes out of its row.
            const row = spot && isSameValue(spot.found, written) ? findRow(memory, spot.ref, spot.key) : null
            if (row && ownerId !== undefined && !isFunctionValue(written, heap)) {
                note.flights.push({ kind: 'write', ...show(written, memory), from: row, to: { layerId: ownerId, place: 'memory', name: variableName, scope: scopeId } })
            }
        } else if (taker) {
            // The head of a for...of loop: one step gives every name its part of the item.
            const round = findLoopOf(frame, statement)
            const parts = listPatternNames(taker.id).map(name => `${name} ${say('gets', 'is bound to')} ${formatHeld(scopeId === undefined ? undefined : findVariable(memory, scopeId, name), heap)}`)
            const at = round ? findLoopArray(round, memory) : null
            note.sentence = `From the ${(round?.rounds ?? 1) > 1 ? 'next' : 'first'} ${say('item', 'element')}${at ? ` of ${at.name}` : ''}, ${listAll(parts)}.`
            if (round && at) round.item = { ref: at.list.ref, index: at.index }
            // Each value comes out of its row of the item (at most 4 fly).
            for (const name of at ? listPatternNames(taker.id).slice(0, 4) : []) {
                const part = findPlace(taker.id, name)
                const spot = part && at && followPlace(part, at.array.elements[at.index] as JSValue, heap)
                const held = scopeId === undefined ? undefined : findVariable(memory, scopeId, name)
                const row = spot && held && isSameValue(spot.found, held) ? findRow(memory, spot.ref, spot.key) : null
                if (!row || !held || ownerId === undefined || isFunctionValue(held, heap)) continue
                note.flights.push({ kind: 'write', ...show(held, memory), from: row, to: { layerId: ownerId, place: 'memory', name, scope: scopeId } })
            }
        }
        // The variable of a for...of loop gets the item of this round: it comes out of the array.
        const loop = declarator && !declarator.init ? findLoopOf(frame, statement) : undefined
        const item = loop ? findLoopItem(loop, memory, written) : null
        if (item && loop) {
            loop.item = { ref: item.ref, index: item.index }
            const place = item.index === 0 ? 'first' : 'next'
            note.sentence = item.isAwaited
                ? say(`${variableName} now holds ${formatHeld(written, heap)}, the value of the ${place} item of ${item.name}, a promise.`, `${variableName} is bound to ${formatHeld(written, heap)}, the fulfilled value of the ${place} element of ${item.name}.`)
                : say(`${variableName} now holds ${formatHeld(written, heap)}, the ${place} item of ${item.name}.`, `${variableName} is bound to ${formatHeld(written, heap)}, the ${place} element of ${item.name}.`)
            if (ownerId !== undefined && !isFunctionValue(written, heap)) {
                note.flights.push({
                    kind: 'write',
                    ...show(written, memory),
                    from: item.row,
                    to: { layerId: ownerId, place: 'memory', name: variableName, scope: scopeId },
                })
            }
        } else if (loop && declarator) {
            // A letter of a text, or a property name of an object.
            const items = nameLoopItems(loop.node, memory, tools.src)
            const letters = written.type === 'primitive' && typeof written.value === 'string' ? written.value : null
            if (items && items.kind !== 'item' && items.of && letters !== null) {
                note.sentence = `${variableName} ${say('now holds', 'is bound to')} ${formatHeld(written, heap)}, the ${loop.rounds > 1 ? 'next' : 'first'} ${items.kind} of ${items.of}.`
                // It comes out of the text in its variable, or out of the row of the property.
                const { right } = loop.node as ESTree.ForOfStatement
                const fromIndex = right.type === 'Identifier' ? findScopeIndexOf(memory.scopes, right.name) : -1
                const source = fromIndex < 0 ? undefined : memory.scopes[fromIndex]
                const held = right.type === 'Identifier' ? source?.variables[right.name]?.value : undefined
                // for...in over an array: the names are its places, as texts. Most likely for...of is meant.
                if (loop.node.type === 'ForInStatement' && loop.rounds <= 1 && held?.type === 'reference' && heap[held.ref]?.type === 'array') {
                    note.sentence = say(`${variableName} now holds ${formatHeld(written, heap)}, a text: for...in gives the places of an array, not its items. For the items, write for...of.`,
                        `${variableName} is bound to ${formatHeld(written, heap)}, a string: for...in iterates the keys of an array, not its elements. Use for...of.`)
                }
                const fromOwner = source ? findOwner(frames, step, fromIndex, source.id) : undefined
                const from: Anchor | null = !source || right.type !== 'Identifier' || fromOwner === undefined ? null
                    : held?.type === 'reference' ? findRow(memory, held.ref, letters)
                        : { layerId: fromOwner, place: 'memory', name: right.name, scope: source.id }
                if (from && ownerId !== undefined) {
                    note.flights.push({ kind: 'write', ...show(written, memory), from, to: { layerId: ownerId, place: 'memory', name: variableName, scope: scopeId } })
                }
            }
        }
    } else if (statement.type === 'ClassDeclaration') {
        note.sentence = describeClass(statement, tools.src)
    } else if ((statement as ESTree.Node).type === 'PropertyDefinition' && step.memoryChange.type === 'write_property') {
        const field = keyLabel(String(step.memoryChange.property))
        const set = formatSaid(step.memoryChange.value, heap)
        note.sentence = say(`${field} is set to ${set}.`, `The field ${field} is initialized to ${set}.`)
    } else if (step.bubbleUp === 'throw') {
        const change = step.memoryChange
        const error = change.type === 'create_heap_object' ? change.value : null
        const errorKind = error ? errorName(error, heap) : undefined
        if (statement.type === 'ThrowStatement') {
            note.sentence = say('The error is thrown. The code stops here and looks for a catch.', 'The exception is thrown. The stack unwinds to the nearest catch.')
        } else if ((statement as ESTree.Node).type === 'AwaitExpression' && change.type !== 'create_heap_object') {
            note.sentence = say('The promise was rejected, so the await throws its error here. The code stops here and looks for a catch.', 'The promise was rejected, so await throws its reason here. It propagates to the nearest catch.')
        } else if (frame.pauseId !== undefined && change.type !== 'create_heap_object') {
            note.sentence = say('The error arrives where the generator paused. The code stops here and looks for a catch.', 'The exception is thrown where the generator was suspended. It propagates to the nearest catch.')
        } else if (errorKind !== undefined && error?.properties.message?.type === 'primitive') {
            // JavaScript's own words first, then what they mean in this program.
            const name = errorKind
            const message = String(error.properties.message.value)
            const [from, to] = (node as RangedNode).range
            const around: [string, string] = [tools.code.slice(0, from).trimEnd().slice(-1), tools.code.slice(to).replace(/^[ \t]+/, '').charAt(0)]
            // Two lines read as one explain any error the line gives.
            const joined = frame.root ? findJoined(tools, frame.root.range) : undefined
            const help = joined ? `N${joined.slice(1)}` : explainError({ name, message, node, memory, src: tools.src, inits: tools.deciders.inits, around, given: name => readGiven(tools, frame, name), calls: readCalls(tools, frames), needsAsync: frame !== frames[0] && !frame.isAsync, shown: part => frame.subs.get(rangeKey((part as RangedNode).range)) })
            note.sentence = `${name}: ${message}${/[.!?]$/.test(message) ? '' : '.'} ${help ?? say('The code stops here.', 'The exception is thrown here.')}`
        } else {
            // The error comes from a call this line made, or from inside this statement.
            // Or it leaves a try that could not take it: its catch failed, or it has none.
            const isGuarded = tools.deciders.guards.has(statement)
            if (statement.type === 'TryStatement') note.sentence = isGuarded
                ? say('The error leaves this try, into another try. Its catch is next.', 'The exception propagates out of this try into an outer one. Its catch runs next.')
                : say('The error leaves this try. No try is around, so this code stops too.', 'The exception propagates out of this try. No outer try, so the stack unwinds.')
            else note.sentence = isGuarded
                ? say('The error arrives here, inside a try. Its catch is next.', 'The exception propagates here, inside a try. Its catch runs next.')
                : say('The error arrives here. No try is around, so this code stops too.', 'The exception propagates here. No try, so the stack keeps unwinding.')
        }
    } else if (step.bubbleUp === 'break' || step.bubbleUp === 'continue') {
        note.sentence = describeJumped(tools, frame, statement, step.bubbleUp)
    } else if (LOOPS.includes(statement.type)) {
        // The step before often said that the loop ends: its test was false, or its memory closed.
        note.sentence = moment.before && saysLoopEnds(moment.before, statement) ? say('Go on with the line after the loop.', 'Execution continues after the loop.')
            : say('The loop is finished. Go to the next line.', 'The loop statement completes.')
    } else if (statement.type === 'SwitchStatement') {
        note.sentence = say('The switch is finished. Go to the next line.', 'The switch statement completes.')
    } else if (statement.type === 'IfStatement') {
        note.sentence = say('The if is finished. Go to the next line.', 'The if statement completes.')
    } else if (statement.type === 'TryStatement' && !step.bubbleUp) {
        note.sentence = isCalm ? say('No error, so the catch is skipped. The try is finished.', 'No exception was thrown, so the catch block is skipped.')
            : say('The try is finished. Go to the next line.', 'The try statement completes.')
    } else {
        note.sentence = say('This line is done.', 'The statement completes.')
    }
}
