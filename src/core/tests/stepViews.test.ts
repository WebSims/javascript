import { describe, expect, it } from 'vitest'
import { StepView, buildStepViews, createStepViews } from '@/core/stepViews'
import { Call, getCallAt } from '@/core/runTree'
import { runEngine } from '@/core/tests/run'

const FIBONACCI = `function fib(n) {
  if (n <= 1) {
    return n
  }
  return fib(n - 1) + fib(n - 2)
}

let result = fib(4)
`

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)

describe('step views of fib(4)', () => {
    const views = viewsOf(FIBONACCI)
    const sentences = views.map(view => view.sentence)
    const findView = (sentence: string) => {
        const view = views.find(item => item.sentence === sentence)
        if (!view) throw new Error(`No step says: ${sentence}`)
        return view
    }

    it('gives every engine step one sentence', () => {
        expect(views).toHaveLength(runEngine(FIBONACCI).length)
        expect(sentences.every(sentence => sentence.length > 0)).toBe(true)
        expect(sentences[sentences.length - 1]).toBe('Done! result is 3.')
    })

    it('stacks one layer per call, up to 5 deep', () => {
        const newLayers = sentences.filter(sentence => sentence.startsWith('A new card opens for'))
        expect(newLayers).toHaveLength(9)
        expect(Math.max(...views.map(view => view.layers.length))).toBe(5)
        expect(views[views.length - 1].layers.map(layer => layer.title)).toEqual(['Main program'])
    })

    it('marks the layers behind as waiting for the call in front of them', () => {
        const view = findView('A new card opens for fib(3). fib(4) waits for its answer.')
        expect(view.layers.map(layer => [layer.title, layer.status, layer.waitingFor])).toEqual([
            ['Main program', 'waiting', 'fib(4)'],
            ['fib(4)', 'waiting', 'fib(3)'],
            ['fib(3)', 'running', undefined],
        ])
    })

    it('rewrites the code in place as parts get values', () => {
        const view = findView('Back in fib(4): fib(3) is replaced by its answer, 2.')
        const fib4 = view.layers[view.layers.length - 1]
        expect(fib4.line).toBe('return 2 + fib(n - 2)')
        expect(fib4.subs.map(sub => sub.text)).toEqual(['2'])
    })

    it('gives each layer its own memory', () => {
        const view = findView('fib(2) gets its own memory: n = 2. fib(3) keeps its own n.')
        const memory = view.layers.map(layer => layer.memory.map(cell => `${cell.name}=${cell.value || 'empty'}`))
        expect(memory).toEqual([['fib=function', 'result=empty'], ['n=4'], ['n=3'], ['n=2']])
        expect(view.layers[3].memory[0].changed).toBe(true)
    })

    it('lights up the variable being read, in the layer that owns it', () => {
        const view = findView('fib is a function, found in the main program\'s memory.')
        expect(view.layers[0].memory.find(cell => cell.name === 'fib')?.read).toBe(true)
    })

    it('closes a finished layer and passes its answer back', () => {
        const view = findView('The fib(1) card is finished. Its answer, 1, goes back to fib(2).')
        expect(view.leaving?.title).toBe('fib(1)')
        expect(view.leaving?.status).toBe('returning')
        expect(view.layers[view.layers.length - 1].status).toBe('running')
    })

    it('keeps the focus on the call while its answer comes back', () => {
        const view = findView('The fib(1) card is finished. Its answer, 1, goes back to fib(2).')
        const fib2 = view.layers[view.layers.length - 1]
        expect(fib2.focus && FIBONACCI.slice(fib2.focus[0], fib2.focus[1])).toBe('fib(n - 1)')
        expect(view.flights).toEqual([{
            kind: 'answer',
            text: '1',
            type: 'number',
            ref: undefined,
            from: { layerId: view.leaving?.id, place: 'code', range: view.leaving?.subs[0].range },
            to: { layerId: fib2.id, place: 'code', range: fib2.focus },
        }])
    })

    it('puts the answer in place of the call as soon as the layer closes', () => {
        const view = findView('The fib(1) card is finished. Its answer, 1, goes back to fib(2).')
        const fib2 = view.layers[view.layers.length - 1]
        expect(fib2.subs).toContainEqual({ range: fib2.focus, text: '1', type: 'number', ref: undefined })
        const next = views[view.index + 1]
        expect(next.sentence).toBe('Back in fib(2): fib(1) is replaced by its answer, 1.')
    })

    it('shows where the answer of a finished layer comes from', () => {
        const view = findView('fib(1) is done. It gives back 1.')
        const fib1 = view.layers[view.layers.length - 1]
        expect(view.flights).toEqual([{
            kind: 'answer',
            text: '1',
            type: 'number',
            ref: undefined,
            from: { layerId: fib1.id, place: 'code', range: fib1.subs[0].range },
            to: { layerId: fib1.id, place: 'result' },
        }])
    })

    it('hands each argument from the call to the new layer\'s memory', () => {
        const view = findView('fib(3) gets its own memory: n = 3. fib(4) keeps its own n.')
        const [fib4, fib3] = view.layers.slice(1)
        expect(view.flights).toHaveLength(1)
        expect(view.flights[0]).toMatchObject({
            text: '3',
            kind: 'argument',
            from: { layerId: fib4.id, place: 'summary' },
            to: { layerId: fib3.id, place: 'memory', name: 'n' },
        })
    })

    it('makes all the variables of the program together, with no value on its way', () => {
        const view = views.find(item => item.sentence.startsWith('First, the computer reads all the code.'))
        expect(view?.flights).toEqual([])
        expect(view?.layers[0].memory.map(cell => [cell.name, cell.type, cell.changed, cell.isMade])).toEqual([['fib', 'function', true, true], ['result', 'empty', true, true]])
    })

    it('does not say that a variable is made when a line puts a value in it', () => {
        const written = views.flatMap(view => view.layers.flatMap(layer => layer.memory)).filter(cell => cell.name === 'result' && cell.changed && cell.type !== 'empty')
        expect(written.length).toBeGreaterThan(0)
        expect(written.some(cell => cell.isMade)).toBe(false)
    })

    it('marks the program as done at the end', () => {
        expect(views[views.length - 1].layers.map(layer => layer.status)).toEqual(['done'])
    })
})

describe('step views with objects', () => {
    it('puts objects and arrays on the shared layer, in code order', () => {
        const views = viewsOf('const user = { name: "Ana", age: 30 }\nconst scores = [7, 9]')
        const last = views[views.length - 1]
        expect(last.objects.map(object => [object.type, object.entries.map(entry => `${entry.key}=${entry.text}`)])).toEqual([
            ['object', ['name="Ana"', 'age=30']],
            ['array', ['0=7', '1=9']],
        ])
        const user = last.layers[0].memory.find(cell => cell.name === 'user')
        expect(user?.type).toBe('object')
    })

    it('says what type every value is', () => {
        const code = 'const user = { name: "Ana", age: 30, isNew: true, pet: null }\nconst scores = [7, 9]\nlet later\nfunction greet() {}'
        const views = viewsOf(code)
        const last = views[views.length - 1]
        expect(last.objects[0].entries.map(entry => entry.type)).toEqual(['string', 'number', 'boolean', 'null'])
        expect(last.layers[0].memory.map(cell => `${cell.name}:${cell.type}`)).toEqual(
            expect.arrayContaining(['user:object', 'scores:array', 'later:undefined', 'greet:function']),
        )
        expect([...createStepViews(runEngine(code), code).types].sort()).toEqual(['array', 'boolean', 'function', 'null', 'number', 'object', 'string', 'undefined'])
    })

    it('gives a value that points to an object the ref of that object', () => {
        const views = viewsOf('const user = { name: "Ana" }\nconst same = user')
        const last = views[views.length - 1]
        const [user, same] = ['user', 'same'].map(name => last.layers[0].memory.find(cell => cell.name === name))
        expect(user?.ref).toBe(last.objects[0].ref)
        expect(same?.ref).toBe(user?.ref)
    })

    it('marks the property that a step just wrote', () => {
        const views = viewsOf('const user = { name: "Ana" }\nuser.age = 30')
        const written = views.filter(view => view.objects.some(object => object.entries.some(entry => entry.changed)))
        expect(written).toHaveLength(1)
        expect(written[0].objects[0].entries.filter(entry => entry.changed).map(entry => entry.key)).toEqual(['age'])
    })

    it('leaves an assignment as code and only replaces its right side', () => {
        const code = 'let total = 1\ntotal = total + 2'
        const views = viewsOf(code)
        const last = views[views.length - 1].layers[0]
        expect(last.line).toBe('total = 3')
    })
})

describe('step views of loops, jumps and errors', () => {
    const sentencesOf = (code: string) => viewsOf(code).map(view => view.sentence)

    it('says once that a loop ends', () => {
        // the test already says it
        expect(sentencesOf('let n = 0\nwhile (n < 1) { n++ }').slice(-3, -1)).toEqual(['Is 1 less than 1? No, so it is false. The loop ends after 1 round.', 'Go on with the line after the loop.'])
        // a break does not
        expect(sentencesOf('while (true) { break }').slice(-3, -1)).toEqual(['The while loop stops here, in round 1.', 'The loop is finished. Go to the next line.'])
        // a function still uses the loop's variable: it is not gone
        expect(sentencesOf('let f\nfor (let i = 0; i < 1; i++) { f = () => i }').filter(sentence => sentence.includes('gone from memory'))).toEqual([])
    })

    it('ends a chain of else if in one step', () => {
        const sentences = sentencesOf('const n = 7\nlet size\nif (n > 10) { size = "big" } else if (n > 5) { size = "medium" } else { size = "small" }')
        expect(sentences.filter(sentence => sentence.startsWith('Next: check the'))).toEqual(['Next: check the if. Is its test true or false?', 'Next: check the else if. Is its test true or false?'])
        expect(sentences.filter(sentence => sentence === 'The if is finished. Go to the next line.')).toHaveLength(1)
    })

    it('says what each loop does', () => {
        expect(sentencesOf('let n = 0\nwhile (n < 2) { n++ }')).toContain('Next: a while loop. It repeats while its test is true.')
        expect(sentencesOf('let n = 0\ndo { n++ } while (n < 2)')).toContain('Next: a do-while loop. Round 1 runs right away, with no test. Then the loop repeats while its test is true.')
        expect(sentencesOf('for (const x of [1, 2]) {}')).toContain('Next: go through each item of [1, 2], one at a time.')
        expect(sentencesOf('for (const k in { a: 1 }) {}')).toContain('Next: go through each property name of { a: 1 }, one at a time.')
        expect(sentencesOf('for (let i = 0; i < 1; i++) {}').slice(-3, -1)).toEqual(['The loop is finished. i is gone from memory: it lived only inside the loop.', 'Go on with the line after the loop.'])
        expect(sentencesOf('for (let i = 0, j = 1; i < 1; i++) {}')).toContain('The loop is finished. i and j are gone from memory: they lived only inside the loop.')
    })

    it('shows the loop head as the line while its test is worked out again', () => {
        const code = 'let n = 0\nwhile (n < 2) {\n  n = n + 1\n}'
        const views = viewsOf(code)
        const tests = views.filter(view => view.sentence.startsWith('Is 1 less than 2'))
        expect(tests).toHaveLength(1)
        expect(tests[0].layers[0].line).toBe('while (true)')
    })

    it('gives each item of a for...of to the loop variable', () => {
        expect(sentencesOf('for (const x of [7, 8]) {}').filter(sentence => sentence.startsWith('x now holds'))).toEqual(['x now holds 7.', 'x now holds 8.'])
    })

    it('says what break and continue do', () => {
        const sentences = sentencesOf('for (let i = 0; i < 3; i++) { if (i === 0) continue; break }')
        expect(sentences).toContain('Next: continue. It skips the rest of round 1.')
        expect(sentences).toContain('The rest of round 1 is skipped.')
        expect(sentences).toContain('Next: break. It ends the for loop right away.')
        expect(sentences).toContain('The for loop stops here, in round 2.')
    })

    it('says which error happened, and when nothing catches it', () => {
        const sentences = sentencesOf('let user\nlet name = user.name')
        expect(sentences).toContain("TypeError: Cannot read properties of undefined (reading 'name'). user is undefined: it has no value yet. So there is nothing to read name from.")
        expect(sentences[sentences.length - 1]).toBe("The program stopped: nothing caught the error TypeError: Cannot read properties of undefined (reading 'name').")
        expect(viewsOf('throw "x"').map(view => view.sentence)).toContain('The error is thrown. The code stops here and looks for a catch.')
    })

    it('reads a name from where the function was written, not from its caller', () => {
        const code = 'let x = 1\nfunction show() {\n  return x\n}\nfunction caller() {\n  let x = 2\n  return show()\n}\nlet r = caller()'
        const read = viewsOf(code).find(view => view.sentence === "x is 1, found in the main program's memory.")
        expect(read).toBeDefined()
        expect(read?.flights[0]).toMatchObject({ kind: 'read', text: '1', from: { layerId: 0, place: 'memory', name: 'x' } })
    })

    it('names a method call as the code calls it, with its object', () => {
        const sentences = sentencesOf('const counter = { add(n) { return n + 1 } }\nlet r = counter.add(1)')
        expect(sentences).toContain('Call counter.add(1). Its play button is pressed, and that starts its scroll.')
        expect(sentences).toContain('The counter.add(1) card is finished. Its answer, 2, goes back to the main program.')
    })
})

describe('step views of built-ins and classes', () => {
    const sentencesOf = (code: string) => viewsOf(code).map(view => view.sentence)

    it('says what console.log prints, and keeps the call as code', () => {
        const code = 'const name = "Ana"\nconsole.log("Hi", name, [1, 2])'
        const views = viewsOf(code)
        const print = views.find(view => view.sentence === 'Print Hi Ana [1, 2] on the screen.')
        expect(print).toBeDefined()
        expect(print?.layers[0].line).toBe('console.log("Hi", "Ana", array)')
        expect(views[views.length - 1].output).toEqual(['Hi Ana [1, 2]'])
    })

    it('keeps each printed line as it was when printed', () => {
        const views = viewsOf('const list = [1]\nconsole.log(list)\nlist.push(2)\nconsole.log(list)')
        expect(views[views.length - 1].output).toEqual(['[1]', '[1, 2]'])
    })

    it('names built-in things instead of spelling them out', () => {
        const sentences = sentencesOf('let r = Math.max(2, 7)\nconst list = [1]\nlist.push(r)')
        expect(sentences).toContain('Math.max(2, 7) is 7: the biggest of the numbers.')
        expect(sentences).toContain('push adds 7 to the end of list. It now has 2 items.')
        expect(sentencesOf('const list = [1]\nconst add = list.push')).toContain('list.push is a function built into JavaScript.')
        // a name built into JavaScript, and a function read from it, take no step
        expect(sentences.filter(sentence => sentence.includes('Math'))).toEqual(['Next: put the value of Math.max(2, 7) in r.', 'Math.max(2, 7) is 7: the biggest of the numbers.'])
    })

    it('does not draw built-in objects or prototypes as the program\'s own', () => {
        const views = viewsOf('class A { m() {} }\nfunction F() {}\nF.prototype.x = 1\nconst a = new A()\nlet m = Math')
        const last = views[views.length - 1]
        expect(last.objects).toHaveLength(1)
        const cell = last.layers[0].memory.find(item => item.name === 'm')
        expect(cell).toMatchObject({ value: 'Math', ref: undefined })
    })

    it('opens a card for each call that map makes, and sends the answer back to map', () => {
        const code = 'const doubled = [1, 2].map(n => n * 2)'
        const sentences = sentencesOf(code)
        expect(sentences).toContain('map takes the first item, 1, and calls function(1). The main program waits until map is done.')
        expect(sentences).toContain('The function(1) card is finished. map puts its answer, 2, in the new array.')
        expect(sentences).toContain('map is done. It made a new array from the answers: [2, 4].')
        expect(sentences[sentences.length - 1]).toBe('Done! doubled is [2, 4].')
    })

    it('names a callback by the name it was passed with', () => {
        const sentences = sentencesOf('function square(n) { return n * n }\nconst r = [3].map(square)')
        expect(sentences).toContain('map takes the first item, 3, and calls square(3). The main program waits until map is done.')
    })

    it('says what a class and its fields do', () => {
        const code = 'class Counter {\n  count = 0\n  constructor(start) { this.count = start }\n}\nconst c = new Counter(5)'
        const sentences = sentencesOf(code)
        expect(sentences).toContain('Next: make the class Counter.')
        expect(sentences).toContain('The class Counter is ready: a plan for making objects.')
        expect(sentences).toContain('new Counter(5) makes a new, empty object. The constructor of Counter fills it. The main program waits.')
        expect(sentences).toContain('Next: give the new object its field count.')
        expect(sentences).toContain('count is set to 0.')
        expect(sentences[sentences.length - 1]).toBe('Done! c is { count: 5 }.')
    })

    it('sets the fields of a class without a constructor in their own block', () => {
        const sentences = sentencesOf('class Box { items = [] }\nconst b = new Box()')
        expect(sentences).toContain('Set up the fields of the new object.')
        expect(sentences).toContain('The fields are set.')
    })

    it('names super() and call() after what they run', () => {
        const sentences = sentencesOf('class A { constructor(x) { this.x = x } }\nclass B extends A { constructor() { super(1) } }\nconst b = new B()\nfunction hi(greeting) { return greeting + this.x }\nlet r = hi.call(b, "x is ")')
        expect(sentences).toContain('super(1) runs the constructor of A on the same new object. new B() waits.')
        expect(sentences).toContain('A is a class in memory.')
        expect(sentences).toContain('Call hi("x is "). Its play button is pressed, and that starts its scroll.')
    })
})

const COUNTER = `function makeCounter() {
  let count = 0
  return function () {
    count = count + 1
    return count
  }
}

const counter = makeCounter()
counter()
counter()
`

describe('memory that a function keeps alive (a closure)', () => {
    const steps = runEngine(COUNTER)
    const run = createStepViews(steps, COUNTER)
    const views = steps.map((_, index) => run.at(index) as StepView)
    const maker = [...run.tree.calls.values()].find(call => call.title === 'makeCounter()') as Call
    const findView = (start: string) => {
        const view = views.find(item => item.sentence.startsWith(start))
        if (!view) throw new Error(`No step says: ${start}`)
        return view
    }
    const keptAt = (view: StepView) => view.kept.get(maker.id)

    it('says that the memory stays alive when the call ends', () => {
        const closing = findView('The makeCounter() card is finished')
        expect(closing.sentence).toBe('The makeCounter() card is finished, but its memory stays alive: a function made here can still use count.')
        expect(closing.leaving?.keptFor).toEqual([])
        expect(closing.leaving?.memory).toMatchObject([{ name: 'count', value: '0', kept: 0 }])
    })

    it('does not say so for a call whose memory nobody can use', () => {
        const closing = views.filter(view => view.sentence.startsWith('The counter() card is finished.'))
        expect(closing).toHaveLength(2)
        closing.forEach(view => {
            expect(view.sentence).not.toContain('stays alive')
            expect(view.leaving?.keptFor).toBeUndefined()
        })
    })

    it('keeps showing the kept variable with the value it has now', () => {
        const values = views.map(view => keptAt(view)?.cells[0].value)
        expect(values.slice(0, maker.lastStep + 1).every(value => value === undefined)).toBe(true)
        expect([...new Set(values.slice(maker.lastStep + 1))]).toEqual(['0', '1', '2'])
        expect(keptAt(views[views.length - 1])?.cells).toMatchObject([{ name: 'count', value: '2', type: 'number', kept: 0 }])
    })

    it('names the variable that holds the function', () => {
        expect(keptAt(findView('The makeCounter() card is finished'))?.users).toEqual([])
        expect(keptAt(findView('counter now holds a function.'))?.users).toEqual(['counter'])
    })

    it('marks the function as the one that keeps this memory', () => {
        const view = findView('counter now holds a function.')
        expect(view.layers[0].memory.find(cell => cell.name === 'counter')).toMatchObject({ type: 'function', keeps: 0 })
        expect(view.layers[0].memory.find(cell => cell.name === 'makeCounter')?.keeps).toBeUndefined()
    })

    it('flies a value that is read from the kept memory to the code', () => {
        const view = findView('count is 0, found in the memory kept from makeCounter().')
        expect(view.flights).toHaveLength(1)
        expect(view.flights[0]).toMatchObject({ kind: 'read', text: '0', from: { layerId: maker.id, place: 'memory', name: 'count' } })
        expect(view.flights[0].to.layerId).toBe(view.layers[1].id)
        expect(keptAt(view)?.cells[0]).toMatchObject({ read: true, changed: false })
    })

    it('flies a value that is written from the code to the kept memory', () => {
        const view = findView('count now holds 1, in the memory kept from makeCounter().')
        expect(view.flights).toHaveLength(1)
        expect(view.flights[0]).toMatchObject({ kind: 'write', text: '1', to: { layerId: maker.id, place: 'memory', name: 'count' } })
        expect(keptAt(view)?.cells[0]).toMatchObject({ value: '1', changed: true })
    })

    it('says which kept memory the running call can use', () => {
        const view = findView('A new card opens for counter().')
        expect(view.layers[1].uses).toEqual([maker.id])
        expect(view.layers[0].uses).toBeUndefined()
    })

    it('is the very same memory at steps that leave it alone, so its card is not drawn again', () => {
        const done = views[views.length - 1]
        expect(keptAt(done)).toBe(keptAt(views[views.length - 2]))
    })

    it('shows the finished call with its memory as it is now', () => {
        const done = views[views.length - 1]
        const card = getCallAt(run, done, maker.id)
        expect(card?.status).toBe('done')
        expect(card?.keptFor).toEqual(['counter'])
        expect(card?.memory).toMatchObject([{ name: 'count', value: '2', kept: 0 }])
        expect(getCallAt(run, done, maker.id)).toBe(card)
    })

    it('gives every step the same view when asked in any order', () => {
        const again = createStepViews(steps, COUNTER)
        for (let index = steps.length - 1; index >= 0; index -= 7) expect(again.at(index)).toEqual(views[index])
    })
})

describe('other shapes of kept memory', () => {
    const runOf = (code: string) => {
        const steps = runEngine(code)
        const run = createStepViews(steps, code)
        return { run, views: steps.map((_, index) => run.at(index) as StepView) }
    }

    it('gives two calls of the same function a memory of their own', () => {
        const { run, views } = runOf('function make(n) { return () => n }\nconst a = make(1)\nconst b = make(2)\nlet r = b()')
        const done = views[views.length - 1]
        const [first, second] = [...run.tree.calls.values()].filter(call => call.title.startsWith('make('))
        expect(done.kept.get(first.id)).toMatchObject({ users: ['a'], cells: [{ name: 'n', value: '1', kept: 0 }] })
        expect(done.kept.get(second.id)).toMatchObject({ users: ['b'], cells: [{ name: 'n', value: '2', kept: 1 }] })
        expect(done.layers[0].memory.filter(cell => cell.keeps !== undefined).map(cell => [cell.name, cell.keeps])).toEqual([['a', 0], ['b', 1]])
        const read = views.find(view => view.sentence.startsWith('n is 2, found in the memory kept from make(2).'))
        expect(read?.flights[0].from).toMatchObject({ layerId: second.id, place: 'memory', name: 'n' })
    })

    it('names the methods that share one kept memory', () => {
        const { run, views } = runOf('function make() { let n = 0; return { up() { n++; return n }, reset() { n = 0 } } }\nconst counter = make()\ncounter.up()')
        const maker = [...run.tree.calls.values()].find(call => call.title === 'make()') as Call
        expect(views[views.length - 1].kept.get(maker.id)).toMatchObject({ users: ['up', 'reset'], cells: [{ name: 'n', value: '1' }] })
    })

    it('lets go of the memory when no function can use it any more', () => {
        const { run, views } = runOf(COUNTER.replace('const counter', 'let counter') + 'counter = null\n')
        const maker = [...run.tree.calls.values()].find(call => call.title === 'makeCounter()') as Call
        const done = views[views.length - 1]
        // the variable keeps its last value, but nothing marks it as kept
        expect(done.kept.get(maker.id)).toEqual({ users: [], cells: [expect.objectContaining({ name: 'count', value: '2' })] })
        expect(done.kept.get(maker.id)?.cells[0].kept).toBeUndefined()
        const card = getCallAt(run, done, maker.id)
        expect(card?.keptFor).toBeUndefined()
        expect(card?.memory).toMatchObject([{ name: 'count', value: '2' }])
    })

    it('keeps nothing of a call whose function is only used inside it', () => {
        const { views } = runOf('function outer() {\n  function helper(x) { return x * 2 }\n  return helper(3)\n}\nouter()')
        expect(views.every(view => view.kept.size === 0)).toBe(true)
        expect(views.every(view => !view.sentence.includes('stays alive'))).toBe(true)
    })

    it('shows each round\'s own variable of a loop in the memory of the call that still runs', () => {
        const { run, views } = runOf('const jobs = []\nfor (let i = 0; i < 2; i++) {\n  jobs.push(function () {\n    return i\n  })\n}\njobs[1]()')
        const done = views[views.length - 1]
        const kept = done.layers[0].memory.filter(cell => cell.kept !== undefined)
        expect(kept.map(cell => [cell.name, cell.value])).toEqual([['i', '0'], ['i', '1']])
        expect(new Set(kept.map(cell => cell.kept)).size).toBe(2)
        // the main program still runs, so it shows them itself
        expect(done.kept.size).toBe(0)
        // each function carries the mark of its own round
        expect(done.objects[0].entries.map(entry => entry.keeps)).toEqual(kept.map(cell => cell.kept))
        const read = views.find(view => view.sentence === 'i is 1, found in the main program\'s kept memory.')
        expect(read?.flights[0].from).toMatchObject({ layerId: 0, place: 'memory', name: 'i', scope: kept[1].scope })
        // the card has room for the kept variables and the ones of the loop
        expect(run.tree.calls.get(0)?.cellCount).toBe(4)
    })

    it('says so when a block ends and its variables stay alive', () => {
        const { views } = runOf('let get\n{\n  let hidden = 42\n  get = () => hidden\n}\nlet r = get()')
        expect(views.some(view => view.sentence === 'Leave the { } block. The memory of this part stays alive: a function made here can still use hidden.')).toBe(true)
        expect(views[views.length - 1].layers[0].memory.find(cell => cell.name === 'hidden')).toMatchObject({ value: '42', kept: 0 })
    })
})

describe('step views of regular expressions and dates', () => {
    const code = 'const digits = /\\d+/g\nconst found = "a1b22".match(digits)\nconst day = new Date(2024, 2, 10)\nconst late = new Date(2024, 2, 10, 14, 5)\nconst user = { pattern: digits, born: day }\nconst up = "ab".replace(/b/, letter => letter.toUpperCase())'
    const views = viewsOf(code)
    const last = views[views.length - 1]
    const cell = (name: string) => last.layers[0].memory.find(item => item.name === name)

    it('shows them by their text, as one value', () => {
        expect(cell('digits')).toMatchObject({ value: '/\\d+/g', type: 'object', ref: undefined })
        expect(cell('day')).toMatchObject({ value: 'Date 2024-03-10', type: 'object', ref: undefined })
        expect(cell('late')).toMatchObject({ value: 'Date 2024-03-10 14:05', type: 'object', ref: undefined })
    })

    it('does not draw them as objects with properties', () => {
        // The list of matches and the user: the regular expressions and the dates are not among them.
        expect(last.objects.map(item => item.type)).toEqual(['array', 'object'])
        expect(last.objects[1].entries).toMatchObject([
            { key: 'pattern', text: '/\\d+/g', type: 'object' },
            { key: 'born', text: 'Date 2024-03-10', type: 'object' },
        ])
        expect(last.objects[1].entries.every(entry => entry.ref === undefined)).toBe(true)
    })

    it('says what they are in the sentences', () => {
        const sentences = views.map(view => view.sentence)
        // at the start of a line the step of the line says it; after another part it has its own step
        expect(sentences).not.toContain('Read the value /\\d+/g.')
        expect(viewsOf('const text = "a1"\nconst both = [text, /\\d+/g]').map(view => view.sentence)).toContain('Read the value /\\d+/g.')
        expect(sentences).toContain('digits now holds /\\d+/g.')
        expect(sentences).toContain('day now holds Date 2024-03-10.')
        expect(sentences).toContain('replace calls function("b"). The main program waits until replace is done.')
        expect(sentences[sentences.length - 1]).toBe('Done! The program has finished. Its memory shows what each variable holds now.')
    })

    it('shows a big whole number with its n', () => {
        const big = viewsOf('const big = 2n ** 64n')
        expect(big[big.length - 1].sentence).toBe('Done! big is 18446744073709551616n.')
    })
})

describe('step views of a text with holes', () => {
    const sentences = viewsOf('const name = "Ada"\nconst hello = `Hi ${name}`\nconst note = `${name} has ${3 * 2} points`\nconst plain = `Hi`').map(view => view.sentence)

    it('says what became of the text once its holes are filled', () => {
        // the text is the value the line is about: "Next: put the value of…" has named it
        expect(sentences).not.toContain('Work out `Hi ${name}`.')
        expect(sentences).toContain('The hole is filled: the text is "Hi Ada".')
        expect(sentences).toContain('The holes are filled: the text is "Ada has 6 points".')
        expect(sentences.filter(sentence => sentence.includes('filled'))).toHaveLength(2)
    })
})

describe('step views of a tagged template', () => {
    const code = 'function tag(texts, value) {\n  return texts[0] + value\n}\nconst who = "Ana"\nlet a = tag`Hi ${who}`\nlet b = String.raw`a\\n${who}`'
    const views = viewsOf(code)
    const sentences = views.map(view => view.sentence)

    it('opens a card for the tag, like for any call', () => {
        expect(viewsOf('function tag(texts) {\n  return texts[0]\n}\nconsole.log(tag`Hi`)').map(view => view.sentence)).toContain('Get ready to call tag with the pieces of the text.')
        expect(sentences).toContain('Call tag(array, "Ana"). Its play button is pressed, and that starts its scroll.')
        expect(sentences).toContain('tag(array, "Ana") gets its own memory: texts = ["Hi ", ""] and value = "Ana".')
        expect(sentences).toContain('Back in the main program: the call to tag is replaced by its answer, "Hi Ana".')
    })

    it('keeps the pieces of a built-in tag off the stage', () => {
        const last = views[views.length - 1]
        const called = views.find(view => view.sentence.startsWith('tag(array, "Ana") gets its own memory'))
        // tag's pieces are the program's to see. Their raw form and String.raw's pieces are not.
        expect(called?.objects).toHaveLength(1)
        expect(called?.objects[0].entries.map(entry => entry.text)).toEqual(['"Hi "', '""'])
        // Once nothing links to the pieces, they leave the stage.
        expect(last.objects).toHaveLength(0)
        expect(sentences[sentences.length - 1]).toBe('Done! who is "Ana", a is "Hi Ana", b is "a\\\\nAna".')
    })
})

describe('the console beyond console.log', () => {
    const lastOutput = (code: string) => {
        const views = viewsOf(code)
        return views[views.length - 1].output
    }

    it('draws console.table as a table, a row for each item', () => {
        expect(lastOutput('console.table([{ name: "Ana", age: 30 }, { name: "Bo", admin: true }])')).toEqual([[
            '┌─────────┬───────┬─────┬───────┐',
            '│ (index) │ name  │ age │ admin │',
            '├─────────┼───────┼─────┼───────┤',
            '│ 0       │ "Ana" │ 30  │       │',
            '│ 1       │ "Bo"  │     │ true  │',
            '└─────────┴───────┴─────┴───────┘',
        ].join('\n')])
    })

    it('keeps only the asked columns, and puts plain values under Values', () => {
        expect(lastOutput('console.table([{ a: 1, b: 2 }], ["b"])\nconsole.table(["x", 2])')).toEqual([
            ['┌─────────┬───┐', '│ (index) │ b │', '├─────────┼───┤', '│ 0       │ 2 │', '└─────────┴───┘'].join('\n'),
            ['┌─────────┬────────┐', '│ (index) │ Values │', '├─────────┼────────┤', '│ 0       │ "x"    │', '│ 1       │ 2      │', '└─────────┴────────┘'].join('\n'),
        ])
    })

    it('moves the lines of a group in', () => {
        expect(lastOutput('console.group("Totals")\nconsole.log("sum", 3)\nconsole.group()\nconsole.log("deep")\nconsole.groupEnd()\nconsole.groupEnd()\nconsole.log("out")')).toEqual(['Totals', '  sum 3', '    deep', 'out'])
    })

    it('says what each of them does', () => {
        const sentences = viewsOf('console.table([{ a: 1 }])\nconsole.group("G")\nconsole.groupEnd()\nconsole.count()\nconsole.assert(1 > 2, "no")\nconsole.assert(true)\nconsole.time()\nconsole.timeEnd()').map(view => view.sentence)
        expect(sentences).toContain('Print the list as a table on the screen: a row for each item, a column for each property.')
        expect(sentences).toContain('Print G as the name of a group. The lines printed after it are moved in.')
        expect(sentences).toContain('The group ends: the next printed lines are not moved in any more.')
        expect(sentences).toContain('Count one more for this label, and print default: 1 on the screen.')
        expect(sentences).toContain('The check is false, so console.assert prints Assertion failed: no.')
        expect(sentences).toContain('The check is true, so console.assert prints nothing.')
        expect(sentences).toContain('Start a stopwatch. console.timeEnd will print how long it ran.')
        expect(sentences).toContain('Print how long the stopwatch has run: default: 0ms. The clock here only moves while the program waits for a timer.')
    })

    it('prints an error the way it reads, with what the program added to it', () => {
        const views = viewsOf('class MyError extends Error { constructor(m) { super(m); this.code = 7 } }\nconsole.log(new Error("boom"))\nconsole.log([new TypeError("t")], new MyError("x"))')
        expect(views[views.length - 1].output).toEqual(['Error: boom', '[TypeError: t] Error: x { code: 7 }'])
    })
})

describe('instanceof with a class that answers itself', () => {
    it('says who asks, and what the answer is used for', () => {
        const sentences = viewsOf('class Even { static [Symbol.hasInstance](n) { return n % 2 === 0 } }\nconst yes = 2 instanceof Even').map(view => view.sentence)
        expect(sentences).toContain('JavaScript asks the right side of instanceof whether the left side counts as one of its own: it calls [Symbol.hasInstance](2). The main program waits for the answer.')
        expect(sentences).toContain('The [Symbol.hasInstance](2) card is finished. JavaScript uses its answer, true, to answer instanceof.')
        expect(sentences).toContain('2 instanceof Even is true.')
    })
})

describe('this without an object', () => {
    it('says that this is the global object, and why', () => {
        const sentences = viewsOf('const user = { name: "Ana", greet() { return this.name } }\nconst greet = user.greet\ngreet()\nconst same = this === globalThis\nconst arrow = () => this\narrow()').map(view => view.sentence)
        expect(sentences).toContain('this is the global object here, globalThis: greet() was called on its own, not as a method of an object.')
        expect(sentences).toContain('this is the global object here, globalThis: the main program works on no object.')
        expect(sentences).toContain('this is the global object here, globalThis: an arrow function uses the this of the code around it, and that code works on no object. The arrow function gives that back.')
        expect(sentences).toContain('globalThis is the global object: its properties are the names all the code knows, like console, and the variables the main program makes with var.')
    })

    it('shows a write to the global object as a variable of the main program', () => {
        const views = viewsOf('function Counter() { this.count = 0 }\nCounter()')
        const write = views.find(view => view.sentence === 'this is the global object, so count is a variable of the main program: it now holds 0.')
        expect(write?.flights.map(flight => [flight.kind, flight.to])).toEqual([['write', { layerId: 0, place: 'memory', name: 'count', scope: 0 }]])
    })
})

describe('empty places of an array', () => {
    const CODE = 'const list = [1, , 3]\nlist[5] = 6\ndelete list[0]\nconsole.log(list)\nconst got = list[1]\nlist.length = 8\nlist.length = 2\nlist.length = 0\nconst seats = Array(2)\nseats.forEach(seat => console.log(seat))\nconst user = { age: 3 }\ndelete user.age'

    it('writes an empty place as the console does', () => {
        const views = viewsOf(CODE)
        const sentences = views.map(view => view.sentence)
        expect(sentences).toContain('A new array is made: [1, empty, 3].')
        expect(sentences).toContain('Print [empty × 2, 3, empty × 2, 6] on the screen.')
        expect(sentences).toContain('Array(2) is [empty × 2].')
        expect(views[views.length - 1].output).toContain('[empty × 2, 3, empty × 2, 6]')
    })

    it('says what a write, a new length and delete do to the places', () => {
        const sentences = viewsOf(CODE).map(view => view.sentence)
        expect(sentences).toContain('list[5] now holds 6. Nothing was put in places 3 and 4: they stay empty.')
        expect(sentences).toContain('list[0] is taken out. Place 0 stays, empty: the array keeps its length, 6.')
        expect(sentences).toContain('list.length now holds 8. The array gets longer: places 6 and 7 are empty.')
        expect(sentences).toContain('list.length now holds 2. The array is cut: it keeps its first 2 items.')
        expect(sentences).toContain('list.length now holds 0. The array loses all its items.')
        expect(sentences).toContain('user.age is taken out of the object.')
    })

    it('says why a read gives undefined, and lets no value fly from the empty row', () => {
        const read = viewsOf(CODE).find(view => view.sentence === 'list[1] is undefined: place 1 of the array is empty.')
        expect(read?.flights).toEqual([])
    })

    it('says that forEach and map pass over the empty places', () => {
        const sentences = viewsOf(CODE).map(view => view.sentence)
        expect(sentences).toContain('forEach is done. It gives nothing back. It passed over the empty places.')
        expect(viewsOf('const twice = [1, , 3].map(n => n * 2)').map(view => view.sentence)).toContain('map is done. It made a new array from the answers: [2, empty, 6]. It passed over the empty places.')
        const full = viewsOf('[1, 2].forEach(n => n)').map(view => view.sentence)
        expect(full[full.length - 2]).toBe('forEach is done. It gives nothing back.')
    })

    it('draws an empty place as a row without a value', () => {
        const views = viewsOf('const list = [1, , 3]\ndelete list[2]\nlist[1] = 2')
        const rowsAt = (sentence: string) => views.find(view => view.sentence.startsWith(sentence))?.objects[0].entries.map(entry => [entry.key, entry.text, entry.isEmpty ?? false, entry.changed])
        expect(rowsAt('A new array is made')).toEqual([['0', '1', false, false], ['1', 'empty', true, false], ['2', '3', false, false]])
        expect(rowsAt('list[2] is taken out')).toEqual([['0', '1', false, false], ['1', 'empty', true, false], ['2', 'empty', true, true]])
        expect(views.find(view => view.sentence.startsWith('list[2] is taken out'))?.objects[0].entries[2].was).toMatchObject({ text: '3', type: 'number' })
        const filled = views.find(view => view.sentence === 'list[1] now holds 2.')
        expect(filled?.objects[0].entries[1]).toMatchObject({ key: '1', text: '2', changed: true })
        expect(filled?.objects[0].entries[1].was).toBeUndefined()
    })
})

describe('an object around a plain value', () => {
    const CODE = 'const count = new Number(5)\nconst no = new Boolean(false)\nif (no) console.log(typeof count)\nconst word = Object("hi")\nword.extra = 1\nconsole.log(word)\nconst plain = Number("5")\nfunction kind() { return this }\nkind.call("hi")'

    it('says what new Number and its family make', () => {
        const sentences = viewsOf(CODE).map(view => view.sentence)
        expect(sentences).toContain('new Number(5) makes an object that holds 5, not a plain number.')
        expect(sentences).toContain('new Boolean(false) makes an object that holds false. Every object counts as true.')
        expect(sentences).toContain('Object("hi") makes an object that holds "hi", not a plain text.')
        expect(sentences).toContain('Number("5") is 5: the text turned into a number.')
        expect(sentences).toContain('no is [Boolean: false]. That counts as true. Run the code inside the if.')
        expect(sentences).toContain('typeof [Number: 5] is "object".')
    })

    it('writes it as the console does, with what the program added', () => {
        const views = viewsOf(CODE)
        expect(views[views.length - 1].output).toEqual(['object', '[String: "hi"] { extra: 1 }'])
        const last = views[views.length - 1].layers[0].memory
        expect(last.filter(cell => cell.type !== 'function').map(cell => [cell.name, cell.value, cell.type])).toEqual([
            ['count', '[Number: 5]', 'object'], ['no', '[Boolean: false]', 'object'], ['word', '[String: "hi"] { extra: 1 }', 'object'], ['plain', '5', 'number'],
        ])
        // Like a date, it is one value to the reader: no card of rows beside the program.
        expect(views[views.length - 1].objects).toEqual([])
    })

    it('says that this is an object in a function that is not strict', () => {
        expect(viewsOf(CODE).map(view => view.sentence)).toContain('this is [String: "hi"], an object that holds "hi".')
    })
})

describe('step views of code with export', () => {
    it('says what export does, and runs the line like any other', () => {
        const views = viewsOf('export const price = 5\nexport default price * 2\nexport class Cart {}\nexport function half(n) { return n / 2 }')
        const sentences = views.map(view => view.sentence)
        expect(sentences).toContain('Next: put 5 in price. export lets other files use it.')
        expect(sentences).toContain('price now holds 5.')
        expect(sentences).toContain('Next: work out the value this file exports.')
        expect(sentences).toContain('5 * 2 is 10.')
        expect(sentences).toContain('Next: make the class Cart. export lets other files use it.')
        expect(sentences[2]).toBe('First, the computer reads all the code. It saves the function half in memory. It makes room for price and Cart, empty for now.')
    })

    it('shows the value of export default in its line', () => {
        const views = viewsOf('const price = 5\nexport default price * 2')
        const worked = views.find(view => view.sentence === '5 * 2 is 10.')
        expect(worked?.layers[0].subs.map(sub => sub.text)).toEqual(['10'])
    })
})

describe('a line that makes several variables', () => {
    it('names the variable each step makes', () => {
        const sentences = viewsOf('let a = 1, b = a + 1, c\nfor (let i = 0; i < 2; i++) var x = i, y = x * 2').map(view => view.sentence)
        expect(sentences.filter(sentence => /^Next: (put|create|work out the right side)/.test(sentence))).toEqual([
            'Next: put 1 in a.', 'Next: work out the right side of the =, then put the answer in b.', 'Next: create c.',
            'Next: put 0 in i.',
            'Next: put the value of i in x.', 'Next: work out the right side of the =, then put the answer in y.',
            'Next: put the value of i in x.', 'Next: work out the right side of the =, then put the answer in y.',
        ])
    })
})
