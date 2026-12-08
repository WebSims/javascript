import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Repeat some code: for (let i = 0; i < 3; i++) { … }
const ForStatement: NodeComponent<ESTree.ForStatement> = ({ node }) => (
    <Part node={node} look='statement'>
        <Slots range={node.range} parts={[node.init, node.test, node.update, node.body]} />
    </Part>
)

export default ForStatement
