import React from 'react'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { Look } from '@/components/code-view/context'
import { NodeProps, getChildNodes } from '@/components/code-view/nodes/types'

const LEAVES = ['ThisExpression', 'Super', 'PrivateIdentifier']

const getLook = (type: string): Look => {
    if (LEAVES.includes(type)) return 'leaf'
    // a lone `;` is too small for the room a statement keeps
    if (type === 'EmptyStatement') return 'none'
    if (type.endsWith('Statement') || type.endsWith('Declaration')) return 'statement'
    if (type.endsWith('Expression') || type.endsWith('Element') || type.endsWith('Pattern')) return 'expression'
    return 'none'
}

// Any node without a component of its own: its child parts, with the source text between them.
// Also used on purpose for small nodes like `this`, `break` or `...items`.
const Fallback: React.FC<NodeProps> = ({ node, role }) => (
    <Part node={node} role={role} look={getLook(node.type)} className={LEAVES.includes(node.type) ? 'text-indigo-700' : undefined}>
        <Slots range={node.range} parts={getChildNodes(node)} />
    </Part>
)

export default Fallback
