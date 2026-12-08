import * as ESTree from 'estree'
import Body from '@/components/code-view/Body'
import Part from '@/components/code-view/Part'
import { useCode } from '@/components/code-view/context'
import { RangedNode } from '@/components/code-view/source'
import { NodeComponent } from '@/components/code-view/nodes/types'

// The whole program: one row per statement, comments included.
const Program: NodeComponent<ESTree.Program> = ({ node }) => {
    const { code } = useCode()
    return (
        <Part node={{ ...node, range: [0, code.length] }} look='none' className='block'>
            <Body range={[0, code.length]} statements={node.body as RangedNode[]} isCard />
        </Part>
    )
}

export default Program
