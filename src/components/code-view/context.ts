import { createContext, useContext } from 'react'
import { CodeState } from '@/components/code-view/state'

export type CodeContextValue = {
    code: string
    // the state of one step, or null to show the code as written
    state: CodeState | null
    // true inside a part that is already marked as the focus, so it is marked once
    isInFocus: boolean
}

export const CodeContext = createContext<CodeContextValue>({ code: '', state: null, isInFocus: false })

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

// 4px between a fill or a value and the words beside it, but none at the edge of the part
// around it, which already has its own room.
export const GAPS = 'mx-1 first:ml-0 last:mr-0'

// The same 4px room on all four sides of a fill. The tight line height keeps the room above
// and below the words as small as at their sides.
const FILL = `${GAPS} inline-block rounded-md p-1 leading-4`

export const LOOKS: Record<Look, string> = {
    statement: 'inline-block align-top rounded-md',
    expression: `${FILL} bg-slate-500/[0.08]`,
    call: `${FILL} bg-teal-500/[0.12]`,
    leaf: 'inline-block rounded',
    none: '',
}

// Each statement of the program sits on one card. Statements inside it have no card of their own.
export const CARD = 'rounded-lg border border-slate-200 bg-white p-2.5 shadow-sm'

// Tailwind classes for the text of each kind of token. Numbers, text, true/false and functions
// use the colors of their value tokens on the stage.
export const INK = {
    keyword: 'font-medium text-indigo-700',
    comment: 'italic text-slate-400',
    plain: 'text-slate-500',
    name: 'text-slate-900',
    declaration: 'font-semibold text-slate-900',
    function: 'font-medium text-teal-700',
    number: 'text-sky-700',
    string: 'text-rose-700',
    boolean: 'text-violet-700',
    empty: 'text-slate-500',
} as const

// The mark on the part the computer works on in this step.
export const FOCUS_MARK: Record<CodeState['tone'], string> = {
    running: 'bg-yellow-200 box-decoration-clone',
    waiting: 'bg-amber-100 box-decoration-clone',
    returning: 'bg-emerald-100 box-decoration-clone',
}
