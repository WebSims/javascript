import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Repeat some code while a test is true: while (n > 0) { … } or do { … } while (n > 0)
const WhileStatement: NodeComponent<ESTree.WhileStatement | ESTree.DoWhileStatement> = ({ node }) => (
    <Part node={node} look='statement'>
        <Slots range={node.range} parts={[node.test, node.body]} />
    </Part>
)

export default WhileStatement
