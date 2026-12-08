import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Lines grouped between { and }
const BlockStatement: NodeComponent<ESTree.BlockStatement | ESTree.StaticBlock> = ({ node }) => (
    <Part node={node}>
        <Slots range={node.range} parts={node.body} />
    </Part>
)

export default BlockStatement
