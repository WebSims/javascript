import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Run some code only when a test is true: if (n <= 1) { … } else { … }
const IfStatement: NodeComponent<ESTree.IfStatement> = ({ node }) => (
    <Part node={node} look='statement'>
        <Slots range={node.range} parts={[node.test, node.consequent, node.alternate]} />
    </Part>
)

export default IfStatement
