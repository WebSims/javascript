import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { runEngine } from '@/core/tests/run'

const sentencesOf = (code: string) => buildStepViews(runEngine(code), code).map(view => view.sentence)

describe('sentences about long code', () => {
    it('names an object or an array that is too long to quote', () => {
        const sentences = sentencesOf('const user = {\n  name: "Ana",\n  city: "Lisbon",\n  job: "teacher",\n  pets: ["Milo", "Rex"]\n}\nconst days = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"]')
        expect(sentences).toContain('Next: put this object in user.')
        expect(sentences).toContain('Work out this object.')
        expect(sentences).toContain('Next: put this array in days.')
        // short code is quoted as before
        expect(sentencesOf('const point = { x: 1 }')).toContain('Next: put the value of { x: 1 } in point.')
    })

    it('says a value that is written as it is without "the value of"', () => {
        const sentences = sentencesOf('let age = 12\nlet name = "Sam"\nlet next = age + 1')
        expect(sentences).toContain('Next: put 12 in age.')
        expect(sentences).toContain('Next: put "Sam" in name.')
        expect(sentences).toContain('Next: put the value of age + 1 in next.')
    })

    it('points at the right side when long code has no word of its own', () => {
        const sentences = sentencesOf('const price = 10\nconst total = price * 2 + price * 3 + price * 4 + price * 5 + price * 6 + price * 7')
        expect(sentences).toContain('Next: put the value of the right side in total.')
    })

    it('does not say a long += twice', () => {
        const sentences = sentencesOf('const parts = ["a", "b"]\nlet text = ""\ntext += parts[0] + " and " + parts[1] + "!"')
        expect(sentences).toContain('"" + "a and b!" is "a and b!", so text now holds "a and b!".')
        expect(sentencesOf('let n = 1\nn += 2')).toContain('n += 2 means n = n + 2. 1 + 2 is 3, so n now holds 3.')
    })

    it('calls a long call of a built-in by its name', () => {
        const sentences = sentencesOf('const order = { item: "book", secret: "abc" }\nconst text = JSON.stringify(order, (key, value) => key === "secret" ? undefined : value)\nconst short = Math.max(1, 2)')
        expect(sentences).toContain('JSON.stringify gives back "{\\"item\\":\\"book\\"}".')
        expect(sentences).toContain('Math.max(1, 2) is 2.')
    })

    it('lists what the variables hold at the end only when the list is short', () => {
        const lastOf = (code: string) => sentencesOf(code).slice(-1)[0]
        expect(lastOf('const a = 1\nconst b = "two"')).toBe('Done! a is 1, b is "two".')
        const many = 'const first = "one long text"\nconst second = "another long text"\nconst third = "a third long text"\nconst fourth = "the last long text"\nconst fifth = [1, 2, 3]'
        expect(lastOf(many)).toBe('Done! The program has finished. Its memory shows what each variable holds now.')
    })
})

describe('the number of a timer', () => {
    it('is said only where the code keeps it', () => {
        const alone = sentencesOf('function tick() {}\nsetTimeout(tick, 1000)')
        expect(alone).toContain('A timer is set: tick runs after 1000 ms. The code does not wait.')
        const kept = sentencesOf('function tick() {}\nconst id = setTimeout(tick, 1000)')
        expect(kept).toContain('A timer is set: tick runs after 1000 ms. The code does not wait. setTimeout gives back the timer\'s number, 1.')
    })

    it('is what an arrow function without { } gives back, said once', () => {
        const sentences = sentencesOf('const wait = ms => new Promise(done => setTimeout(done, ms))\nwait(200)')
        expect(sentences).toContain('A timer is set: done runs after 200 ms. The code does not wait. The arrow function gives back the timer\'s number, 1.')
    })
})
