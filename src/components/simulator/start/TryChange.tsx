import React from 'react'
import { PlayIcon, TextCursorInputIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { STARTER_CHANGE } from '@/configs/starter'
import StartNote from './StartNote'
import CodeText from '@/components/code/CodeText'

type TryChangeProps = {
    // true once the code is no longer the starter program as it came
    isChanged: boolean
    // puts the caret on the number to change
    onShow: () => void
    onRun: () => void
    onClose: () => void
}

const CODE = 'rounded bg-white px-1 py-0.5 font-code text-[13px] font-medium text-slate-900'

// What a newcomer reads when they come back to the code after their first run: one small
// change to make, and a guess to take along. Watching is the start; a learner who changes the
// code and sees their guess come true, or not, has begun to write. Once the code is changed,
// the note says to run it.
const TryChange: React.FC<TryChangeProps> = ({ isChanged, onShow, onRun, onClose }) => (
    <StartNote
        label='Your turn'
        closeLabel='Close the note'
        onClose={onClose}
        actions={isChanged ? (
            <Button size='sm' onClick={onRun} className='bg-green-700 text-white hover:bg-green-800'>
                <PlayIcon aria-hidden='true' fill='currentColor' />
                Run this code
            </Button>
        ) : (
            <Button size='sm' variant='outline' onClick={onShow}>
                <TextCursorInputIcon aria-hidden='true' />
                Show me where
            </Button>
        )}
    >
        {isChanged ? <>
            <strong className='font-semibold text-slate-950'>Now press Run </strong>
            and watch what your change does.
        </> : <>
            <strong className='font-semibold text-slate-950'>Your turn. </strong>
            Change the <code className={CODE}><CodeText code={STARTER_CHANGE.from} /></code> on line {STARTER_CHANGE.line} to <code className={CODE}><CodeText code={STARTER_CHANGE.to} /></code>.
            What will <code className={CODE}><CodeText code={STARTER_CHANGE.name} /></code> hold then?
        </>}
    </StartNote>
)

export default TryChange
