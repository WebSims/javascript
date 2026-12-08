import React from 'react'
import Node from '@/components/code-view/Node'
import { cn } from '@/lib/utils'
import { INK, useCode } from '@/components/code-view/context'
import { Range, RangedNode, keyOf, toBodyRows } from '@/components/code-view/source'

type BodyProps = {
    range: Range
    statements: RangedNode[]
    // true for the program itself: its statements sit further apart
    isTop?: boolean
}

// A list of statements, one row each, like the lines of a program or the inside of { }.
// Comments and empty lines stay where they were written.
const Body: React.FC<BodyProps> = ({ range, statements, isTop = false }) => {
    const { code } = useCode()
    const rows = toBodyRows(code, range, statements)

    return (
        <span className={cn('flex flex-col items-start', isTop ? 'gap-5' : 'gap-2')}>
            {rows.map((row, index) => {
                if (row.kind === 'blank') return <span key={`blank-${index}`} aria-hidden='true' className='h-1.5' />
                if (row.kind === 'comment') return <span key={`comment-${index}`} className={INK.comment}>{row.text}</span>
                return (
                    <span key={keyOf(row.node.range)} className='flex max-w-full items-start gap-3'>
                        <Node node={row.node} />
                        {row.trailing && <span className={INK.comment}>{row.trailing}</span>}
                    </span>
                )
            })}
        </span>
    )
}

export default Body
