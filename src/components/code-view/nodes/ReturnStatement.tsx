import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Stop the function and give back an answer: return n
const ReturnStatement: NodeComponent<ESTree.ReturnStatement> = ({ node }) => (
    <Part node={node} look='statement'>
        <Slots range={node.range} parts={[node.argument]} />
    </Part>
)

export default ReturnStatement
