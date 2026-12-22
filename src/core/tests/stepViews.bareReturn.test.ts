import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

// `return` with nothing after it only stops the function. No answer goes back, so the stage
// shows none and the sentences speak of none: "gives back undefined" reads as if undefined
// were a value the function chose.

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)
const sentencesOf = (code: string) => viewsOf(code).map(view => view.sentence)

const GUARD = 'const todos = [{ id: 1, done: false }]\nfunction toggle(id) {\n  const todo = todos.find(item => item.id === id)\n  if (!todo) return\n  todo.done = !todo.done\n}\n'

describe('a return with no value', () => {
    it('stops the function and says that nothing goes back', () => {
        const sentences = sentencesOf(`${GUARD}toggle(9)\n`)
        expect(sentences).toContain('toggle(9) stops here. It gives nothing back.')
        expect(sentences).toContain('The toggle(9) card is finished.')
        expect(sentences).toContain('Back in the main program: toggle(9) is done. It gives nothing back.')
    })

    it('never speaks of an answer from the return on', () => {
        const sentences = sentencesOf(`${GUARD}toggle(9)\n`)
        const told = sentences.slice(sentences.indexOf('toggle(9) stops here. It gives nothing back.')).join(' ')
        expect(told).not.toContain('answer')
        expect(told).not.toContain('gives back')
        expect(told).not.toContain('undefined')
    })

    it('shows no answer on the card', () => {
        const views = viewsOf(`${GUARD}toggle(9)\n`)
        const at = views.findIndex(view => view.sentence === 'toggle(9) stops here. It gives nothing back.')
        const card = views[at].layers[views[at].layers.length - 1]
        expect(card.title).toBe('toggle(9)')
        expect(card.status).toBe('returning')
        expect(card.result).toBeUndefined()
        expect(views[at].flights).toEqual([])
    })

    it('keeps the answer of the same function when it runs to a return with a value', () => {
        const code = 'function half(n) {\n  if (n % 2) return\n  return n / 2\n}\nhalf(3)\nconst four = half(8)\n'
        const sentences = sentencesOf(code)
        expect(sentences).toContain('half(3) stops here. It gives nothing back.')
        expect(sentences).toContain('half(8) is done. It gives back 4.')
        expect(sentences).toContain('The half(8) card is finished. Its answer, 4, goes back to the main program.')
    })

    it('says where the undefined comes from when the line uses the answer', () => {
        const sentences = sentencesOf(`${GUARD}const answer = toggle(8)\n`)
        expect(sentences).toContain('toggle(8) gives undefined: toggle stopped at a return with no value.')
        expect(sentences).toContain('answer now holds undefined.')
    })

    it('reads the same between { }', () => {
        const sentences = sentencesOf('function greet(name) {\n  if (name === "") {\n    return\n  }\n  console.log("Hi " + name)\n}\ngreet("")\n')
        expect(sentences).toContain('greet("") stops here. It gives nothing back.')
        expect(sentences).toContain('Back in the main program: greet("") is done. It gives nothing back.')
    })

    it('still gives undefined to a built-in that called the function', () => {
        const sentences = sentencesOf('const list = [1, 2].map(n => {\n  if (n > 1) return\n  return n\n})\n')
        expect(sentences).toContain('function(2) stops here. It gives nothing back.')
        expect(sentences).toContain('The function(2) card is finished. map puts its answer, undefined, in the new array.')
    })

    it('leaves a return of the value undefined as it was', () => {
        const sentences = sentencesOf('function none() {\n  return undefined\n}\nnone()\n')
        expect(sentences).toContain('none() is done. It gives back undefined.')
    })
})

describe('! before a link', () => {
    it('names an object as an object, not by the word on its badge', () => {
        const sentences = sentencesOf('const user = { name: "Ana" }\nif (!user) {\n  console.log("nobody")\n}\n')
        expect(sentences.some(sentence => sentence.startsWith('!user is false: an object counts as true, and ! turns that around.'))).toBe(true)
    })

    it('names an array and a function too', () => {
        const sentences = sentencesOf('const list = []\nfunction go() {}\nconst a = !list\nconst b = !go\n').join(' ')
        expect(sentences).toContain('an array counts as true, and ! turns that around.')
        expect(sentences).toContain('a function counts as true, and ! turns that around.')
    })
})
