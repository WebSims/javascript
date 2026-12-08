import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Pick which code runs by a value: switch (day) { case 1: … }
const SwitchStatement: NodeComponent<ESTree.SwitchStatement> = ({ node }) => (
    <Part node={node}>
        <Slots range={node.range} parts={[node.discriminant, ...node.cases]} />
    </Part>
)

export default SwitchStatement
