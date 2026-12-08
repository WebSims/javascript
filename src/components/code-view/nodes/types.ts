import React from 'react'
import * as ESTree from 'estree'
import { Role } from '@/components/code-view/kinds'
import { RangedNode } from '@/components/code-view/source'

export type NodeProps = {
    node: RangedNode
    role?: Role
}

// A component for one type of node. It gets that node, with its place in the source.
export type NodeComponent<T> = React.FC<{ node: T & RangedNode, role?: Role }>

// The direct child nodes of a node, whatever its type.
export const getChildNodes = (node: RangedNode): RangedNode[] => {
    const children: RangedNode[] = []
    for (const [key, value] of Object.entries(node)) {
        if (key === 'parent' || key === 'loc' || key === 'range' || key === 'tokens' || key === 'comments') continue
        const items = Array.isArray(value) ? value : [value]
        for (const item of items) {
            if (item && typeof item === 'object' && typeof item.type === 'string' && Array.isArray(item.range)) children.push(item)
        }
    }
    return children
}

// A child part, with the role it plays in its parent when that matters.
export type Child = { node: ESTree.Node, role?: Role }

export type Slot = ESTree.Node | Child | null | undefined | false

// Gives a child part a role, like "the name of a new variable".
export const withRole = (node: ESTree.Node | null | undefined, role: Role): Slot => (node ? { node, role } : null)
