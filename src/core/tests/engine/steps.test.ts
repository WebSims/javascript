import * as ESTree from 'estree'
import { describe, expect, it } from 'vitest'
import { ExecStep } from '@/core/types'
import { MEMORY_BUDGET } from '@/core/simulator'
import { runEngine } from '@/core/tests/run'

// The step data the views are built from: the order of steps, memory at each step, and what
// each step says about where things came from.

const PROGRAMS = {
    fibonacci: 'function fib(n) {\n  if (n <= 1) return n\n  return fib(n - 1) + fib(n - 2)\n}\nlet result = fib(4)',
    loops: 'let r = []\nfor (let i = 0; i < 3; i++) { if (i === 1) continue; r = [...r, i] }\nlet n = 0\nwhile (true) { n++; if (n > 2) break }\nfor (const x of [1, 2]) { switch (x) { case 1: break; default: n += x } }',
    errors: 'function f() { throw "x" }\nlet got\ntry { let a = 1 + f() } catch (e) { got = e } finally { got = got + "!" }\nfunction g() { try { return 1 } finally { got = 2 } }\ng()',
    closures: 'function make() { let n = 0; return () => ++n }\nconst next = make()\nnext()\nnext()',
    objects: 'const user = { name: "Ana", tags: ["a"] }\nuser.tags[1] = "b"\nconst { name } = user\ndelete user.name',
}

// The parts of the code that take one step, with no step that says they start. An array or an
// object is one of them when it is written out in plain values.
const ONE_STEP = ['Identifier', 'ThisExpression', 'MemberExpression', 'CallExpression', 'AssignmentExpression', 'UpdateExpression', 'FunctionExpression', 'ArrowFunctionExpression', 'ArrayExpression', 'ObjectExpression']

// The parts that take one step when they are the first part of a line, or of a part that has
// just started: the step before has said that the work starts here.
const FIRST_PARTS = ['BinaryExpression', 'LogicalExpression', 'UnaryExpression', 'ConditionalExpression', 'SequenceExpression', 'TemplateLiteral', 'Literal', 'ClassExpression', 'MetaProperty']

// The parts whose first step says more than that they start. They have it wherever they stand.
const SAY_THEIR_START = ['CallExpression', 'NewExpression', 'TaggedTemplateExpression', 'AwaitExpression', 'YieldExpression']

// The one value a statement is about: it starts with the step of the statement.
const VALUES_OF: Record<string, (node: never) => (ESTree.Node | null | undefined)[]> = {
    VariableDeclaration: (node: ESTree.VariableDeclaration) => node.declarations.map(item => item.init),
    ReturnStatement: (node: ESTree.ReturnStatement) => [node.argument],
    ThrowStatement: (node: ESTree.ThrowStatement) => [node.argument],
    IfStatement: (node: ESTree.IfStatement) => [node.test],
    // `total = total + n` as a whole line
    ExpressionStatement: (node: ESTree.ExpressionStatement) => [node.expression.type === 'AssignmentExpression' ? node.expression.right : null],
}

const typesOf = (steps: ExecStep[]) => steps.map(step => step.type)

const lastOf = (steps: ExecStep[]) => steps[steps.length - 1]

const scopeKinds = (steps: ExecStep[]) => steps.flatMap(step => step.memoryChange.type === 'push_scope' ? [step.memoryChange.kind] : [])

// The steps a run takes, as 'type NodeType', without the two that open and the one that closes every run.
const shapeOf = (code: string) => runEngine(code).slice(3, -1).map(step => `${step.type} ${step.node.type}`)

describe.each(Object.entries(PROGRAMS))('the steps of %s', (_, code) => {
    const steps = runEngine(code)

    it('are numbered one after another', () => {
        expect(steps.map(step => step.index)).toEqual(steps.map((__, index) => index))
    })

    it('start and end with the whole program', () => {
        expect(steps[0].type).toBe('script_execution')
        expect(steps[steps.length - 1].type).toBe('script_executed')
    })

    it('leave nothing half done at the end: one scope open, nothing on memval', () => {
        const last = steps[steps.length - 1].memorySnapshot
        expect(last.scopes).toHaveLength(1)
        expect(last.memval).toEqual([])
    })

    it('close every scope they open, in reverse order', () => {
        const open: number[] = []
        for (const step of steps) {
            if (step.memoryChange.type === 'push_scope') open.push(step.memorySnapshot.scopes.length - 1)
            if (step.memoryChange.type === 'pop_scope') expect(step.memoryChange.scopeIndex).toBe(open.pop())
        }
        expect(open).toEqual([0])
    })

    it('set up the names of a scope right after it opens, when it has names', () => {
        steps.forEach((step, index) => {
            if (step.type === 'hoisting') expect(steps[index - 1].type).toBe('push_scope')
            if (step.memoryChange.type !== 'push_scope' || step.memoryChange.kind === 'program') return
            const { kind, scope: { id }, declarations } = step.memoryChange
            // a loop or a block makes room for its names in the step that opens it
            if (kind === 'loop' || kind === 'block') {
                const opened = step.memorySnapshot.scopes.find(scope => scope.id === id)
                expect(Object.keys(opened?.variables ?? {}).sort()).toEqual([...new Set((declarations ?? []).map(item => item.variableName))].sort())
                expect(steps[index + 1].type).not.toBe('hoisting')
                return
            }
            expect(declarations).toBeUndefined()
            const opened = steps[index + 1].memorySnapshot.scopes.find(scope => scope.id === id)
            const hasNames = Object.keys(opened?.variables ?? {}).length > 0
            expect(steps[index + 1].type === 'hoisting').toBe(hasNames)
        })
    })

    it('finish every statement and expression they start', () => {
        const pairs: Record<string, string> = { executing: 'executed', evaluating: 'evaluated' }
        const open: ExecStep[] = []
        // the values that started with the step of their statement
        const started = new Set<ESTree.BaseNode>()
        for (const step of steps) {
            if (step.type === 'executing') VALUES_OF[step.node.type]?.(step.node as never).forEach(value => { if (value) started.add(value) })
            // A line that is only an expression ends without a step of its own.
            if (step.type === 'executing' && step.node.type === 'ExpressionStatement') continue
            if (pairs[step.type]) open.push(step)
            if (step.type !== 'executed' && step.type !== 'evaluated') continue
            const at = open.map(item => item.node).lastIndexOf(step.node)
            if (at < 0) {
                // The parts with one step: a name, the expression that is a whole line, the one
                // value a statement is about, and the variable of a for...of loop.
                const isValue = started.has(step.node)
                const isLoopVariable = step.type === 'executed' && step.node.type === 'VariableDeclaration' && !(step.node as ESTree.VariableDeclaration).declarations[0].init
                if (!isValue && !isLoopVariable) expect([...ONE_STEP, ...FIRST_PARTS]).toContain(step.node.type)
                continue
            }
            // An error stops a part with an 'executed' step, even an expression.
            if (step.bubbleUp !== 'throw') expect(step.type).toBe(pairs[open[at].type])
            // Parts that a return, break, continue or error jumped out of end here too.
            open.length = at
        }
        expect(open).toEqual([])
    })

    it('start a part with a step only in the middle of a line', () => {
        // The test of a loop or a case starts with a step wherever it stands, and so does a
        // written value or a name that is a test.
        const isTest = (step: ExecStep) => ['Literal', 'Identifier'].includes(step.node.type) || ['WhileStatement', 'ForStatement', 'SwitchStatement'].includes(steps[step.index - 1].node.type)
        const starts = steps.filter(step => step.type === 'evaluating' && !SAY_THEIR_START.includes(step.node.type) && !isTest(step))
        for (const step of starts) expect(['executing', 'evaluating']).not.toContain(steps[step.index - 1].type)
    })

    it('keep each step\'s memory as it was then', () => {
        const before = JSON.stringify(steps.map(step => step.memorySnapshot.scopes.map(scope => scope.variables)))
        runEngine(code)
        expect(JSON.stringify(steps.map(step => step.memorySnapshot.scopes.map(scope => scope.variables)))).toBe(before)
        // a later change does not reach back into an earlier snapshot
        const firstScopes = steps[2].memorySnapshot.scopes
        expect(firstScopes).not.toBe(steps[steps.length - 1].memorySnapshot.scopes)
    })
})

describe('steps that would show nothing', () => {
    it('takes no step to read a value written out', () => {
        expect(shapeOf('let a = 5\nlet b = "hi"')).toEqual([
            'executing VariableDeclaration', 'executed VariableDeclaration',
            'executing VariableDeclaration', 'executed VariableDeclaration',
        ])
        expect(shapeOf('let a = [1, -2, null]').filter(step => /Literal|Unary/.test(step))).toEqual([])
    })

    it('makes a function, and an array or an object written in plain values, in one step', () => {
        expect(shapeOf('[1, 2].forEach(n => n)').filter(step => step.includes('ArrowFunction'))).toEqual(['evaluated ArrowFunctionExpression'])
        expect(shapeOf('const user = { hi() {} }').filter(step => step.includes('FunctionExpression'))).toEqual(['evaluated FunctionExpression'])
        expect(shapeOf('let list\nlist = []')).toEqual(['executing VariableDeclaration', 'executed VariableDeclaration', 'executing ExpressionStatement', 'evaluated ArrayExpression', 'evaluated AssignmentExpression'])
        expect(shapeOf('const cart = [{ name: "pen", qty: -3 }, {}]').filter(step => step.includes('Expression'))).toEqual(['evaluated ObjectExpression', 'evaluated ObjectExpression', 'evaluated ArrayExpression'])
    })

    it('starts the code of an arrow function without { } with no step: its card has just opened', () => {
        const inCall = (code: string) => {
            const shape = shapeOf(code)
            return shape.slice(shape.indexOf('hoisting BinaryExpression') + 1, shape.findIndex(step => step.startsWith('pop_scope')))
        }
        expect(inCall('const triple = n => n * 3\ntriple(2)')).toEqual(['evaluated Identifier', 'evaluated BinaryExpression'])
        expect(inCall('[1].map(n => n > 0)')).toEqual(['evaluated Identifier', 'evaluated BinaryExpression'])
        // a written value alone is the answer: it keeps its two steps, so that the answer is seen
        expect(shapeOf('const two = () => 2\ntwo()').filter(step => step.includes('Literal'))).toEqual(['push_scope Literal', 'evaluating Literal', 'evaluated Literal', 'pop_scope Literal'])
        // a `? :` says what it is about to do
        expect(shapeOf('const pick = flag => flag ? 1 : 2\npick(true)')).toContain('evaluating ConditionalExpression')
    })

    it('starts an array or an object with a step when a part of it must be worked out', () => {
        const shape = shapeOf('const n = 2\nconst lists = [[n], { n }, { [n]: 1 }, [...[1]], { get a() { return 1 } }]')
        // `[n]` is the first part of the line: the step of the line says that it starts
        expect(shape.filter(step => step === 'evaluating ArrayExpression')).toHaveLength(1)
        expect(shape.filter(step => step === 'evaluating ObjectExpression')).toHaveLength(3)
    })

    it('calls a function built into JavaScript by its name in one step', () => {
        expect(shapeOf('const n = 4\nconst big = [Math.max(n, 2), Number("5"), parseInt("7")]').filter(step => step.includes('CallExpression'))).toEqual(['evaluated CallExpression', 'evaluated CallExpression', 'evaluated CallExpression'])
        // a function of the program still starts with a step
        expect(shapeOf('function Number() {}\nconst big = [Number("5")]')).toContain('evaluating CallExpression')
    })

    it('starts a method call with its object: no step names the call first', () => {
        expect(shapeOf('const list = [3]\nconst big = [list.includes(3)]')).not.toContain('evaluating CallExpression')
        // each link of a chain, read from left to right
        expect(shapeOf('const text = " a b "\nconsole.log(text.trim().split(" ").join("-"))')).toEqual([
            'executing VariableDeclaration', 'executed VariableDeclaration', 'executing ExpressionStatement',
            'evaluated Identifier', 'evaluated CallExpression', 'evaluated CallExpression', 'evaluated CallExpression', 'evaluated CallExpression',
        ])
        // a method of the program's own object too
        expect(shapeOf('const user = { hi() { return 1 } }\nconst all = [user.hi()]')).not.toContain('evaluating CallExpression')
    })

    it('does not start the one value of a console.log line, or the right side of a += line, with a step', () => {
        expect(shapeOf('const a = 1\nconsole.log(a + 2)').slice(2)).toEqual(['executing ExpressionStatement', 'evaluated Identifier', 'evaluated BinaryExpression', 'evaluated CallExpression'])
        expect(shapeOf('const a = 1\nconsole.log("Sum:", a + 2)')).not.toContain('evaluating BinaryExpression')
        expect(shapeOf('let a = 1\na += a * 2').slice(2)).toEqual(['executing ExpressionStatement', 'evaluated Identifier', 'evaluated BinaryExpression', 'evaluated AssignmentExpression'])
        // two values to work out: the second one starts with its step, so the order shows
        expect(shapeOf('const a = 1\nconsole.log(a + 2, a * 2)').filter(step => step === 'evaluating BinaryExpression')).toHaveLength(1)
        // a call in there says why it runs first
        expect(shapeOf('function two() { return 2 }\nconsole.log(two())')).toContain('evaluating CallExpression')
    })

    it('still works a minus out when it is not in front of a number', () => {
        expect(shapeOf('let a = -"2"')).toContain('evaluated UnaryExpression')
        expect(lastOf(runEngine('let a = -"2" + -3 - -4n.toString().length')).memorySnapshot.scopes[0].variables.a.value).toEqual({ type: 'primitive', value: -4 })
    })

    it('makes a regular expression in one step at the start of a line, and in two after another part', () => {
        expect(shapeOf('let a = /x/')).toEqual(['executing VariableDeclaration', 'evaluated Literal', 'executed VariableDeclaration'])
        expect(shapeOf('let a = 1\nlet b = [a, /x/]').filter(step => step.endsWith('Literal'))).toEqual(['evaluating Literal', 'evaluated Literal'])
    })

    it('starts the first part of a line, and of a part that has just started, without a step of its own', () => {
        // (a + 1) is the first part of the line, a * 2 comes after it
        expect(shapeOf('const a = 1\nconst b = (a + 1) * (a * 2)').slice(2)).toEqual([
            'executing VariableDeclaration', 'evaluated Identifier', 'evaluated BinaryExpression',
            'evaluating BinaryExpression', 'evaluated Identifier', 'evaluated BinaryExpression',
            'evaluated BinaryExpression', 'executed VariableDeclaration',
        ])
        // list[a] is the first part of a + ..., which starts in the middle of the line
        const shape = shapeOf('const a = 1\nconst list = [1, 2]\nconsole.log(a * 2, list[a] + 1)')
        expect(shape.filter(step => step.startsWith('evaluating'))).toEqual(['evaluating BinaryExpression'])
        // the one value of a line starts with the step of the line, wherever it stands in it
        expect(shapeOf('const a = 1\nconst list = [1, 2]\nconsole.log(a, list[a] + 1)').filter(step => step.startsWith('evaluating'))).toEqual([])
        // the test of a loop starts with a step in every round
        expect(shapeOf('let n = 0\nwhile (n < 1) n++').filter(step => step === 'evaluating BinaryExpression')).toHaveLength(2)
        // a call of the program's own function says why it runs first
        expect(shapeOf('function two() { return 2 }\nconst list = [two()]')).toContain('evaluating CallExpression')
    })

    it('shows a written value that is a test or the answer of an arrow function', () => {
        expect(shapeOf('while (true) { break }').slice(1, 3)).toEqual(['evaluating Literal', 'evaluated Literal'])
        expect(shapeOf('let a = 1 ? 2 : 3').filter(step => step.endsWith('Literal'))).toEqual(['evaluating Literal', 'evaluated Literal'])
        expect(shapeOf('const five = () => -5\nfive()').filter(step => /^eval.*(Literal|Unary)/.test(step))).toEqual(['evaluating UnaryExpression', 'evaluated UnaryExpression'])
    })

    it('ends a line that is only an expression with the step of the expression', () => {
        expect(shapeOf('let a = 1\na = 2').slice(2)).toEqual(['executing ExpressionStatement', 'evaluated AssignmentExpression'])
    })

    it('starts the expression that is a whole line with the step of the line', () => {
        expect(shapeOf('let a = 1\na++\nString(a)').slice(2)).toEqual([
            'executing ExpressionStatement', 'evaluated UpdateExpression',
            'executing ExpressionStatement', 'evaluated Identifier', 'evaluated CallExpression',
        ])
        // not when it is a part of a line
        expect(shapeOf('let a = 1\nlet b = a + a++')).toContain('evaluating UpdateExpression')
        expect(shapeOf('let a = 1\na = a + a++')).toContain('evaluating UpdateExpression')
    })

    it('ends a chain of else if with one step, of the first if', () => {
        const steps = runEngine('let a = 3, b\nif (a > 5) b = 1\nelse if (a > 2) b = 2\nelse if (a > 1) b = 3\nelse b = 4\nif (a) { if (b) a = 0 }')
        const ends = steps.filter(step => step.type === 'executed' && step.node.type === 'IfStatement').map(step => (step.node as { range?: [number, number] }).range?.[0])
        // the chain, then the two ifs inside each other: those are no chain
        expect(ends).toEqual([13, 94, 85])
    })

    it('reads a variable in one step', () => {
        expect(shapeOf('let a = 1\nlet b = a').slice(2)).toEqual(['executing VariableDeclaration', 'evaluated Identifier', 'executed VariableDeclaration'])
    })

    it('takes no step for a name built into JavaScript, or for a function read from it', () => {
        expect(shapeOf('let a = undefined\nlet b = Math\nlet c = Math.max(1, NaN)').filter(step => step.startsWith('eval'))).toEqual(['evaluated CallExpression'])
        expect(shapeOf('console.log(1)')).toEqual(['executing ExpressionStatement', 'evaluated CallExpression'])
        // a value of a built-in that is no function is worked out in two steps
        expect(shapeOf('let a = Math.PI').slice(1, -1)).toEqual(['evaluated MemberExpression'])
        // a variable of the program with the name of a built-in is a variable like any other
        expect(shapeOf('function f(undefined, Math) { return [undefined, Math.max] }\nf(1, { max: 2 })').filter(step => /Identifier|Member/.test(step))).toEqual(['evaluated Identifier', 'evaluated Identifier', 'evaluated Identifier', 'evaluated MemberExpression'])
    })

    it('reads a property with a written name in one step, after its object', () => {
        const code = 'const user = { name: "Ana", tags: [] }\n'
        expect(shapeOf(`${code}let a = user.name`).slice(-3, -1)).toEqual(['evaluated Identifier', 'evaluated MemberExpression'])
        // a name that has to be worked out starts with a step
        expect(shapeOf(`${code}let a = [user, user["na" + "me"]]`).slice(-7, -2)).toEqual(['evaluating MemberExpression', 'evaluated Identifier', 'evaluating BinaryExpression', 'evaluated BinaryExpression', 'evaluated MemberExpression'])
        // a built-in function that is about to be called takes no step
        expect(shapeOf(`${code}user.tags.push(1)`).slice(-4)).toEqual(['executing ExpressionStatement', 'evaluated Identifier', 'evaluated MemberExpression', 'evaluated CallExpression'])
        // a function of the program does
        expect(shapeOf('const user = { hi() {} }\nuser.hi()').slice(-7, -4)).toEqual(['executing ExpressionStatement', 'evaluated Identifier', 'evaluated MemberExpression'])
    })

    it('shows a built-in name that is a test, and globalThis', () => {
        expect(shapeOf('if (undefined) {}').slice(1, 3)).toEqual(['evaluating Identifier', 'evaluated Identifier'])
        expect(shapeOf('let a = globalThis').slice(1, -1)).toEqual(['evaluated Identifier'])
    })

    it('sets up no names for a function that has none', () => {
        const steps = runEngine('function f() { return 1 }\nf()')
        const opened = steps.findIndex(step => step.memoryChange.type === 'push_scope' && step.memoryChange.kind === 'function')
        expect(steps[opened + 1].type).toBe('executing')
    })
})

describe('a function call', () => {
    const steps = runEngine('function add(a, b) { return a + b }\nlet r = add(2, 3)')
    const call = steps.findIndex(step => step.type === 'function_call')

    it('puts the arguments, their count and the function on memval for the views', () => {
        const memval = steps[call].memorySnapshot.memval
        expect(memval.slice(-4)).toEqual([
            { type: 'primitive', value: 2 },
            { type: 'primitive', value: 3 },
            { type: 'primitive', value: 2 },
            { type: 'reference', ref: 0 },
        ])
    })

    it('opens the function\'s scope, then gives each parameter its value', () => {
        expect(typesOf(steps.slice(call, call + 3))).toEqual(['function_call', 'push_scope', 'hoisting'])
        const hoisting = steps[call + 2]
        expect(hoisting.memoryChange).toMatchObject({
            type: 'declaration',
            declarations: [
                { variableName: 'a', declarationType: 'param', initialValue: { type: 'primitive', value: 2 } },
                { variableName: 'b', declarationType: 'param', initialValue: { type: 'primitive', value: 3 } },
            ],
        })
    })

    it('gives the answer back with a return, then closes the scope', () => {
        const returned = steps.findIndex(step => step.type === 'executed' && step.bubbleUp === 'return')
        expect(typesOf(steps.slice(returned, returned + 3))).toEqual(['executed', 'pop_scope', 'evaluated'])
        expect(steps[returned + 2].bubbleUp).toBe('return')
        expect(steps[returned + 2].memorySnapshot.memval.slice(-1)).toEqual([{ type: 'primitive', value: 5 }])
    })
})

describe('where a name is found', () => {
    it('says which running scope holds the name read', () => {
        const steps = runEngine('let x = 1\nfunction f() { let y = 2; return x + y }\nf()')
        const reads = steps.filter(step => step.type === 'evaluated' && step.lookup)
        expect(reads.map(step => [step.lookup?.name, step.lookup?.scopeIndex])).toEqual([
            ['f', 0],
            ['x', 0],
            ['y', 1],
        ])
    })

    it('says -1 for a name kept alive by a closure after its scope ended', () => {
        const steps = runEngine('function make() { let n = 5; return () => n }\nconst get = make()\nget()')
        const read = steps.filter(step => step.lookup?.name === 'n')
        expect(read.map(step => step.lookup?.scopeIndex)).toEqual([-1])
    })

    it('writes to the variable a closure sees, not to a caller\'s variable of the same name', () => {
        const steps = runEngine('let n = 0\nconst bump = () => { n = n + 1 }\nfunction caller() { let n = 100; bump() }\ncaller()')
        const last = steps[steps.length - 1].memorySnapshot.scopes[0].variables
        expect(last.n.value).toEqual({ type: 'primitive', value: 1 })
    })
})

describe('errors in the steps', () => {
    it('ends with a throw and shows the error in the console when nothing catches it', () => {
        const steps = runEngine('let a = 1\nnull.x')
        const last = steps[steps.length - 1]
        expect(last.bubbleUp).toBe('throw')
        expect(last.consoleAdded).toEqual([
            { type: 'error', values: [{ type: 'primitive', value: "Uncaught TypeError: Cannot read properties of null (reading 'x')" }] },
        ])
    })

    it('shows nothing in the console for a caught error', () => {
        const steps = runEngine('try { missing } catch (e) {}')
        expect(steps.flatMap(step => step.consoleAdded ?? [])).toEqual([])
    })

    it('gives catch the thrown value once, as its parameter', () => {
        const steps = runEngine('try { throw "x" } catch (e) { }')
        const hoisting = steps.find(step => step.type === 'hoisting' && step.memoryChange.type === 'declaration' && step.memoryChange.declarations.length)
        expect(hoisting?.memoryChange).toMatchObject({ declarations: [{ variableName: 'e', initialValue: { type: 'primitive', value: 'x' } }] })
    })

    it('stops a run whose steps keep more of memory than there is room for', () => {
        // Every push keeps the whole list again, so 300 pushes keep about 45,000 values.
        const code = 'let list = []\nfor (let i = 0; i < 300; i++) {\n  list.push(i)\n}'
        const stopped = runEngine(code, { memoryBudget: 20000 })
        expect(stopped[stopped.length - 1].stopped).toMatchObject({ reason: 'memory' })
        expect(MEMORY_BUDGET).toBeGreaterThan(45000)
        const whole = runEngine(code)
        expect(whole.length).toBeGreaterThan(stopped.length)
        expect(whole[whole.length - 1].stopped).toBeUndefined()
    })

    it('counts what a step keeps, not the steps', () => {
        // A long loop that changes one number keeps little.
        const code = 'let total = 0\nfor (let i = 0; i < 2000; i++) {\n  total = total + i\n}'
        expect(runEngine(code, { memoryBudget: 60000 }).length).toBeGreaterThan(2000)
    })

    it('names a part of JavaScript it cannot run yet', () => {
        expect(() => runEngine('with (Math) { max(1, 2) }')).toThrow("This code uses with, which the simulator can't run.")
    })
})

describe('loops in the steps', () => {
    it('opens one scope for a for loop, and one for each round of its body', () => {
        const steps = runEngine('for (let i = 0; i < 3; i++) { let j = i }')
        expect(scopeKinds(steps)).toEqual(['program', 'loop', 'block', 'block', 'block'])
    })

    it('opens no scope for a block that declares no names', () => {
        const steps = runEngine('var a = 0\nfor (let i = 0; i < 3; i++) { a += i }\nif (a) { var b = a } else { a = 1 }\n{ a++ }')
        expect(scopeKinds(steps)).toEqual(['program', 'loop'])
        // the loop makes room for i in the step that opens it
        expect(steps.filter(step => step.type === 'hoisting').map(step => step.node.type)).toEqual(['Program'])
        const opening = steps.find(step => step.type === 'push_scope' && step.node.type === 'ForStatement')
        expect(opening?.memoryChange).toMatchObject({ type: 'push_scope', kind: 'loop', declarations: [{ variableName: 'i' }] })
        expect(Object.keys(opening?.memorySnapshot.scopes[1].variables ?? {})).toEqual(['i'])
    })

    it('marks break and continue on their steps', () => {
        const steps = runEngine('for (let i = 0; i < 3; i++) { const first = i === 0; if (first) continue; break }')
        expect(steps.filter(step => step.bubbleUp === 'continue' || step.bubbleUp === 'break').map(step => [step.type, step.node.type, step.bubbleUp])).toEqual([
            ['executed', 'ContinueStatement', 'continue'],
            ['pop_scope', 'BlockStatement', 'continue'],
            ['executed', 'BreakStatement', 'break'],
            ['pop_scope', 'BlockStatement', 'break'],
        ])
    })
})

describe('the memory a step keeps', () => {
    it('shares all of it with the step before when nothing changed', () => {
        const steps = runEngine('let a = 1\nlet b = a')
        const lookUp = steps.findIndex(step => step.type === 'executing' && step.index > 4)
        expect(steps[lookUp].memoryChange.type).toBe('none')
        expect(steps[lookUp].memvalChanges).toEqual([])
        expect(steps[lookUp].memorySnapshot).toBe(steps[lookUp - 1].memorySnapshot)
    })

    it('copies only the scope that changed', () => {
        const steps = runEngine('let a = 1\nfunction f() { let b = 2; b = 3 }\nf()')
        const write = steps.findIndex(step => step.memoryChange.type === 'write_variable' && step.memoryChange.variableName === 'b' && step.type === 'evaluated')
        const [before, after] = [steps[write - 1].memorySnapshot, steps[write].memorySnapshot]
        expect(after.scopes[0]).toBe(before.scopes[0])
        expect(after.scopes[1]).not.toBe(before.scopes[1])
        expect(before.scopes[1].variables.b.value).toEqual({ type: 'primitive', value: 2 })
        expect(after.scopes[1].variables.b.value).toEqual({ type: 'primitive', value: 3 })
        expect(after.heap).toBe(before.heap)
    })

    it('copies only the object that changed', () => {
        const steps = runEngine('const a = [1]\nconst b = { n: 1 }\na.push(2)')
        const push = steps.findIndex(step => step.nativeCall === 'Array.prototype.push')
        const [before, after] = [steps[push - 1].memorySnapshot.heap, steps[push].memorySnapshot.heap]
        expect(before[0]).toMatchObject({ elements: [{ value: 1 }] })
        expect(after[0]).toMatchObject({ elements: [{ value: 1 }, { value: 2 }] })
        expect(after[1]).toBe(before[1])
    })

    it('lists the program\'s own objects, and finds the built-ins too', () => {
        const steps = runEngine('const list = [1]\nconst user = {}')
        const { heap } = steps[steps.length - 1].memorySnapshot
        expect(Object.keys(heap)).toEqual(['0', '1'])
        expect(heap[-1].builtin).toBeTruthy()
        let builtins = 0
        for (const ref in heap) if (heap[ref].builtin) builtins++
        expect(builtins).toBeGreaterThan(100)
    })

    it('shows a change to a built-in from that step on, not before', () => {
        const steps = runEngine('const before = 1\nMath.answer = 42\nconst after = Math.answer')
        const write = steps.findIndex(step => step.memoryChange.type === 'write_property')
        const ref = steps[write].memoryChange.type === 'write_property' ? steps[write].memoryChange.ref : 0
        expect(ref).toBeLessThan(0)
        expect(steps[write - 1].memorySnapshot.heap[ref].properties.answer).toBeUndefined()
        expect(steps[write].memorySnapshot.heap[ref].properties.answer).toEqual({ type: 'primitive', value: 42 })
        expect(steps[steps.length - 1].memorySnapshot.heap[ref].properties.answer).toEqual({ type: 'primitive', value: 42 })
    })

    it('says what a step printed on that step only', () => {
        const steps = runEngine('console.log("a")\nlet x = 1\nconsole.log("b", x)')
        const prints = steps.filter(step => step.consoleAdded)
        expect(prints.map(step => step.nativeCall)).toEqual(['console.log', 'console.log'])
        expect(prints[1].consoleAdded).toEqual([
            { type: 'log', values: [{ type: 'primitive', value: 'b' }, { type: 'primitive', value: 1 }] },
        ])
    })
})
