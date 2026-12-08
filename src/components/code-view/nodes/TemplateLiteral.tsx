import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Text with values in it: `Hi ${name}!`
const TemplateLiteral: NodeComponent<ESTree.TemplateLiteral> = ({ node, role }) => (
    <Part node={node} role={role} look='expression'>
        <Slots range={node.range} parts={[...node.quasis, ...node.expressions]} />
    </Part>
)

export default TemplateLiteral
