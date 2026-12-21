import { useNavigate } from 'react-router'
import { getStarterFiles } from '@/configs/starter'
import { useCodeAddress } from '@/hooks/useCodeAddress'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { keepEarlierFiles, saveFiles } from '@/lib/storage'

// Puts the starter program in the editor and keeps it as the learner's own code.
export const useStarter = () => {
    const navigate = useNavigate()
    const { isOwn, ownPath } = useCodeAddress()
    const { initializeFiles } = useSimulatorStore()

    const loadStarter = () => {
        const files = getStarterFiles()
        if (!isOwn) keepEarlierFiles(files)
        saveFiles(files)
        initializeFiles(files)
        // The address of an example or a shared link stands for that code, so the starter moves home.
        if (!isOwn) navigate(ownPath, { replace: true })
    }

    return { loadStarter }
}
