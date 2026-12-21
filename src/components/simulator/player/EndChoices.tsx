import React from 'react'
import { Link } from 'react-router'
import { ArrowRightIcon, GraduationCapIcon, PencilIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { getExamplePath, getNextExample } from '@/configs/examples'
import { useCodeAddress } from '@/hooks/useCodeAddress'
import { useModeToggle } from '@/hooks/useModeToggle'

type EndChoicesProps = {
    className?: string
}

// Where to go when a run in the playground has reached its end: change the code and run it
// again, watch the next example, or take the lessons. Without it the end of a run is a dead end
// for someone new. A phone has room for the words only.
const EndChoices: React.FC<EndChoicesProps> = ({ className }) => {
    const { exampleId } = useCodeAddress()
    const { toggleMode } = useModeToggle()
    const next = getNextExample(exampleId)

    return (
        <nav aria-label='What next' className={cn('flex items-center gap-1.5 lg:gap-2', className)}>
            <p className='mr-0.5 shrink-0 text-sm font-semibold text-slate-900 max-sm:sr-only'>What next?</p>
            <Button size='sm' variant='outline' onClick={toggleMode} className='min-w-0 max-lg:flex-1 max-sm:px-2'>
                <PencilIcon aria-hidden='true' className='max-sm:hidden' />
                <span className='truncate'>Change the code</span>
            </Button>
            {next && (
                <Button asChild size='sm' variant='outline' className='min-w-0 max-lg:flex-1 max-sm:px-2'>
                    <Link to={getExamplePath(next.id, true)} aria-label={`Next example: ${next.title}`}>
                        <span className='truncate'>Next example<span className='max-lg:hidden'>: {next.title}</span></span>
                        <ArrowRightIcon aria-hidden='true' className='max-sm:hidden' />
                    </Link>
                </Button>
            )}
            <Button asChild size='sm' variant='outline' className='shrink-0 max-sm:px-2.5'>
                <Link to='/learn'>
                    <GraduationCapIcon aria-hidden='true' className='max-sm:hidden' />
                    Lessons
                </Link>
            </Button>
        </nav>
    )
}

export default EndChoices
