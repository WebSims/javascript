import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent, withRole } from '@/components/code-view/nodes/types'

// Add or take away one: i++, --count
const UpdateExpression: NodeComponent<ESTree.UpdateExpression> = ({ node, role }) => (
    <Part node={node} role={role} look='expression'>
        <Slots range={node.range} parts={[node.argument.type === 'Identifier' ? withRole(node.argument, 'write') : node.argument]} />
    </Part>
)

export default UpdateExpression
