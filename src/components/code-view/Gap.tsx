import React from 'react'
import { cn } from '@/lib/utils'
import { FOCUS_MARK, useCode } from '@/components/code-view/context'
import { Range, keyOf, splitAsides, splitByMark } from '@/components/code-view/source'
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
                <span key={keyOf(piece.range)} data-gap='' className={cn(piece.isMarked && state && FOCUS_MARK[state.tone])}>
                    {splitAsides(code, piece.range).map(({ range, aside }) => aside
                        ? <span key={keyOf(range)} data-aside={aside}><CodeText code={code} range={range} isCollapsed /></span>
                        : <CodeText key={keyOf(range)} code={code} range={range} isCollapsed />)}
                </span>
            ))}
        </>
    )
}

export default Gap
