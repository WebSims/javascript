import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { EXAMPLES_CONFIG } from '@/configs/examples'
import { createStepViews, parseCode, runProgram } from '@/core'
import { toSpoken } from '@/voice/speakable'

const say = (text: string) => toSpoken(text).join(' | ')

describe('what the voice says for a text', () => {
    it('says a plain sentence as it is', () => {
        expect(say('Look up n in memory.')).toBe('Look up n in memory.')
    })

    it('says each sentence on its own', () => {
        expect(toSpoken('Is 2 less than or equal to 1? No, so it is false. Skip the code inside the if.')).toEqual([
            'Is 2 less than or equal to 1?',
            'No, so it is false.',
            'Skip the code inside the if.',
        ])
    })

    it('reads a call as "of"', () => {
        expect(say('A new card opens for fib(3). The main program waits for its answer.')).toBe('A new card opens for fib of 3. | The main program waits for its answer.')
        expect(say('Work out fib(n - 1) + fib(n - 2).')).toBe('Work out fib of n minus 1 plus fib of n minus 2.')
        expect(say('Call new A(). The main program pauses here.')).toBe('Call new A. | The main program pauses here.')
    })

    it('calls a sign by its name when the sentence talks about it', () => {
        expect(say('user is null. That counts as false, so the && skips the right side.')).toBe('user is null. | That counts as false, so the and sign skips the right side.')
        expect(say('That counts as true, so the || skips the right side.')).toBe('That counts as true, so the or sign skips the right side.')
        expect(say('That is a value, so the ?? skips the right side.')).toBe('That is a value, so the double question mark skips the right side.')
        expect(say('The ? picks "big".')).toBe('The question mark picks big.')
        // between two values it is read as a word
        expect(say('null ?? 5 is 5.')).toBe('null or else 5 is 5.')
        expect(say('true && false is false.')).toBe('true and false is false.')
    })

    it('reads the signs of math and of questions', () => {
        expect(say('4 * 3 is 12.')).toBe('4 times 3 is 12.')
        expect(say('Work out price * count + 2.')).toBe('Work out price times count plus 2.')
        expect(say('Next: check the if. Is temperature > 25?')).toBe('Next: check the if. | Is temperature greater than 25?')
        expect(say('Work out n <= 1.')).toBe('Work out n less than or equal to 1.')
        expect(say('Work out a % b === 0 && !done || null.')).toBe('Work out a remainder b equals 0 and not done or null.')
        expect(say('2 ** 2 is 4.')).toBe('2 to the power of 2 is 4.')
        expect(say('i++ is 2.')).toBe('i plus plus is 2.')
    })

    it('tells a minus from a hyphen', () => {
        expect(say('x now holds -5.')).toBe('x now holds minus 5.')
        expect(say('4 - 1 is 3.')).toBe('4 minus 1 is 3.')
        expect(say('A yes-or-no value needs a one-time check.')).toBe('A yes-or-no value needs a one-time check.')
    })

    it('reads the parts of objects and lists', () => {
        expect(say('pet.name now holds "Max".')).toBe('pet dot name now holds Max.')
        expect(say('Next: run scores.push(8).')).toBe('Next: run scores dot push of 8.')
        expect(say('Work out scores[0].')).toBe('Work out scores at 0.')
        expect(say('scores now holds [3, 5].')).toBe('scores now holds 3, 5.')
        expect(say('cat is { name: "Milo", age: 2 }.')).toBe('cat is name: Milo, age: 2.')
        expect(say('Work out [].')).toBe('Work out an empty list.')
        expect(say('Go inside the { } block.')).toBe('Go inside the block.')
    })

    it('keeps the dot of a number and the end of a sentence', () => {
        expect(say('pi now holds 3.14. This line is done.')).toBe('pi now holds 3.14. | This line is done.')
    })

    it('says a name of two words as two words', () => {
        expect(say('totalPrice now holds 3.')).toBe('total Price now holds 3.')
        expect(say('ReferenceError: my_thing is not defined')).toBe('Reference Error: my thing is not defined')
    })

    it('takes the marks of a text off', () => {
        expect(say('A box with a name is a **variable**. This line puts 12 in `age`.')).toBe('A box with a name is a variable. | This line puts 12 in age.')
        expect(say('Now `fib(3)` needs `fib(2)` and `fib(1)`.')).toBe('Now fib of 3 needs fib of 2 and fib of 1.')
        expect(say('Let\'s watch it run.')).toBe('Let\'s watch it run.')
    })

    it('calls a sign that stands alone by its name', () => {
        expect(say('In code, `*` means times and `/` means divided by.')).toBe('In code, the star means times and the slash means divided by.')
        expect(say('`+` `-` `*` `/` do math.')).toBe('the plus sign, the minus sign, the star, the slash do math.')
        expect(say('Every `{` needs its `}` further down.')).toBe('Every opening brace needs its closing brace further down.')
        expect(say('A list is written inside `[ ]`.')).toBe('A list is written inside square brackets.')
        expect(say('3 is not `<= 1`, so the `if` block was skipped.')).toBe('3 is not less than or equal to 1, so the if block was skipped.')
        expect(say('`if (question) { }` runs its block only when the answer is `true`.')).toBe('if question runs its block only when the answer is true.')
        expect(say('`.length` asks the list how many values it holds.')).toBe('dot length asks the list how many values it holds.')
    })

    it('cuts a sentence that is too long for one breath', () => {
        const long = `${Array.from({ length: 40 }, (_, index) => `value ${index}`).join(', ')}.`
        const pieces = toSpoken(long)
        expect(pieces.length).toBeGreaterThan(1)
        for (const piece of pieces) expect(piece.length).toBeLessThanOrEqual(280)
    })

    it('says nothing for a text without words', () => {
        expect(toSpoken('')).toEqual([])
        expect(toSpoken('{ }')).toEqual([])
    })
})

// Every sentence the steps of a beginner's example programs can show. Later examples print prices
// and JSON text, whose signs belong to the text.
const getExampleTexts = () => {
    const examples = EXAMPLES_CONFIG.filter(({ active, category }) => active && category === 'basics')
    const texts = new Set<string>()
    const files = examples.flatMap(({ id }) => {
        const folder = path.resolve(import.meta.dirname, '../../examples', id)
        return readdirSync(folder).filter(name => name.endsWith('.js')).map(name => path.join(folder, name))
    })
    for (const file of files) {
        const code = readFileSync(file, 'utf8')
        const views = createStepViews(runProgram(parseCode(code)), code)
        for (let index = 0; index < views.length; index++) texts.add(views.at(index)!.sentence)
    }
    return [...texts]
}

describe('the texts of the examples', () => {
    it('are said in words only: no sign is left for the voice to guess', () => {
        for (const text of getExampleTexts()) {
            for (const sentence of toSpoken(text)) expect(sentence, text).toMatch(/^[A-Za-z0-9 ,.!?:'-]+$/)
        }
    })
})
