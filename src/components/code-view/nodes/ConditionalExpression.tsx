import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Pick one of two values: age >= 18 ? "adult" : "child"
const ConditionalExpression: NodeComponent<ESTree.ConditionalExpression> = ({ node, role }) => (
    <Part node={node} role={role} look='expression'>
        <Slots range={node.range} parts={[node.test, node.consequent, node.alternate]} />
    </Part>
)

export default ConditionalExpression
