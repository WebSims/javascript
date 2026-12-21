import React from 'react'
import { Link } from 'react-router'
import { ArrowRightIcon, BugIcon, PuzzleIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getStepAfter } from '@/lessons/path'
import { useProgress } from '@/lessons/progress'

type NextStepProps = {
    // the lesson, puzzle or bug hunt the learner is in
    after: string
    className?: string
}

// The big button at the end of a lesson, a puzzle or a bug hunt: on to what comes next on the
// path, or back to the path after its last step.
const NextStep: React.FC<NextStepProps> = ({ after, className }) => {
    const { progress } = useProgress()
    const next = getStepAfter(after, progress)

    if (!next) {
        return (
            <Button asChild className={className}>
                <Link to='/learn'>You finished the path!<ArrowRightIcon aria-hidden='true' /></Link>
            </Button>
        )
    }

    const Icon = next.kind === 'puzzle' ? PuzzleIcon : next.kind === 'bug' ? BugIcon : null
    const kind = next.kind === 'puzzle' ? 'Puzzle' : next.kind === 'bug' ? 'Bug hunt' : 'Next'

    return (
        <Button asChild className={className}>
            <Link to={next.to}>
                {Icon && <Icon aria-hidden='true' />}
                <span className='truncate'>{kind}: {next.title}</span>
                <ArrowRightIcon aria-hidden='true' />
            </Link>
        </Button>
    )
}

export default NextStep
