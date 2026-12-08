import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// A line that does one thing: x = 5, sayHi()
const ExpressionStatement: NodeComponent<ESTree.ExpressionStatement> = ({ node }) => (
    <Part node={node} look='statement'>
        <Slots range={node.range} parts={[node.expression]} />
    </Part>
)

export default ExpressionStatement
