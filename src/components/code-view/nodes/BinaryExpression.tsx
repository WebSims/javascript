import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Two values and a sign between them: n - 1, n <= 1, a && b
const BinaryExpression: NodeComponent<ESTree.BinaryExpression | ESTree.LogicalExpression> = ({ node, role }) => (
    <Part node={node} role={role} look='expression'>
        <Slots range={node.range} parts={[node.left as ESTree.Expression, node.right]} />
    </Part>
)

export default BinaryExpression
