import React, { Suspense, lazy } from 'react'
import PlayerBar from '@/components/simulator/player/PlayerBar'
import { Spinner } from '@/components/ui/spinner'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { useStepNarration } from '@/voice/useStepNarration'

// The canvas is only needed in the run view, so it is loaded when that view opens.
const Stage = lazy(() => import('@/components/stage/Stage'))

// Says that the program is running. A long run keeps the page busy, so the note is on the page
// before the run starts. It comes into view after a moment, so a short run never shows it. CSS
// brings it in and turns its wheel, which goes on while the page is busy.
const RunningNote: React.FC = () => (
    <div role='status' className='absolute inset-0 z-40 flex items-center justify-center bg-slate-100/80 opacity-0 [animation:fade-in_200ms_ease-out_250ms_forwards]'>
        <div className='flex items-center gap-2 rounded-full border border-slate-200 bg-white px-5 py-3 text-slate-700 shadow-sm'>
            <Spinner />
            Running the program…
        </div>
    </div>
)

type RunModeProps = {
    // shown between the canvas and the player, like the card of a lesson on a phone
    children?: React.ReactNode
    // steps the voice does not read out, because the coach of a lesson speaks there
    quietSteps?: number[]
    // the voice reads a run out only when all of it is recorded: see useStepNarration
    isRecordedOnly?: boolean
    // true in the playground, where the learner drives the player alone: see PlayerBar
    isFree?: boolean
    // stands in place of the player, like the small player of a lesson on a phone
    player?: React.ReactNode
    // the canvas shares a phone's screen with `children`: see Stage
    isTight?: boolean
}

const RunMode: React.FC<RunModeProps> = ({ children, quietSteps, isRecordedOnly, isFree = false, player, isTight = false }) => {
    const { isRunning } = useSimulatorStore()
    useStepNarration({ quietSteps, isRecordedOnly })

    return (
        <div className='flex h-full flex-col'>
            <div className='relative min-h-0 flex-1'>
                <Suspense fallback={<div className='flex h-full items-center justify-center gap-2 text-slate-400'><Spinner />Loading the canvas…</div>}>
                    <Stage isTight={isTight} />
                </Suspense>
                {isRunning && <RunningNote />}
            </div>
            {children}
            {player ?? <PlayerBar isFree={isFree} />}
        </div>
    )
}

export default RunMode
