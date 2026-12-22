import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'

import CodeMode from './components/CodeMode'
import MainLayout from '@/layouts/MainLayout'
import RunMode from './components/RunMode'
import EmailReminder from './components/EmailReminder'

import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import useSimulatorHotkeys from '@/hooks/useSimulatorHotkeys'
import { useModeToggle } from '@/hooks/useModeToggle'
import useEmailReminderTrigger from '@/hooks/useEmailReminderTrigger'
import { CodeLinkProvider } from '@/contexts/CodeLinkContext'
import Welcome from '@/components/simulator/start/Welcome'
import TryChange from '@/components/simulator/start/TryChange'
import NoCode from '@/components/simulator/start/NoCode'
import CodeMistake from '@/components/simulator/start/CodeMistake'
import RunStopped from '@/components/simulator/start/RunStopped'
import LostPage from '@/containers/lost/LostPage'
import { askEditorJump, type EditorPlace } from '@/lib/editorJump'
import ShareProgram from '@/components/simulator/share/ShareProgram'
import { useCodeAddress } from '@/hooks/useCodeAddress'
import { usePageTitle } from '@/hooks/usePageTitle'
import { getExampleById } from '@/configs/examples'
import { STARTER_CHANGE, STARTER_CODE, STARTER_FILE, getStarterFiles } from '@/configs/starter'
import { isWelcomeSeen, markTryChange, markWelcomeSeen, readSavedFiles, readTryChange } from '@/lib/storage'

const exampleFiles = import.meta.glob('/src/examples/**', { query: '?raw', import: 'default', eager: true })

const getExamplesMap = () => {
  const map = {} as Record<string, Record<string, string>>
  Object.entries(exampleFiles).forEach(([path, content]) => {
    const relPathMatch = path.match(/\/src\/examples\/(.+)$/)
    if (!relPathMatch) return
    const relPath = relPathMatch[1]
    const exampleId = relPath.split('/')[0]
    if (!map[exampleId]) map[exampleId] = {}
    map[exampleId][relPath] = content as string
  })
  return map
}
const examplesMap = getExamplesMap()

const SimulatorContainer: React.FC = () => {
  const navigate = useNavigate()
  const { exampleId, sharedCode, isOwn, ownPath } = useCodeAddress()
  const { files, initializeFiles, activeFile, astError, simulatorError, runLimit, runLimitLine, isRunning } = useSimulatorStore()
  const { currentMode, toggleMode } = useModeToggle()
  const { shouldShowDrawer, dismissDrawer } = useEmailReminderTrigger()
  const isBlank = (files[activeFile] ?? '').trim() === ''

  // The tab names the code that is open, and the run view when it shows.
  const example = exampleId ? getExampleById(exampleId) : undefined
  // an address like /examples/typo names no example
  const isLost = !!exampleId && !examplesMap[exampleId]
  usePageTitle(
    example ? example.title : exampleId ? 'Example not found' : sharedCode !== null ? 'Shared program' : 'Playground',
    example && 'Example',
    currentMode === 'RUN' && !isLost && 'Run view',
  )

  // The welcome note is for a newcomer who has not run anything yet. Closing it, or running
  // the code once, ends it for good.
  const [isWelcomeOpen, setIsWelcomeOpen] = useState(() => !isWelcomeSeen())
  const hasRun = currentMode === 'RUN' && !isBlank && !astError
  if (isWelcomeOpen && hasRun) setIsWelcomeOpen(false)
  useEffect(() => {
    if (hasRun) markWelcomeSeen()
  }, [hasRun])

  // "Your turn": the note after the first run. It is ready once the starter program was run
  // as it came, and done for good once the learner ran a change of their own or closed it.
  const isStarter = (files[activeFile] ?? '') === STARTER_CODE
  const [tryChange, setTryChange] = useState(readTryChange)
  const nextTryChange = !hasRun || !isOwn ? tryChange
    : isStarter && tryChange === null ? 'ready'
      : !isStarter && tryChange === 'ready' ? 'done'
        : tryChange
  if (nextTryChange !== tryChange) setTryChange(nextTryChange)
  useEffect(() => {
    if (tryChange) markTryChange(tryChange)
  }, [tryChange])
  const isTryOpen = tryChange === 'ready' && isOwn && !isWelcomeOpen && !isBlank

  // From a mistake the run view points at, the editor opens at that place.
  const handleFix = (place: EditorPlace | null) => {
    if (place) askEditorJump(place)
    toggleMode()
  }

  const handleWelcomeClose = () => {
    markWelcomeSeen()
    setIsWelcomeOpen(false)
  }

  useEffect(() => {
    if (exampleId) {
      const exampleFiles = examplesMap[exampleId]
      if (exampleFiles) {
        initializeFiles(exampleFiles)
      } else {
        initializeFiles({ 'src/main.js': '' })
      }
    } else if (sharedCode !== null) {
      // A shared link brings its program. It is not kept until the learner changes it.
      initializeFiles({ [STARTER_FILE]: sharedCode })
    } else {
      // A first visit finds a small program instead of an empty editor.
      initializeFiles(readSavedFiles() ?? getStarterFiles())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exampleId, sharedCode])

  useSimulatorHotkeys({
    files,
    activeFile,
    mode: currentMode,
    toggleMode,
    ownPath: isOwn ? null : ownPath,
    navigate
  })

  // Say so, in place of an empty editor.
  if (isLost) return <LostPage isExample />

  return (
    <MainLayout headerTools={<ShareProgram />}>
      <main className='h-full'>
        <h1 className='sr-only'>
          {currentMode === 'RUN' ? 'Run view: watch the code run step by step' : 'Playground: write JavaScript and see its parts'}
        </h1>
        {currentMode === 'CODE' && (
          <div className='flex h-full flex-col'>
            {isWelcomeOpen && !isBlank && <Welcome onRun={toggleMode} onClose={handleWelcomeClose} />}
            {isTryOpen && (
              <TryChange
                isChanged={!isStarter}
                onShow={() => askEditorJump({ line: STARTER_CHANGE.line, column: STARTER_CHANGE.column, length: STARTER_CHANGE.from.length })}
                onRun={toggleMode}
                onClose={() => setTryChange('done')}
              />
            )}
            <div className='min-h-0 flex-1'>
              <CodeLinkProvider><CodeMode /></CodeLinkProvider>
            </div>
          </div>
        )}
        {currentMode === 'RUN' && (
          isBlank ? <NoCode onWrite={toggleMode} />
            : astError ? <CodeMistake code={files[activeFile] ?? ''} error={astError} onFix={handleFix} />
              : simulatorError && !isRunning ? <RunStopped code={files[activeFile] ?? ''} message={simulatorError} limit={runLimit} line={runLimitLine} onChange={handleFix} />
                : <RunMode isFree />
        )}
      </main>
      <EmailReminder
        isOpen={shouldShowDrawer}
        onClose={dismissDrawer}
      />
    </MainLayout>
  )
}

export default SimulatorContainer