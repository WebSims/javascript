import React from 'react'
import Gap from '@/components/code-view/Gap'
import Node from '@/components/code-view/Node'
import { Child, Slot } from '@/components/code-view/nodes/types'
import { Range, RangedNode, keyOf } from '@/components/code-view/source'

const toChild = (slot: Slot) => {
    if (!slot) return null
    const child: Child = 'type' in slot ? { node: slot } : slot
    const node = child.node as RangedNode
    return Array.isArray(node.range) ? { node, role: child.role } : null
}

type SlotsProps = {
    range: Range
    parts: Slot[]
}

// Lays out the child parts of a node in source order, with the source text between them,
// so the node reads exactly as written.
const Slots: React.FC<SlotsProps> = ({ range, parts }) => {
    const children = parts
        .map(toChild)
        .filter(child => child !== null)
        .sort((a, b) => a.node.range[0] - b.node.range[0])

    const items: React.ReactNode[] = []
    let cursor = range[0]
    for (const { node, role } of children) {
        // A part that shares its place with one already drawn, like the name in `{ total }`.
        if (node.range[0] < cursor || node.range[1] > range[1]) continue
        if (node.range[0] > cursor) items.push(<Gap key={`gap-${cursor}`} range={[cursor, node.range[0]]} />)
        items.push(<Node key={`${node.type}-${keyOf(node.range)}`} node={node} role={role} />)
        cursor = node.range[1]
    }
    if (cursor < range[1]) items.push(<Gap key={`gap-${cursor}`} range={[cursor, range[1]]} />)
    return <>{items}</>
}

export default Slots
