import React from 'react'
import { Link } from 'react-router'
import { ArrowRightIcon, BugIcon, GlassesIcon, HammerIcon, PuzzleIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getStepAfter } from '@/lessons/path'
import { useProgress } from '@/lessons/progress'

type NextStepProps = {
    // the lesson, reading, puzzle, bug hunt or project the learner is in
    after: string
    className?: string
}

// The big button at the end of a lesson, a reading, a puzzle, a bug hunt or a project: on to what comes
// next on the path, or to what comes after the path from its last step.
const NextStep: React.FC<NextStepProps> = ({ after, className }) => {
    const { progress } = useProgress()
    const next = getStepAfter(after, progress)

    if (!next) {
        return (
            <Button asChild className={className}>
                <Link to='/learn/next'>You finished the path!<ArrowRightIcon aria-hidden='true' /></Link>
            </Button>
        )
    }

    const Icon = { lesson: null, read: GlassesIcon, puzzle: PuzzleIcon, bug: BugIcon, project: HammerIcon }[next.kind]
    const kind = { lesson: 'Next', read: 'Read', puzzle: 'Puzzle', bug: 'Bug hunt', project: 'Project' }[next.kind]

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
