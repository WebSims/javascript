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

// How a part is framed:
//   statement: a box that starts on its own row, like `let x = 1` or a whole `if { … }`
//   expression: a thin box inside a line, around a piece that works out a value, like `n - 1`
//   call: an expression box in the color of functions, like `fib(n - 1)`
//   leaf: a tinted word with no edge, like a name or a number
//   none: no frame, for parts that only hold others, like `result = fib(4)` inside `let`
export type Look = 'statement' | 'expression' | 'call' | 'leaf' | 'none'

// Boxes sit on the text baseline, so nested boxes never push the words out of line.
export const LOOKS: Record<Look, string> = {
    statement: 'inline-block align-top rounded-lg border border-slate-200 bg-white px-2 py-0.5',
    expression: 'inline-block rounded-md border border-slate-300 bg-white px-[3px]',
    call: 'inline-block rounded-md border border-teal-300 bg-white px-[3px]',
    leaf: 'inline-block rounded px-[3px]',
    none: '',
}

// Tailwind classes for the text of each kind of token. Numbers, text, true/false and functions
// use the colors of their value tokens on the stage.
export const INK = {
    keyword: 'font-medium text-indigo-700',
    comment: 'italic text-slate-400',
    plain: 'text-slate-500',
    name: 'bg-slate-100 text-slate-800',
    declaration: 'bg-slate-100 font-semibold text-slate-900',
    function: 'bg-teal-50 text-teal-800',
    number: 'bg-sky-50 text-sky-800',
    string: 'bg-rose-50 text-rose-800',
    boolean: 'bg-violet-50 text-violet-800',
    empty: 'bg-slate-100 text-slate-500',
} as const

// The mark on the part the computer works on in this step.
export const FOCUS_MARK: Record<CodeState['tone'], string> = {
    running: 'bg-yellow-200 box-decoration-clone',
    waiting: 'bg-amber-100 box-decoration-clone',
    returning: 'bg-emerald-100 box-decoration-clone',
}
