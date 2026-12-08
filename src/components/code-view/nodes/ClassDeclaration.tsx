import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent, withRole } from '@/components/code-view/nodes/types'

// Make a class, a plan for objects: class Person { … }
const ClassDeclaration: NodeComponent<ESTree.ClassDeclaration | ESTree.ClassExpression> = ({ node, role }) => (
    <Part node={node} role={role} look='statement'>
        <Slots range={node.range} parts={[withRole(node.id, 'class-name'), node.superClass, node.body]} />
    </Part>
)

export default ClassDeclaration
