import React from 'react'
import ShareButton from '@/components/ui/share-button'
import { useCodeAddress } from '@/hooks/useCodeAddress'
import { useModeToggle } from '@/hooks/useModeToggle'
import { useResponsive } from '@/hooks/useResponsive'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { getSharePath } from '@/lib/share'

// The button that gives the program in the editor to someone else, as a link that opens it
// in the view the learner is in. A phone opens its share sheet; elsewhere the link is copied.
const ShareProgram: React.FC = () => {
    const { files, activeFile } = useSimulatorStore()
    const { exampleId } = useCodeAddress()
    const { currentMode } = useModeToggle()
    const { isDesktop } = useResponsive()

    const code = files[activeFile] ?? ''
    if (code.trim() === '') return null

    const path = getSharePath({ code, exampleId, isRunning: currentMode === 'RUN' })

    return (
        <ShareButton
            url={window.location.origin + path}
            title='A JavaScript program, step by step'
            label='Share this program'
            size={isDesktop ? 'sm' : 'icon'}
            showText={isDesktop}
        />
    )
}

export default ShareProgram
