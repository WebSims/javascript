import React from 'react'
import { cn } from '@/lib/utils'
import { FOCUS_MARK, INK, useCode } from '@/components/code-view/context'
import { Range, collapseSpaces, keyOf, splitByMark, tokenizeGap } from '@/components/code-view/source'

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
                    {tokenizeGap(code.slice(piece.range[0], piece.range[1])).map((token, index) => (
                        <span key={index} className={INK[token.kind]}>
                            {token.kind === 'plain' ? collapseSpaces(token.text) : token.text}
                        </span>
                    ))}
                </span>
            ))}
        </>
    )
}

export default Gap
