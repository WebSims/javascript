import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent, withRole } from '@/components/code-view/nodes/types'

// One new variable and, if given, its first value: result = fib(4)
const VariableDeclarator: NodeComponent<ESTree.VariableDeclarator> = ({ node }) => (
    <Part node={node} look='none'>
        <Slots range={node.range} parts={[node.id.type === 'Identifier' ? withRole(node.id, 'declaration') : node.id, node.init]} />
    </Part>
)

export default VariableDeclarator
