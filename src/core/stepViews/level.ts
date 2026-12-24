import type { Level } from '@/lib/level'

// The words of the sentences, by level. A beginner reads plain words: memory, a card, a box,
// gives back. An advanced learner reads the words of JavaScript: scope, call stack, heap,
// returns, statement, expression, hoisting, closure.
//
// The views of a run are read for one level at a time (createStepViews), and reading is all
// synchronous, so the level being read is kept here while a view is built.

export type { Level }

let level: Level = 'beginner'

// Reads with the words of `next`, and puts the level back after.
export const withLevel = <T>(next: Level, read: () => T): T => {
    const before = level
    level = next
    try {
        return read()
    } finally {
        level = before
    }
}

export const isAdvanced = () => level === 'advanced'

// The sentence of the level being read.
export const say = (beginner: string, advanced: string) => level === 'advanced' ? advanced : beginner
