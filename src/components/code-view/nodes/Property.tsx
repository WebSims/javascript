import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent, withRole } from '@/components/code-view/nodes/types'

// One named value inside an object: `age: 36`, `total` (short for `total: total`) or a method.
const Property: NodeComponent<ESTree.Property> = ({ node, role }) => (
    <Part node={node} role={role} look='none'>
        <Slots
            range={node.range}
            parts={node.shorthand ? [node.value] : [node.computed ? node.key : withRole(node.key, node.method ? 'method-name' : 'property-key'), node.value]}
        />
    </Part>
)

export default Property
