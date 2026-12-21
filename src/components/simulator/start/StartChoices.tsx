import React from 'react'
import { Link } from 'react-router'
import { GraduationCapIcon, SparklesIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getExampleById } from '@/configs/examples'
import { FIRST_EXAMPLES } from '@/configs/starter'
import { useStarter } from './useStarter'

type StartChoicesProps = {
    // true in the run view: the links open the examples there
    isRunning?: boolean
}

// Ways to get code into an empty editor without typing: the starter program, an easy example,
// or the lessons.
const StartChoices: React.FC<StartChoicesProps> = ({ isRunning = false }) => {
    const { loadStarter } = useStarter()
    const examples = FIRST_EXAMPLES.map(getExampleById).filter(example => example?.active)

    return (
        <div className='flex flex-col gap-3'>
            <div className='flex flex-wrap gap-2'>
                <Button size='sm' onClick={loadStarter}>
                    <SparklesIcon aria-hidden='true' />
                    Start with a small program
                </Button>
                <Button asChild size='sm' variant='outline'>
                    <Link to='/learn'>
                        <GraduationCapIcon aria-hidden='true' />
                        Take the lessons
                    </Link>
                </Button>
            </div>
            <p className='flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500'>
                Or open an example:
                {examples.map(example => example && (
                    <Link
                        key={example.id}
                        to={{ pathname: `/examples/${example.id}`, search: isRunning ? '?mode=run' : '' }}
                        className='font-medium text-blue-700 underline-offset-4 hover:underline'
                    >
                        {example.title}
                    </Link>
                ))}
            </p>
        </div>
    )
}

export default StartChoices
