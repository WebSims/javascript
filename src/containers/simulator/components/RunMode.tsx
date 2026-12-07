import React from 'react'
import Stage from '@/components/stage/Stage'
import PlayerBar from '@/components/simulator/player/PlayerBar'

const RunMode: React.FC = () => (
    <div className='flex h-full flex-col'>
        <div className='min-h-0 flex-1'>
            <Stage />
        </div>
        <PlayerBar />
    </div>
)

export default RunMode
