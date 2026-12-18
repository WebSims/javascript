import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// `let i = 0` in the head keeps room from the ( and the ; for its ring.
const HEAD_GAPS = '[&>[data-look=statement]]:mx-2'

// Repeat some code: for (let i = 0; i < 3; i++) { … }
const ForStatement: NodeComponent<ESTree.ForStatement> = ({ node }) => (
    <Part node={node} look='statement' className={HEAD_GAPS}>
        <Slots range={node.range} parts={[node.init, node.test, node.update, node.body]} />
    </Part>
)

export default ForStatement
