import React, { useMemo } from 'react'
import { ExecStep } from '@/types/simulator'
import { StepView } from '@/core/stepViews'
import CodeView from '@/components/code-view/CodeView'
import { RangedNode } from '@/components/code-view/source'
import { getStepCut } from '@/components/code-view/state'

type StepCutProps = {
    code: string
    node: RangedNode
    steps: ExecStep[]
    views: StepView[]
    // which time the part runs, from 0: a part inside a function runs once per call
    run?: number
}

const formatSteps = (from: number, to: number) => (from === to ? `${from + 1}` : `${from + 1}–${to + 1}`)

// One part of the code across the steps it takes, one line per visible change,
// like an equation solved line by line.
const StepCut: React.FC<StepCutProps> = ({ code, node, steps, views, run = 0 }) => {
    const rows = useMemo(() => getStepCut(steps, views, node.range, run), [steps, views, node, run])

    if (rows.length === 0) {
        return <p className='text-sm text-slate-500'>This part has no steps of its own. Pick a line or a piece of one.</p>
    }

    return (
        <ol className='space-y-1'>
            {rows.map(row => (
                <li key={row.from} className='grid grid-cols-[4rem_minmax(0,1fr)] gap-3 rounded-lg px-2 py-1.5 odd:bg-slate-50'>
                    <span className='pt-1.5 text-right font-code text-xs text-slate-400' title='Step number'>
                        {formatSteps(row.from, row.to)}
                    </span>
                    <div className='min-w-0'>
                        <CodeView code={code} node={node} state={row.state} className='overflow-x-auto' />
                        <p className='text-xs leading-5 text-slate-500'>{row.sentence}</p>
                    </div>
                </li>
            ))}
        </ol>
    )
}

export default StepCut
