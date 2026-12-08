import React from 'react'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeProps, getChildNodes } from '@/components/code-view/nodes/types'

// Any node without a component of its own: its child parts, with the source text between them.
// Also used on purpose for small nodes like `this`, `break` or `...items`.
const Fallback: React.FC<NodeProps> = ({ node, role }) => (
    <Part node={node} role={role}>
        <Slots range={node.range} parts={getChildNodes(node)} />
    </Part>
)

export default Fallback
