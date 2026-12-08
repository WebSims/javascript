import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// A new object with named values: { name: "Ada", age: 36 }
const ObjectExpression: NodeComponent<ESTree.ObjectExpression> = ({ node, role }) => (
    <Part node={node} role={role} look='expression'>
        <Slots range={node.range} parts={node.properties} />
    </Part>
)

export default ObjectExpression
