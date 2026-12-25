import React from 'react'
import Body from '@/components/code-view/Body'
import Gap from '@/components/code-view/Gap'
import { useCode } from '@/components/code-view/context'
import { Range, RangedNode } from '@/components/code-view/source'

type IndentedProps = {
    // from the { to the }
    range: Range
    statements: RangedNode[]
}

// The inside of { }: the statements go on their own rows, moved in, with a line on the left
// that shows where the block starts and ends. An empty block stays on one line.
const Indented: React.FC<IndentedProps> = ({ range, statements }) => {
    const { code } = useCode()
    const [start, end] = range
    if (statements.length === 0 && code.slice(start + 1, end - 1).trim() === '') return <Gap range={range} />
    return (
        <>
            <Gap range={[start, start + 1]} />
            <span data-body='' className='my-4 ml-1 block border-l-2 border-slate-100 pl-4 pr-3'>
                <Body range={[start + 1, end - 1]} statements={statements} />
            </span>
            <Gap range={[end - 1, end]} />
        </>
    )
}

export default Indented
