import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import { INK } from '@/components/code-view/context'
import { Role } from '@/components/code-view/kinds'
import { NodeComponent } from '@/components/code-view/nodes/types'

const INK_BY_ROLE: Record<Role, string> = {
    read: INK.name,
    callee: INK.function,
    write: INK.name,
    declaration: INK.declaration,
    parameter: INK.declaration,
    'function-name': `font-semibold ${INK.function}`,
    'class-name': `font-semibold ${INK.function}`,
    'property-key': 'text-slate-700',
    'method-name': INK.function,
}

// A name: a variable, a function, an input or a property. Its parent says which.
const Identifier: NodeComponent<ESTree.Identifier | ESTree.PrivateIdentifier> = ({ node, role = 'read' }) => {
    const isUndefined = node.type === 'Identifier' && node.name === 'undefined'
    return (
        <Part node={node} role={role} look='leaf' className={isUndefined ? INK.empty : INK_BY_ROLE[role]}>
            {node.type === 'PrivateIdentifier' ? `#${node.name}` : node.name}
        </Part>
    )
}

export default Identifier
