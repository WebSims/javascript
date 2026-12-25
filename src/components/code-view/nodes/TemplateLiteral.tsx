import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import Slots from '@/components/code-view/Slots'
import { RangedNode } from '@/components/code-view/source'
import { NodeComponent } from '@/components/code-view/nodes/types'

// The letters of a written text only: its quote and the `${` `}` beside it are the signs of the
// template around it.
const toLetters = (element: ESTree.TemplateElement) => {
    const { range } = element as unknown as RangedNode
    const letters = { ...element, range: [range[0] + 1, range[1] - (element.tail ? 1 : 2)] } as ESTree.TemplateElement & RangedNode
    return letters.range[0] < letters.range[1] ? letters : null
}

// Text with values in it: `Hi ${name}!`
const TemplateLiteral: NodeComponent<ESTree.TemplateLiteral> = ({ node, role }) => (
    <Part node={node} role={role} look='expression'>
        <Slots range={node.range} parts={[...node.quasis.map(toLetters), ...node.expressions]} />
    </Part>
)

export default TemplateLiteral
