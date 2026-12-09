import React, { Suspense, lazy } from 'react'
import PlayerBar from '@/components/simulator/player/PlayerBar'
import { Spinner } from '@/components/ui/spinner'

// The canvas is only needed in the run view, so it is loaded when that view opens.
const Stage = lazy(() => import('@/components/stage/Stage'))

const RunMode: React.FC = () => (
    <div className='flex h-full flex-col'>
        <div className='min-h-0 flex-1'>
            <Suspense fallback={<div className='flex h-full items-center justify-center gap-2 text-slate-400'><Spinner />Loading the canvas…</div>}>
                <Stage />
            </Suspense>
        </div>
        <PlayerBar />
    </div>
)

export default RunMode
