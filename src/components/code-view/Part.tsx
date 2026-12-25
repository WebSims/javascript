import React from 'react'
import { cn } from '@/lib/utils'
import Token from '@/components/stage/Token'
import { CodeContext, FOCUS_MARK, GAPS, LOOKS, Look, useCode } from '@/components/code-view/context'
import { Role, getKind } from '@/components/code-view/kinds'
import { RangedNode, isInside, isSameRange, keyOf } from '@/components/code-view/source'

type PartProps = {
    node: RangedNode
    role?: Role
    look: Look
    className?: string
    children: React.ReactNode
}

// The frame every part of the code sits in. It names the part for the hover label and the
// cheat sheet. With a step state, a part that has a value by now shows its value instead of
// its code, and the part the computer works on is marked.
const Part: React.FC<PartProps> = ({ node, role, look, className, children }) => {
    const context = useCode()
    const { state, isInFocus, level } = context
    const kind = getKind(node, role)
    const key = keyOf(node.range)
    const marks = {
        'data-node': node.type,
        'data-range': key,
        'data-label': kind.label[level],
        ...(kind.cheatSheetId ? { 'data-cheat-sheet-id': kind.cheatSheetId } : {}),
    }

    const value = state?.values[key]
    if (value) {
        return <Token {...marks} value={value} isNow={isSameRange(state.focus ?? undefined, node.range)} className={cn(GAPS, 'py-0 leading-snug')} />
    }

    const isFocus = Boolean(state?.focus && !isInFocus && isInside(node.range, state.focus))
    const isWaiting = Boolean(state?.waiting.some(range => isSameRange(range, node.range)))
    const part = (
        <span {...marks} data-look={look} className={cn(LOOKS[look], className, isFocus && state && FOCUS_MARK[state.tone], isWaiting && FOCUS_MARK.waiting)}>
            {children}
        </span>
    )
    if (!isFocus) return part
    return <CodeContext.Provider value={{ ...context, isInFocus: true }}>{part}</CodeContext.Provider>
}

export default Part
