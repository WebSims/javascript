import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent, withRole } from '@/components/code-view/nodes/types'

// The code that runs when an error happens: catch (error) { … }
const CatchClause: NodeComponent<ESTree.CatchClause> = ({ node }) => (
    <Part node={node} look='none'>
        <Slots range={node.range} parts={[node.param?.type === 'Identifier' ? withRole(node.param, 'declaration') : node.param, node.body]} />
    </Part>
)

export default CatchClause
