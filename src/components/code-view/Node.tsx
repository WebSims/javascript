import React from 'react'
import { NODES, NodeProps } from '@/components/code-view/nodes'
import Fallback from '@/components/code-view/nodes/Fallback'

// Draws any part of the code with the component made for its type.
// A type without its own component still shows, as its plain source text.
const Node: React.FC<NodeProps> = ({ node, role }) => {
    const Component = NODES[node.type] ?? Fallback
    return <Component node={node} role={role} />
}

export default Node
