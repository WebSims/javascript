import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// The inside of a class, between { and }
const ClassBody: NodeComponent<ESTree.ClassBody> = ({ node }) => (
    <Part node={node}>
        <Slots range={node.range} parts={node.body} />
    </Part>
)

export default ClassBody
