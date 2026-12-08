import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent, withRole } from '@/components/code-view/nodes/types'

// Run a function with some inputs: fib(n - 1), new Person("Ada")
const CallExpression: NodeComponent<ESTree.CallExpression | ESTree.NewExpression> = ({ node, role }) => (
    <Part node={node} role={role} look='call'>
        <Slots
            range={node.range}
            parts={[node.callee.type === 'Identifier' ? withRole(node.callee, 'callee') : node.callee as ESTree.Node, ...node.arguments]}
        />
    </Part>
)

export default CallExpression
