import { useNavigate, useParams } from 'react-router'
import { getStarterFiles } from '@/configs/starter'
import { useModeToggle } from '@/hooks/useModeToggle'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { saveFiles } from '@/lib/storage'

// Puts the starter program in the editor and keeps it as the learner's own code.
export const useStarter = () => {
    const navigate = useNavigate()
    const { exampleId } = useParams()
    const { currentMode } = useModeToggle()
    const { initializeFiles } = useSimulatorStore()

    const loadStarter = () => {
        const files = getStarterFiles()
        saveFiles(files)
        initializeFiles(files)
        // An example's address stands for that example's code, so the starter moves home.
        if (exampleId) navigate(currentMode === 'RUN' ? '/?mode=run' : '/', { replace: true })
    }

    return { loadStarter }
}
