import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// A sign in front of one value: !done, -x, typeof x
const UnaryExpression: NodeComponent<ESTree.UnaryExpression> = ({ node, role }) => (
    <Part node={node} role={role} look='expression'>
        <Slots range={node.range} parts={[node.argument]} />
    </Part>
)

export default UnaryExpression
