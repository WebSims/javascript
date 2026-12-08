import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Make one or more variables: let result = fib(4)
const VariableDeclaration: NodeComponent<ESTree.VariableDeclaration> = ({ node }) => (
    <Part node={node} look='statement'>
        <Slots range={node.range} parts={node.declarations} />
    </Part>
)

export default VariableDeclaration
