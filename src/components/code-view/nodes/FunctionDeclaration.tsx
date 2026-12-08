import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent, withRole } from '@/components/code-view/nodes/types'

// Make a named function: function fib(n) { … }
const FunctionDeclaration: NodeComponent<ESTree.FunctionDeclaration> = ({ node }) => (
    <Part node={node} look='statement'>
        <Slots
            range={node.range}
            parts={[
                withRole(node.id, 'function-name'),
                ...node.params.map(param => param.type === 'Identifier' ? withRole(param, 'parameter') : param),
                node.body,
            ]}
        />
    </Part>
)

export default FunctionDeclaration
