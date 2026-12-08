import { createContext, useContext } from 'react'
import { CodeState } from '@/components/code-view/state'

export type CodeContextValue = {
    code: string
    // the state of one step, or null to show the code as written
    state: CodeState | null
    // how far the part on screen is indented in the source: later lines move left by as much
    column: number
    // true inside a part that is already marked as the focus, so it is marked once
    isInFocus: boolean
}

export const CodeContext = createContext<CodeContextValue>({ code: '', state: null, column: 0, isInFocus: false })

export const useCode = () => useContext(CodeContext)

// Tailwind classes for the text of each kind of token. Numbers, text, true/false and functions
// use the colors of their value tokens on the stage.
export const INK = {
    keyword: 'text-indigo-700',
    comment: 'italic text-slate-400',
    plain: 'text-slate-500',
    name: 'text-slate-800',
    declaration: 'font-semibold text-slate-900',
    function: 'text-teal-700',
    number: 'text-sky-700',
    string: 'text-rose-700',
    boolean: 'text-violet-700',
    empty: 'text-slate-500',
} as const

// The mark on the part the computer works on in this step.
export const FOCUS_MARK: Record<CodeState['tone'], string> = {
    running: 'rounded-sm bg-yellow-200 box-decoration-clone',
    waiting: 'rounded-sm bg-amber-100 box-decoration-clone',
    returning: 'rounded-sm bg-emerald-100 box-decoration-clone',
}
