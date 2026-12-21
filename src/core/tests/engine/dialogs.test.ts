import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { engineOutcome, expectSameAsNode, runEngine } from '@/core/tests/run'

// alert, prompt and confirm: the boxes a browser shows. Node has none, so tests/run.ts gives the
// Node side the same three, closed with OK as the engine closes them when nobody answers.

describe('the boxes of the browser, with nobody to answer', () => {
    it.each([
        ['prompt gives the text it suggests', 'const name = prompt("What is your name?", "Ana")\nconst age = prompt("Age?", 20)\nconsole.log(name, age, typeof age, prompt(), prompt("x"), prompt("x", null))'],
        ['confirm gives true, alert gives nothing', 'const yes = confirm("Sure?")\nalert("Hi " + yes)\nalert()\nalert(1, 2)\nconsole.log(yes, confirm(), alert("x"))'],
        ['a box is not moved in by a group', 'console.group("g")\nalert("inside")\nconsole.log("line")\nconsole.groupEnd()\nconsole.log(typeof alert, typeof prompt, typeof confirm)'],
        ['a variable of the program with such a name wins', 'const alert = text => console.log("mine", text)\nalert("own")'],
        ['a loop that asks until the answer fits', 'let guess\nlet tries = 0\nwhile (guess !== "7") { guess = prompt("Guess", String(5 + tries)); tries++ }\nalert("Got it in " + tries)'],
        ['the message is made a text', 'alert({ a: 1 })\nalert([1, 2])\nalert(null)\nalert(undefined)\nprompt({ toString() { return "asked" } }, { toString() { return "given" } })'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

const valueOf = (code: string, name: string, host: Parameters<typeof runEngine>[2]) => {
    const steps = runEngine(code, undefined, host)
    const variable = steps[steps.length - 1].memorySnapshot.scopes[0].variables[name].value
    return variable.type === 'primitive' ? variable.value : 'object'
}

describe('the boxes of the browser, with a person', () => {
    it('gives back what the person typed, as a text', () => {
        const asked: string[][] = []
        const host = { prompt: (message: string, suggested: string) => { asked.push([message, suggested]); return '41' } }
        expect(valueOf('const n = prompt("Number?", 7) + 1', 'n', host)).toBe('411')
        expect(asked).toEqual([['Number?', '7']])
    })

    it('gives back null when the person presses Cancel', () => {
        expect(valueOf('const n = prompt("Number?")', 'n', { prompt: () => null })).toBe(null)
        expect(valueOf('const n = confirm("Sure?")', 'n', { confirm: () => false })).toBe(false)
    })

    it('does not ask the person for an alert', () => {
        let count = 0
        const host = { prompt: () => { count++; return '' }, confirm: () => { count++; return true } }
        runEngine('alert("hi")', undefined, host)
        expect(count).toBe(0)
    })

    it('stops asking after 20 boxes, so a loop that never ends lets the person go', () => {
        let count = 0
        const host = { prompt: () => { count++; return 'no' } }
        const code = 'let answer\nlet rounds = 0\nwhile (answer !== "" && rounds < 30) { answer = prompt("Again?"); rounds++ }'
        expect(valueOf(code, 'rounds', host)).toBe(21)
        expect(count).toBe(20)
    })
})

describe('the boxes of the browser on the screen', () => {
    const code = 'const name = prompt("What is your name?", "Ana")\nconst likes = confirm("Do you like JavaScript")\nalert("Hi " + name)\nalert()'
    const viewsWith = (host: Parameters<typeof runEngine>[2]) => buildStepViews(runEngine(code, undefined, host), code)

    it('says what each box shows and gives back', () => {
        const sentences = viewsWith({}).map(view => view.sentence)
        expect(sentences).toContain('prompt asks in a box: What is your name? The answer is "Ana". prompt always gives back a text, also for a number.')
        expect(sentences).toContain('confirm asks in a box: Do you like JavaScript. The answer is OK, so confirm gives back true.')
        expect(sentences).toContain('alert shows a box that says: Hi Ana. The program waits until the box is closed.')
        expect(sentences).toContain('alert shows a box with no text.')
    })

    it('says so when the person pressed Cancel', () => {
        const sentences = viewsWith({ prompt: () => null, confirm: () => false }).map(view => view.sentence)
        expect(sentences).toContain('prompt asks in a box: What is your name? The box is closed with Cancel, so prompt gives back null.')
        expect(sentences).toContain('confirm asks in a box: Do you like JavaScript. The answer is Cancel, so confirm gives back false.')
    })

    it('lists the boxes with the printed lines', () => {
        const views = viewsWith({ prompt: () => 'Bo' })
        expect(views[views.length - 1].output).toEqual([
            'prompt: What is your name? Answer: "Bo"',
            'confirm: Do you like JavaScript Answer: OK',
            'alert: Hi Bo',
            'alert: ',
        ])
    })

    it('puts the answer in the line, and leaves an alert as it is written', () => {
        const views = viewsWith({ prompt: () => 'Bo' })
        const asked = views.find(view => view.sentence.startsWith('prompt asks'))
        expect(asked?.layers[0].line).toBe('const name = "Bo"')
        const shown = views.find(view => view.sentence.startsWith('alert shows a box that says'))
        expect(shown?.layers[0].line).toBe('alert("Hi Bo")')
        expect(engineOutcome('const a = alert("x")', ['a']).values).toEqual([undefined])
    })
})
