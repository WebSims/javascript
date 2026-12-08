import React from 'react'
import Node from '@/components/code-view/Node'
import { cn } from '@/lib/utils'
import { CARD, INK, useCode } from '@/components/code-view/context'
import { Range, RangedNode, keyOf, toBodyRows } from '@/components/code-view/source'

type BodyProps = {
    range: Range
    statements: RangedNode[]
    // true for the program itself: each statement gets a card
    isCard?: boolean
}

// A list of statements, one row each, like the lines of a program or the inside of { }.
// Comments and empty lines stay where they were written.
const Body: React.FC<BodyProps> = ({ range, statements, isCard = false }) => {
    const { code } = useCode()
    const rows = toBodyRows(code, range, statements)

    return (
        <span className={cn('flex flex-col items-start', isCard ? 'gap-3' : 'gap-2')}>
            {rows.map((row, index) => {
                if (row.kind === 'blank') return <span key={`blank-${index}`} aria-hidden='true' className='h-1.5' />
                if (row.kind === 'comment') return <span key={`comment-${index}`} className={cn(INK.comment, isCard && 'px-4')}>{row.text}</span>
                return (
                    <span key={keyOf(row.node.range)} className={cn('flex max-w-full items-start gap-3', isCard && CARD)}>
                        <Node node={row.node} />
                        {row.trailing && <span className={INK.comment}>{row.trailing}</span>}
                    </span>
                )
            })}
        </span>
    )
}

export default Body
