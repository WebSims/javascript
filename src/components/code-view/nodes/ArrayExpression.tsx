import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// A new list of values: [1, 2, 3]
const ArrayExpression: NodeComponent<ESTree.ArrayExpression> = ({ node, role }) => (
    <Part node={node} role={role} look='expression'>
        <Slots range={node.range} parts={node.elements} />
    </Part>
)

export default ArrayExpression
