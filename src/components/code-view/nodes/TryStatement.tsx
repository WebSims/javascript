import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Try some code and catch the error if one happens: try { … } catch (error) { … } finally { … }
const TryStatement: NodeComponent<ESTree.TryStatement> = ({ node }) => (
    <Part node={node} look='statement'>
        <Slots range={node.range} parts={[node.block, node.handler, node.finalizer]} />
    </Part>
)

export default TryStatement
