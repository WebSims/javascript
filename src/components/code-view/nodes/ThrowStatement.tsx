import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Stop with an error: throw "Out of stock"
const ThrowStatement: NodeComponent<ESTree.ThrowStatement> = ({ node }) => (
    <Part node={node} look='statement'>
        <Slots range={node.range} parts={[node.argument]} />
    </Part>
)

export default ThrowStatement
