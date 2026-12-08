import React from 'react'
import { cn } from '@/lib/utils'
import { FOCUS_MARK, INK, useCode } from '@/components/code-view/context'
import { Range, dedent, keyOf, splitByMark, tokenizeGap } from '@/components/code-view/source'

type GapProps = {
    range: Range
}

// The source text between the parts of a node: keywords, signs, spaces and comments, as written.
const Gap: React.FC<GapProps> = ({ range }) => {
    const { code, state, column, isInFocus } = useCode()
    const focus = isInFocus ? null : state?.focus ?? null

    return (
        <>
            {splitByMark(range, focus).map(piece => (
                <span key={keyOf(piece.range)} className={cn(piece.isMarked && state && FOCUS_MARK[state.tone])}>
                    {tokenizeGap(dedent(code.slice(piece.range[0], piece.range[1]), column)).map((token, index) => (
                        <span key={index} className={INK[token.kind]}>{token.text}</span>
                    ))}
                </span>
            ))}
        </>
    )
}

export default Gap
