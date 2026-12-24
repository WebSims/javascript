import React from 'react'
import { cn } from '@/lib/utils'
import { FOCUS_MARK, useCode } from '@/components/code-view/context'
import { Range, keyOf, splitByMark } from '@/components/code-view/source'
import CodeText from '@/components/code/CodeText'

type GapProps = {
    range: Range
}

// The source text between the parts of a node: keywords, signs and comments, with spaces
// shrunk to one.
const Gap: React.FC<GapProps> = ({ range }) => {
    const { code, state, isInFocus } = useCode()
    const focus = isInFocus ? null : state?.focus ?? null

    return (
        <>
            {splitByMark(range, focus).map(piece => (
                <span key={keyOf(piece.range)} className={cn(piece.isMarked && state && FOCUS_MARK[state.tone])}>
                    <CodeText code={code} range={piece.range} isCollapsed />
                </span>
            ))}
        </>
    )
}

export default Gap
