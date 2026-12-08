import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Repeat some code for each item or name: for (const item of items) { … }
const ForOfStatement: NodeComponent<ESTree.ForOfStatement | ESTree.ForInStatement> = ({ node }) => (
    <Part node={node} look='statement'>
        <Slots range={node.range} parts={[node.left, node.right, node.body]} />
    </Part>
)

export default ForOfStatement
