import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent, withRole } from '@/components/code-view/nodes/types'

// Put a new value in a variable or a property: x = 5, total += price, user.name = "Ada"
const AssignmentExpression: NodeComponent<ESTree.AssignmentExpression> = ({ node, role }) => (
    <Part node={node} role={role} look='expression'>
        <Slots range={node.range} parts={[node.left.type === 'Identifier' ? withRole(node.left, 'write') : node.left, node.right]} />
    </Part>
)

export default AssignmentExpression
