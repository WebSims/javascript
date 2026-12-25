import { createContext, useContext } from 'react'
import { CodeState } from '@/components/code-view/state'
import { INK_CLASS } from '@/lib/codeInk'
import type { Level } from '@/lib/level'

export type CodeContextValue = {
    code: string
    // the state of one step, or null to show the code as written
    state: CodeState | null
    // true inside a part that is already marked as the focus, so it is marked once
    isInFocus: boolean
    // the words the parts are named in
    level: Level
}

export const CodeContext = createContext<CodeContextValue>({ code: '', state: null, isInFocus: false, level: 'beginner' })

export const useCode = () => useContext(CodeContext)

// How a part is framed. No part draws an edge, so nested parts never stack lines on each other:
//   statement: starts on its own row, like `let x = 1` or a whole `if { … }`
//   expression: a soft fill inside a line, around a piece that works out a value, like `n - 1`.
//     The fill is see-through, so a part inside another one looks a little darker. Each fill has
//     the same room on all four sides, so a part inside another one never touches its edges.
//   call: an expression fill in the color of functions, like `fib(n - 1)`
//   leaf: a colored word, like a name or a number
//   none: no frame, for parts that only hold others, like `result = fib(4)` inside `let`
export type Look = 'statement' | 'expression' | 'call' | 'leaf' | 'none'

// 6px between a fill or a value and the words beside it, but none at the edge of the part
// around it, which already has its own room.
export const GAPS = 'mx-1.5 first:ml-0 last:mr-0'

// The room a fill keeps around what is inside it: 6px at its sides, 4px above and below. The
// words inside bring their own room, so a part inside a fill never touches its edges.
const FILL = `${GAPS} inline-block rounded-lg px-1.5 py-1 leading-4`

// A word owns a box as tall as a line of code, with 5px of room on its two sides. The ring of
// a hovered word is drawn on the edge of this box, so it stays clear of the words beside it
// and of the rows above and below.
const LEAF = 'inline-block rounded-md px-[5px] py-1 leading-4'

// A statement keeps its first line on the line of the words before it, however tall the rest
// of that line is, like the `return n` in `if (n <= 1) return n`. Only a table does that for a
// part of more than one line.
const ROW = 'inline-table align-baseline'

export const LOOKS: Record<Look, string> = {
    statement: `${ROW} rounded-md`,
    expression: `${FILL} bg-slate-500/8`,
    call: `${FILL} bg-teal-500/12`,
    leaf: LEAF,
    none: '',
}

// How far outside the box of a part its ring is drawn, to the sides and above/below. Fills and
// words have their room inside. A part around others gets a wider ring than the parts inside
// it, so two rings never lie on each other. A statement's ring stays inside the gap to the
// next row.
export const RING_ROOMS: Record<Look, [number, number]> = {
    statement: [6, 2],
    expression: [0, 0],
    call: [0, 0],
    leaf: [0, 0],
    none: [2, 2],
}

// Tailwind classes for the text of each kind of token: the quiet syntax colors that every place
// showing code shares (lib/codeInk.ts). Names that a line makes stand out by weight, not color.
export const INK = {
    keyword: INK_CLASS.keyword,
    comment: INK_CLASS.comment,
    plain: INK_CLASS.sign,
    name: '',
    declaration: 'font-semibold',
    function: INK_CLASS.function,
    number: INK_CLASS.number,
    string: INK_CLASS.string,
    boolean: INK_CLASS.literal,
    empty: INK_CLASS.literal,
} as const

// The mark on the part the computer works on in this step.
export const FOCUS_MARK: Record<CodeState['tone'], string> = {
    running: 'bg-yellow-200 box-decoration-clone',
    waiting: 'bg-amber-100 box-decoration-clone',
    returning: 'bg-emerald-100 box-decoration-clone',
}
