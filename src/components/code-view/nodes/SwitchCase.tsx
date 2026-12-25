import * as ESTree from 'estree'
import Body from '@/components/code-view/Body'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { useCode } from '@/components/code-view/context'
import { RangedNode } from '@/components/code-view/source'
import { NodeComponent } from '@/components/code-view/nodes/types'

// One case of a switch: `case 1:` and the statements under it
const SwitchCase: NodeComponent<ESTree.SwitchCase> = ({ node }) => {
    const { code } = useCode()
    const colon = code.indexOf(':', node.test ? (node.test as RangedNode).range[1] : node.range[0]) + 1
    return (
        <Part node={node} look='statement'>
            <Slots range={[node.range[0], colon]} parts={[node.test]} />
            {node.consequent.length > 0 && (
                <span data-body='' className='my-4 ml-1 block border-l-2 border-slate-100 pl-4 pr-3'>
                    <Body range={[colon, node.range[1]]} statements={node.consequent as RangedNode[]} />
                </span>
            )}
        </Part>
    )
}

export default SwitchCase
