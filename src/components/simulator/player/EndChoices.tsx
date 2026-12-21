import React from 'react'
import { Link } from 'react-router'
import { ArrowRightIcon, GraduationCapIcon, PencilIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { getExamplePath, getNextExample } from '@/configs/examples'
import { useCodeAddress } from '@/hooks/useCodeAddress'
import { useModeToggle } from '@/hooks/useModeToggle'

// Below the sm width a label may take two lines, so it is never cut.
const NARROW = 'max-sm:h-auto max-sm:min-h-8 max-sm:whitespace-normal max-sm:px-2 max-sm:py-1 max-sm:text-center max-sm:leading-4'

type EndChoicesProps = {
    className?: string
}

// Where to go when a run in the playground has reached its end: change the code and run it
// again, watch the next example, or take the lessons. Without it the end of a run is a dead end
// for someone new. A phone has room for the words only; on the narrowest ones they take two lines.
const EndChoices: React.FC<EndChoicesProps> = ({ className }) => {
    const { exampleId } = useCodeAddress()
    const { toggleMode } = useModeToggle()
    const next = getNextExample(exampleId)

    return (
        <nav aria-label='What next' className={cn('flex items-center gap-1.5 max-sm:items-stretch lg:gap-2', className)}>
            <p className='mr-0.5 shrink-0 text-sm font-semibold text-slate-900 max-sm:sr-only'>What next?</p>
            <Button size='sm' variant='outline' onClick={toggleMode} className={cn('min-w-0 max-lg:flex-auto', NARROW)}>
                <PencilIcon aria-hidden='true' className='max-sm:hidden' />
                <span className='sm:truncate'>Change the code</span>
            </Button>
            {next && (
                <Button asChild size='sm' variant='outline' className={cn('min-w-0 max-lg:flex-auto', NARROW)}>
                    <Link to={getExamplePath(next.id, true)} aria-label={`Next example: ${next.title}`}>
                        <span className='sm:truncate'>Next example<span className='max-lg:hidden'>: {next.title}</span></span>
                        <ArrowRightIcon aria-hidden='true' className='max-sm:hidden' />
                    </Link>
                </Button>
            )}
            <Button asChild size='sm' variant='outline' className={cn('shrink-0 max-lg:flex-auto', NARROW)}>
                <Link to='/learn'>
                    <GraduationCapIcon aria-hidden='true' className='max-sm:hidden' />
                    Lessons
                </Link>
            </Button>
        </nav>
    )
}

export default EndChoices
