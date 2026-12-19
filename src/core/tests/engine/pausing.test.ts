import { describe, expect, it } from 'vitest'
import { execHandlers } from '@/core/execution'
import { runEngine } from '@/core/tests/run'

// Code runs in generators, so that a function body can pause in the middle and go on later
// (see Run in core/types.ts). These tests keep the rules that make that work.

const GeneratorFunction = Object.getPrototypeOf(function* () { }) as object

describe('code that can pause', () => {
    it('has a generator for every kind of node', () => {
        const plain = Object.entries(execHandlers)
            .filter(([, handler]) => Object.getPrototypeOf(handler) !== GeneratorFunction)
            .map(([type]) => type)
        expect(plain).toEqual([])
    })

    it('says so when a part of the code is made but never run', () => {
        const original = execHandlers.ExpressionStatement
        // A handler as it is easily written by mistake: without yield* before traverseExec.
        execHandlers.ExpressionStatement = function* (node, options) {
            // eslint-disable-next-line no-restricted-syntax -- the mistake this test is about
            this.traverseExec(node.expression, options)
        }
        try {
            expect(() => runEngine('1 + 1')).toThrow(/never ran/)
        } finally {
            execHandlers.ExpressionStatement = original
        }
    })
})
