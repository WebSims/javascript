import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent, withRole } from '@/components/code-view/nodes/types'

// A function that belongs to a class: greet() { … }
// Property definitions in a class (`count = 0`) use it too.
const MethodDefinition: NodeComponent<ESTree.MethodDefinition | ESTree.PropertyDefinition> = ({ node }) => (
    <Part node={node} look='statement'>
        <Slots
            range={node.range}
            parts={[node.computed ? node.key : withRole(node.key, node.type === 'MethodDefinition' ? 'method-name' : 'property-key'), node.value]}
        />
    </Part>
)

export default MethodDefinition
