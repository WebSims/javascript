import React from 'react'
import { PencilIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import StageNotice from '@/components/stage/StageNotice'
import { Limit } from '@/core/simulator'
import { getCodeExcerpt } from '@/lib/codeError'
import MistakeLines from './MistakeLines'

type RunStoppedProps = {
    code: string
    // what the simulator said
    message: string
    // the limit the run went over, if that is why it was stopped
    limit: Limit | null
    // the line the run was on when it was stopped
    line: number | null
    // go to the editor, at this place of the code
    onChange: (place: { line: number, column: number } | null) => void
}

// The run view of code that has no run to show, like calls far too deep or an import: there is
// nothing to play, so it says why, shows the line the computer was on, and leads back to the
// editor. A loop that never ends is not such code: its run is kept and says where it was stopped.
const RunStopped: React.FC<RunStoppedProps> = ({ code, message, limit, line, onChange }) => {
    const excerpt = line === null ? null : getCodeExcerpt(code, { line, column: null })
    const place = excerpt ? { line: excerpt.markLine, column: 1 } : null

    return (
        <div className='h-full overflow-y-auto bg-slate-100'>
            <StageNotice message={message} isSyntaxError={false} limit={limit}>
                {excerpt && (
                    <>
                        <p className='mt-3 text-sm text-slate-700'>The computer was on line {excerpt.markLine} when it was stopped:</p>
                        <MistakeLines excerpt={excerpt} hasMark={false} label='The lines around the place the run was stopped' className='mt-2 bg-white' />
                    </>
                )}
                <Button onClick={() => onChange(place)} className='mt-4'>
                    <PencilIcon aria-hidden='true' />
                    Change the code
                </Button>
            </StageNotice>
        </div>
    )
}

export default RunStopped
