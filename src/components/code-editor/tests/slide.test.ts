import { describe, expect, it } from 'vitest'
import { ChangeSet } from '@codemirror/state'
import { parseCode } from '@/core'
import { readOutline } from '@/components/code-view/outline'
import { matchParts } from '@/components/code-editor/slide'

const read = (code: string) => readOutline(parseCode(code), code)

// Types some text into the code, and says which part each new one was before.
const readMatches = (code: string, at: number, insert: string) => {
    const changes = ChangeSet.of({ from: at, insert }, code.length)
    const before = read(code)
    const after = read(code.slice(0, at) + insert + code.slice(at))
    const toText = ({ code, parts }: typeof before, index: number) => code.slice(...parts[index].range)
    return matchParts(before, after, (place, side) => changes.mapPos(place, side))
        .map((match, index) => [toText(after, index), match === null ? null : toText(before, match)])
}

describe('which part slides where', () => {
    it('keeps a box that grew, and knows a new one', () => {
        const matches = readMatches('a + fib', 7, '(3)')
        expect(matches).toContainEqual(['a + fib(3)', 'a + fib'])
        expect(matches).toContainEqual(['fib(3)', null])
        expect(matches).toContainEqual(['fib', 'fib'])
    })

    it('takes the box that ends closest when more than one starts at the same place', () => {
        const matches = readMatches('a + b', 5, ' + c')
        expect(matches).toContainEqual(['a + b + c', 'a + b'])
        expect(matches).toContainEqual(['a + b', null])
    })

    it('follows a part that text was typed before', () => {
        expect(readMatches('f(1)', 0, 'let a = ')).toContainEqual(['f(1)', 'f(1)'])
    })
})
