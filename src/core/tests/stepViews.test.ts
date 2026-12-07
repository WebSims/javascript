import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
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
        const newLayers = sentences.filter(sentence => sentence.startsWith('A new layer for'))
        expect(newLayers).toHaveLength(9)
        expect(Math.max(...views.map(view => view.layers.length))).toBe(5)
        expect(views[views.length - 1].layers.map(layer => layer.title)).toEqual(['Main program'])
    })

    it('marks the layers underneath as waiting for the call above them', () => {
        const view = findView('A new layer for fib(3) goes on top. fib(4) waits underneath.')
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

    it('lifts away a finished layer and passes its answer down', () => {
        const view = findView('The fib(1) layer is removed. Its answer, 1, drops down to fib(2).')
        expect(view.leaving?.title).toBe('fib(1)')
        expect(view.leaving?.status).toBe('returning')
        expect(view.layers[view.layers.length - 1].status).toBe('running')
    })
})

describe('step views with objects', () => {
    it('puts objects and arrays on the shared layer, in code order', () => {
        const views = viewsOf('const user = { name: "Ana", age: 30 }\nconst scores = [7, 9]')
        const last = views[views.length - 1]
        expect(last.objects.map(object => [object.kind, object.entries.map(entry => `${entry.key}=${entry.value}`)])).toEqual([
            ['object', ['name="Ana"', 'age=30']],
            ['array', ['0=7', '1=9']],
        ])
        const user = last.layers[0].memory.find(cell => cell.name === 'user')
        expect(user?.kind).toBe('object')
    })
})
