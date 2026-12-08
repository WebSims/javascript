import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { useCode } from '@/components/code-view/context'
import { NodeComponent } from '@/components/code-view/nodes/types'

// The whole program, from the first character to the last, comments included.
const Program: NodeComponent<ESTree.Program> = ({ node }) => {
    const { code } = useCode()
    return (
        <Part node={{ ...node, range: [0, code.length] }}>
            <Slots range={[0, code.length]} parts={node.body} />
        </Part>
    )
}

export default Program
