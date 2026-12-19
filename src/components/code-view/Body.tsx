import React from 'react'
import Node from '@/components/code-view/Node'
import { INK, useCode } from '@/components/code-view/context'
import { Range, RangedNode, keyOf, toBodyRows } from '@/components/code-view/source'

type BodyProps = {
    range: Range
    statements: RangedNode[]
}

// A list of statements, one row each, like the lines of a program or the inside of { }.
// Comments and empty lines stay where they were written. A { } block that is a row itself has
// no box of its own, so it gets one here; without it, its three pieces would stand side by side.
const Body: React.FC<BodyProps> = ({ range, statements }) => {
    const { code } = useCode()
    const rows = toBodyRows(code, range, statements)

    return (
        <span className='flex flex-col items-start gap-3.5'>
            {rows.map((row, index) => {
                if (row.kind === 'blank') return <span key={`blank-${index}`} aria-hidden='true' className='-my-1 h-1' />
                if (row.kind === 'comment') return <span key={`comment-${index}`} className={INK.comment}>{row.text}</span>
                return (
                    <span key={keyOf(row.node.range)} className='flex max-w-full items-start gap-3'>
                        {row.node.type === 'BlockStatement' ? <span><Node node={row.node} /></span> : <Node node={row.node} />}
                        {row.trailing && <span className={INK.comment}>{row.trailing}</span>}
                    </span>
                )
            })}
        </span>
    )
}

export default Body
