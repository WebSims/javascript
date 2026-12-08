import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent, withRole } from '@/components/code-view/nodes/types'

// An input with a value to use when none is given: function greet(name = "friend")
const AssignmentPattern: NodeComponent<ESTree.AssignmentPattern> = ({ node }) => (
    <Part node={node} look='expression'>
        <Slots range={node.range} parts={[node.left.type === 'Identifier' ? withRole(node.left, 'parameter') : node.left, node.right]} />
    </Part>
)

export default AssignmentPattern
