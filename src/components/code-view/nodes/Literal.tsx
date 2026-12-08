import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import { INK, useCode } from '@/components/code-view/context'
import { NodeComponent } from '@/components/code-view/nodes/types'

const getInk = (value: ESTree.Literal['value']) => {
    if (typeof value === 'number' || typeof value === 'bigint') return INK.number
    if (typeof value === 'string') return INK.string
    if (typeof value === 'boolean') return INK.boolean
    if (value === null) return INK.empty
    return INK.string
}

// A value written straight into the code: 42, "hi", true, null.
const Literal: NodeComponent<ESTree.Literal> = ({ node, role }) => {
    const { code } = useCode()
    return (
        <Part node={node} role={role} look='leaf' className={getInk(node.value)}>
            {code.slice(node.range[0], node.range[1])}
        </Part>
    )
}

export default Literal
