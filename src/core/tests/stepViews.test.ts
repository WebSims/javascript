import { describe, expect, it } from 'vitest'
import { buildStepViews, createStepViews } from '@/core/stepViews'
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
        const view = findView('fib(2) gets its own memory: n = 2.')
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
        const view = findView('fib(3) gets its own memory: n = 3.')
        const [fib4, fib3] = view.layers.slice(1)
        expect(view.flights).toHaveLength(1)
        expect(view.flights[0]).toMatchObject({
            text: '3',
            kind: 'argument',
            from: { layerId: fib4.id, place: 'summary' },
            to: { layerId: fib3.id, place: 'memory', name: 'n' },
        })
    })

    it('saves a function in memory from the place where it is written', () => {
        const view = views.find(item => item.sentence.startsWith('First, the computer reads all the code.'))
        expect(view?.flights).toHaveLength(1)
        const [flight] = view?.flights ?? []
        expect(flight).toMatchObject({ kind: 'write', text: 'function', to: { layerId: 0, place: 'memory', name: 'fib' } })
        expect(flight.from.place === 'code' && FIBONACCI.slice(...flight.from.range)).toBe('function fib(n)')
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

    it('says what each loop does', () => {
        expect(sentencesOf('let n = 0\nwhile (n < 2) { n++ }')).toContain('Next: a while loop. It repeats while n < 2.')
        expect(sentencesOf('let n = 0\ndo { n++ } while (n < 2)')).toContain('Next: a do-while loop. It runs once, then repeats while n < 2.')
        expect(sentencesOf('for (const x of [1, 2]) {}')).toContain('Next: go through each item of [1, 2], one at a time.')
        expect(sentencesOf('for (const k in { a: 1 }) {}')).toContain('Next: go through each property name of { a: 1 }, one at a time.')
        expect(sentencesOf('for (let i = 0; i < 1; i++) {}')).toContain('The loop is finished. Go to the next line.')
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
        expect(sentences).toContain('Next: skip the rest of this round of the loop.')
        expect(sentences).toContain('Skip to the next round of the loop.')
        expect(sentences).toContain('Next: jump out of the loop (or switch).')
        expect(sentences).toContain('Jump out now.')
    })

    it('says which error happened, and when nothing catches it', () => {
        const sentences = sentencesOf('let user\nlet name = user.name')
        expect(sentences).toContain("TypeError: Cannot read properties of undefined (reading 'name') The code stops here.")
        expect(sentences[sentences.length - 1]).toBe("The program stopped: nothing caught the error TypeError: Cannot read properties of undefined (reading 'name').")
        expect(viewsOf('throw "x"').map(view => view.sentence)).toContain('The error is thrown. The code stops here and looks for a catch.')
    })

    it('reads a name from where the function was written, not from its caller', () => {
        const code = 'let x = 1\nfunction show() {\n  return x\n}\nfunction caller() {\n  let x = 2\n  return show()\n}\nlet r = caller()'
        const read = viewsOf(code).find(view => view.sentence === "x is 1, found in the main program's memory.")
        expect(read).toBeDefined()
        expect(read?.flights[0]).toMatchObject({ kind: 'read', text: '1', from: { layerId: 0, place: 'memory', name: 'x' } })
    })

    it('names a method call after the method', () => {
        const sentences = sentencesOf('const counter = { add(n) { return n + 1 } }\nlet r = counter.add(1)')
        expect(sentences).toContain('Call add(1). The main program pauses here and waits for the answer.')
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
        const sentences = sentencesOf('let r = Math.max(2, 7)')
        expect(sentences).toContain('Math is built into JavaScript.')
        expect(sentences).toContain('Math.max is a function built into JavaScript.')
        expect(sentences).toContain('Math.max(2, 7) is 7.')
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
        expect(sentences).toContain('map calls function(1). The main program waits until map is done.')
        expect(sentences).toContain('The function(1) card is finished. Its answer, 2, goes back to map.')
        expect(sentences).toContain('array.map(n => n * 2) is [2, 4].')
        expect(sentences[sentences.length - 1]).toBe('Done! doubled is [2, 4].')
    })

    it('names a callback by the name it was passed with', () => {
        const sentences = sentencesOf('function square(n) { return n * n }\nconst r = [3].map(square)')
        expect(sentences).toContain('map calls square(3). The main program waits until map is done.')
    })

    it('says what a class and its fields do', () => {
        const code = 'class Counter {\n  count = 0\n  constructor(start) { this.count = start }\n}\nconst c = new Counter(5)'
        const sentences = sentencesOf(code)
        expect(sentences).toContain('Next: make the class Counter.')
        expect(sentences).toContain('The class Counter is ready.')
        expect(sentences).toContain('Call new Counter(5). The main program pauses here and waits for the answer.')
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
        expect(sentences).toContain('Call super(1). new B() pauses here and waits for the answer.')
        expect(sentences).toContain('A is a class in memory.')
        expect(sentences).toContain('Call hi("x is "). The main program pauses here and waits for the answer.')
    })
})
