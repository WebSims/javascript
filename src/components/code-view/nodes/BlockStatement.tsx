import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Indented from '@/components/code-view/Indented'
import { RangedNode } from '@/components/code-view/source'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Lines grouped between { and }
const BlockStatement: NodeComponent<ESTree.BlockStatement | ESTree.StaticBlock> = ({ node }) => (
    <Part node={node} look='none' className='contents'>
        <Indented range={node.range} statements={node.body as RangedNode[]} />
    </Part>
)

export default BlockStatement
