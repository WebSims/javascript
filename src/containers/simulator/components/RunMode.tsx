import React, { Suspense, lazy } from 'react'
import PlayerBar from '@/components/simulator/player/PlayerBar'

// The 3D stage is only needed in the run view, so it is loaded when that view opens.
const Stage = lazy(() => import('@/components/stage/Stage'))

const RunMode: React.FC = () => (
    <div className='flex h-full flex-col'>
        <div className='min-h-0 flex-1'>
            <Suspense fallback={<div className='flex h-full items-center justify-center text-slate-400'>Loading the 3D view…</div>}>
                <Stage />
            </Suspense>
        </div>
        <PlayerBar />
    </div>
)

export default RunMode
