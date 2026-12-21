import SimulatorContainer from './SimulatorContainer'
import { SimulatorProvider } from '@/contexts/SimulatorContext'
import { useModeToggle } from '@/hooks/useModeToggle'

// The playground with a simulator of its own: code mode and the run view of the learner's code
// or of an example.
const SimulatorPage = () => {
  const { currentMode } = useModeToggle()

  return (
    <SimulatorProvider mode={currentMode}>
      <SimulatorContainer />
    </SimulatorProvider>
  )
}

export default SimulatorPage
