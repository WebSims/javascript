import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { NodeComponent } from '@/components/code-view/nodes/types'

// One case of a switch: case 1: …
const SwitchCase: NodeComponent<ESTree.SwitchCase> = ({ node }) => (
    <Part node={node}>
        <Slots range={node.range} parts={[node.test, ...node.consequent]} />
    </Part>
)

export default SwitchCase
