import React from 'react'
import { INK_CLASS, inkRange } from '@/lib/codeInk'

type CodeTextProps = {
    // The whole code. A piece of it is read in the light of the code around it, so a word cut
    // in two, or the middle of a text, keeps its color.
    code: string
    // The part of `code` to show. The whole code when left out.
    range?: readonly [number, number]
    // Runs of spaces and line breaks shrink to one space.
    isCollapsed?: boolean
    // No spaces in front.
    isTrimmed?: boolean
}

// Code in its quiet syntax colors. Every place that shows code uses it, so code looks the same in
// code mode, in the run view and in the cheat sheet; the editor paints with the same colors.
// It adds no box and no size: only colored words, in the font of the place it stands in.
const CodeText: React.FC<CodeTextProps> = ({ code, range, isCollapsed = false, isTrimmed = false }) => {
    let pieces = inkRange(code, range?.[0], range?.[1])
    if (isCollapsed) pieces = pieces.map(piece => piece.kind === 'space' ? { ...piece, text: ' ' } : piece)
    if (isTrimmed) {
        const first = pieces.findIndex(piece => piece.kind !== 'space')
        pieces = first < 0 ? [] : pieces.slice(first)
    }
    return (
        <>
            {pieces.map((piece, index) => {
                const className = INK_CLASS[piece.kind]
                return className ? <span key={index} className={className}>{piece.text}</span> : <React.Fragment key={index}>{piece.text}</React.Fragment>
            })}
        </>
    )
}

export default CodeText
