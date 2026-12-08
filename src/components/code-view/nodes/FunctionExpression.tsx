import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent, withRole } from '@/components/code-view/nodes/types'

// A function made as a value: function (a) { … } or (a) => a * 2
const FunctionExpression: NodeComponent<ESTree.FunctionExpression | ESTree.ArrowFunctionExpression> = ({ node, role }) => (
    <Part node={node} role={role} look='expression' className={node.body.type === 'BlockStatement' ? 'align-top' : undefined}>
        <Slots
            range={node.range}
            parts={[
                node.type === 'FunctionExpression' && withRole(node.id, 'function-name'),
                ...node.params.map(param => param.type === 'Identifier' ? withRole(param, 'parameter') : param),
                node.body,
            ]}
        />
    </Part>
)

export default FunctionExpression
