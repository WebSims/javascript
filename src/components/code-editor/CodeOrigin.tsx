import React, { useSyncExternalStore } from 'react'
import { Undo2Icon } from 'lucide-react'
import { getExampleById } from '@/configs/examples'
import { useCodeAddress } from '@/hooks/useCodeAddress'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { hasEarlierFiles, restoreEarlierFiles, subscribeEarlier } from '@/lib/storage'

// Says whose code is in the editor: an example, a shared program, or the learner's own. A
// change to an example or a shared program makes it the learner's own code; the program it
// takes the place of can be brought back from here.
const CodeOrigin: React.FC = () => {
    const { exampleId, isOwn } = useCodeAddress()
    const { initializeFiles } = useSimulatorStore()
    const hasEarlier = useSyncExternalStore(subscribeEarlier, hasEarlierFiles, () => false)

    const handleRestore = () => {
        const files = restoreEarlierFiles()
        if (files) initializeFiles(files)
    }

    if (!isOwn) {
        const example = exampleId ? getExampleById(exampleId) : undefined
        return (
            <p className='ml-auto min-w-0 truncate px-3 text-xs text-slate-500' title={example?.description}>
                {exampleId ? <>Example{example && <>: <span className='font-medium text-slate-700'>{example.title}</span></>}</> : 'Shared program'} · a change makes it yours
            </p>
        )
    }

    if (hasEarlier) {
        return (
            <button
                type='button'
                onClick={handleRestore}
                title='A change to an example or a shared program took the place of your code. This brings it back.'
                className='ml-auto mr-1.5 flex min-w-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600'
            >
                <Undo2Icon aria-hidden='true' className='h-3.5 w-3.5 flex-none' />
                <span className='truncate'>Bring back my earlier code</span>
            </button>
        )
    }

    return <p className='ml-auto min-w-0 truncate px-3 text-xs text-slate-500'>Kept on this device</p>
}

export default CodeOrigin
