import { describe, expect, it } from 'vitest'
import { StepView, buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const viewsOf = (code: string) => buildStepViews(runEngine(code), code)

const sentencesOf = (code: string) => viewsOf(code).map(view => view.sentence)

const findView = (views: StepView[], start: string) => {
    const view = views.find(item => item.sentence.startsWith(start))
    if (!view) throw new Error(`No step starts with: ${start}`)
    return view
}

const cellOf = (view: StepView, name: string) => view.layers[view.layers.length - 1].memory.find(cell => cell.name === name)

describe('step views of a variable that changes', () => {
    const CODE = `let score = 5
score += 2
score++
let old = score--
let now = ++score
let text = "a"
text += "b"
score = 8
`
    const views = viewsOf(CODE)
    // the step of ++score: the same words as score++, and then which value the line goes on with
    const NEW_SCORE = 'The ++ adds 1 to score: 7 + 1 is 8. score now holds 8. The line'

    it('spells out what += does, with the old value and the new one', () => {
        const view = findView(views, '+= changes score')
        expect(view.sentence).toBe('+= changes score using the right side. 5 + 2 is 7, so score now holds 7.')
        expect(findView(views, '+= changes text').sentence).toBe('+= changes text using the right side. "a" + "b" is "ab", so text now holds "ab".')
    })

    it('works the right side out as a whole before the sum, without reading the code out', () => {
        expect(sentencesOf('let total = 2\ntotal *= total + 1\n')).toContain('*= changes total using the right side. 2 * 3 is 6, so total now holds 6.')
        expect(sentencesOf('let line = "a"\nline += 1 + 2\n')).toContain('+= changes line using the right side. "a" + 3 is "a3", so line now holds "a3".')
        expect(sentencesOf('const n = 4\nlet sum = 1\nsum += n\n')).toContain('+= changes sum using the right side. 1 + 4 is 5, so sum now holds 5.')
    })

    it('spells out what ++ and -- do', () => {
        expect(findView(views, 'The ++ adds 1 to score').sentence).toBe('The ++ adds 1 to score: 7 + 1 is 8. score now holds 8.')
    })

    it('says which value the line goes on with, where the line uses it', () => {
        expect(findView(views, 'The -- takes').sentence).toBe('The -- takes 1 away from score: 8 - 1 is 7. score now holds 7. The line goes on with the old value, 8.')
        expect(findView(views, NEW_SCORE).sentence).toBe('The ++ adds 1 to score: 7 + 1 is 8. score now holds 8. The line goes on with this new value.')
    })

    it('flies the new value from the code to the variable', () => {
        for (const start of ['+= changes score', 'The ++ adds 1 to score', 'The -- takes', NEW_SCORE, '+= changes text']) {
            const view = findView(views, start)
            expect(view.flights).toHaveLength(1)
            expect(view.flights[0]).toMatchObject({ kind: 'write', to: { place: 'memory', name: start.includes('text') ? 'text' : 'score' } })
        }
        expect(findView(views, '+= changes score').flights[0]).toMatchObject({ text: '7', from: { place: 'code', range: [14, 24] } })
    })

    it('keeps ++ on a line of its own as code, and shows its value where the line uses it', () => {
        const alone = findView(views, 'The ++ adds 1 to score').layers[0]
        expect(alone.subs).toEqual([])
        const used = findView(views, 'The -- takes').layers[0]
        expect(used.subs.map(sub => sub.text)).toEqual(['8'])
    })

    it('says what a changed variable held until this step', () => {
        expect(cellOf(findView(views, '+= changes score'), 'score')).toMatchObject({ value: '7', changed: true, was: { text: '5', type: 'number' } })
        expect(cellOf(findView(views, '+= changes text'), 'text')).toMatchObject({ value: '"ab"', was: { text: '"a"', type: 'string' } })
    })

    it('says so only at the step of the change', () => {
        const index = findView(views, '+= changes score').index
        expect(cellOf(views[index + 1], 'score')?.was).toBeUndefined()
        expect(cellOf(views[index - 1], 'score')?.was).toBeUndefined()
    })

    it('names no old value for a variable that was empty, or that gets the same value again', () => {
        expect(cellOf(findView(views, 'score now holds 5'), 'score')?.was).toBeUndefined()
        const same = views.filter(view => view.sentence === 'score now holds 8.').pop() as StepView
        expect(cellOf(same, 'score')).toMatchObject({ changed: true })
        expect(cellOf(same, 'score')?.was).toBeUndefined()
    })
})

describe('step views of a for loop that counts', () => {
    const views = viewsOf(`let sum = 0
for (let i = 1; i <= 2; i++) {
  sum += i
}
`)

    it('says what i++ does in every round, and leaves it as code in the head', () => {
        const rounds = views.filter(view => view.sentence.startsWith('The ++ adds 1 to i'))
        expect(rounds.map(view => view.sentence)).toEqual([
            'The ++ adds 1 to i: 1 + 1 is 2. i now holds 2.',
            'The ++ adds 1 to i: 2 + 1 is 3. i now holds 3.',
        ])
        for (const view of rounds) expect(view.layers[0].subs).toEqual([])
    })

    it('uses the value of the right side in the sum', () => {
        expect(views.filter(view => view.sentence.startsWith('+= changes sum')).map(view => view.sentence)).toEqual([
            '+= changes sum using the right side. 0 + 1 is 1, so sum now holds 1.',
            '+= changes sum using the right side. 1 + 2 is 3, so sum now holds 3.',
        ])
    })
})

describe('step views of a property that changes', () => {
    const views = viewsOf(`const box = { n: 1, tags: ["a"] }
box.n++
box.n += 5
box.tags[0] = "b"
box.size = 2
`)
    const rowOf = (view: StepView, key: string) => view.objects.flatMap(object => object.entries).find(entry => entry.key === key)

    it('spells out ++ and += on a property', () => {
        expect(findView(views, 'The ++ adds 1 to box.n').sentence).toBe('The ++ adds 1 to box.n: 1 + 1 is 2. box.n now holds 2.')
        expect(findView(views, '+= changes box.n').sentence).toBe('+= changes box.n using the right side. 2 + 5 is 7, so box.n now holds 7.')
    })

    it('says what a changed property or item held until this step', () => {
        expect(rowOf(findView(views, 'The ++ adds 1 to box.n'), 'n')).toMatchObject({ text: '2', changed: true, was: { text: '1' } })
        expect(rowOf(findView(views, '+= changes box.n'), 'n')).toMatchObject({ text: '7', was: { text: '2' } })
        expect(rowOf(findView(views, 'box.tags[0] now holds'), '0')).toMatchObject({ text: '"b"', was: { text: '"a"' } })
    })

    it('names no old value for a new property', () => {
        const row = rowOf(findView(views, 'box gets a new property, size'), 'size')
        expect(row).toMatchObject({ text: '2', changed: true })
        expect(row?.was).toBeUndefined()
    })
})

describe('a variable a closure keeps, when it changes', () => {
    const views = viewsOf(`function makeCounter() {
  let count = 0
  return function () {
    count++
    return count
  }
}
const counter = makeCounter()
counter()
`)

    it('says where the variable lives, and flies the new value there', () => {
        const view = findView(views, 'The ++ adds 1 to count')
        expect(view.sentence).toBe('The ++ adds 1 to count: 0 + 1 is 1. count now holds 1, in the memory kept from makeCounter().')
        expect(view.flights).toHaveLength(1)
        expect(view.flights[0]).toMatchObject({ kind: 'write', text: '1', to: { place: 'memory', name: 'count' } })
        expect(view.flights[0].to.layerId).not.toBe(view.flights[0].from.layerId)
    })
})

describe('a name the line reads twice', () => {

    it('says "here too" the second time', () => {
        const sentences = sentencesOf('let n = 3\nlet square = n * n\n')
        expect(sentences.filter(sentence => sentence.startsWith('n is'))).toEqual(['n is 3.', 'n is 3 here too.'])
    })

    it('says the value plainly when it changed in between', () => {
        const sentences = sentencesOf('let n = 3\nlet sum = n + (n = 5) + n\n')
        expect(sentences.filter(sentence => sentence.startsWith('n is'))).toEqual(['n is 3.', 'n is 5.'])
    })

    it('starts anew on the next line', () => {
        const sentences = sentencesOf('let n = 3\nlet a = n\nlet b = n\n')
        expect(sentences.filter(sentence => sentence.startsWith('n is'))).toEqual(['n is 3.', 'n is 3.'])
    })
})
