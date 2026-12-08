import * as ESTree from 'estree'
import Part from '@/components/code-view/Part'
import { useCode } from '@/components/code-view/context'
import { NodeComponent } from '@/components/code-view/nodes/types'

// The written text of a template, with its quote and the `${` `}` around values.
const TemplateElement: NodeComponent<ESTree.TemplateElement> = ({ node }) => {
    const { code } = useCode()
    return (
        <Part node={node} look='none' className='text-rose-800'>
            {code.slice(node.range[0], node.range[1])}
        </Part>
    )
}

export default TemplateElement
