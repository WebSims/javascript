import React from 'react'
import { Hourglass } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { getStopNotice } from '@/components/simulator/player/steps'

type StopNoticeProps = {
    className?: string
}

// Said while a run plays that the simulator had to stop in the middle, like the run of a loop
// that never ends: the run has an end, but the program has none. Without it the learner would
// only find out at the last step. A press goes there, where the last sentence says why.
const StopNotice: React.FC<StopNoticeProps> = ({ className }) => {
    const { steps, changeStep, togglePlaying } = useSimulatorStore()
    const lastStep = steps[steps.length - 1]
    if (!lastStep?.stopped) return null

    const handleShow = () => {
        togglePlaying(false)
        changeStep(lastStep.index)
    }

    return (
        <div role='note' className={cn('flex items-center gap-2 text-sm leading-snug text-amber-950', className)}>
            <Hourglass aria-hidden='true' className='h-4 w-4 shrink-0 text-amber-600' />
            <p className='min-w-0 flex-1'>{getStopNotice(lastStep.stopped)}</p>
            <Button size='sm' variant='outline' onClick={handleShow} className='shrink-0 border-amber-300 bg-white'>
                See why
            </Button>
        </div>
    )
}

export default StopNotice
