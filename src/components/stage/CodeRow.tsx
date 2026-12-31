import React from 'react'
import { cn } from '@/lib/utils'
import { Piece } from '@/components/stage/geometry'

// The mark behind the part of the code in focus. Its sizes are in the code's own font size, so
// the three things on a line fit inside one another at every size: the band behind the line, the
// mark, and a value's tile (see ValueTile). The mark is a little wider than the code it marks,
// without moving it. The code on it keeps the line height of the row, so it stands on the same
// line as the code beside it.
const MARK = '-mx-[0.17em] flex h-[1.56em] shrink-0 items-center rounded-[0.33em] px-[0.17em]'

type CodeRowProps = {
    pieces: Piece[]
    // The colors of the mark. null for a row that marks nothing.
    mark: string | null
    // what stands on the mark, before the code
    lead?: React.ReactNode
    children: (piece: Piece) => React.ReactNode
}

// The pieces of one row of code, for a parent that lays them out in a row (`flex items-center
// whitespace-pre`): everything then stands on the middle of the row, whatever its height. The
// pieces in focus stand together on one mark, values included.
const CodeRow: React.FC<CodeRowProps> = ({ pieces, mark, lead, children }) => {
    const first = pieces.findIndex(piece => piece.inFocus)
    const count = pieces.filter(piece => piece.inFocus).length
    const marked = pieces.slice(first, first + count)
    // The value this step worked out needs no mark: its tile has a ring of its own.
    if (!mark || count === 0 || marked[0].isFresh) return <>{pieces.map(children)}</>

    return (
        <>
            {pieces.slice(0, first).map(children)}
            <span className={cn(MARK, mark)}>{lead}{marked.map(children)}</span>
            {pieces.slice(first + count).map(children)}
        </>
    )
}

export default CodeRow
