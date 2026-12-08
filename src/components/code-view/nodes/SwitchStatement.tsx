import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import Indented from '@/components/code-view/Indented'
import { useCode } from '@/components/code-view/context'
import { RangedNode } from '@/components/code-view/source'
import { NodeComponent } from '@/components/code-view/nodes/types'

// Pick which code runs by a value: switch (day) { case 1: … }
const SwitchStatement: NodeComponent<ESTree.SwitchStatement> = ({ node }) => {
    const { code } = useCode()
    const open = code.indexOf('{', (node.discriminant as RangedNode).range[1])
    return (
        <Part node={node} look='statement'>
            <Slots range={[node.range[0], open]} parts={[node.discriminant]} />
            <Indented range={[open, node.range[1]]} statements={node.cases as RangedNode[]} />
        </Part>
    )
}

export default SwitchStatement
