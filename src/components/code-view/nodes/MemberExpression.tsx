import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent, withRole } from '@/components/code-view/nodes/types'

// Read a value out of an object or an array: user.name, items[0]
const MemberExpression: NodeComponent<ESTree.MemberExpression> = ({ node, role }) => (
    <Part node={node} role={role} look='expression'>
        <Slots
            range={node.range}
            parts={[node.object as ESTree.Node, node.computed ? node.property : withRole(node.property, 'property-key')]}
        />
    </Part>
)

export default MemberExpression
