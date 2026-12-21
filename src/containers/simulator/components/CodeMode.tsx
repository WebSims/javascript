import React, { useState, useRef } from 'react'

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import CodeArea from '@/components/simulator/code-area/CodeArea'
import CheatSheetAccordion from './CheatSheetAccordion'
import { useResponsive } from '@/hooks/useResponsive'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import CodeEditor, { CodeEditorRef } from '@/components/code-editor/CodeEditor'
import { askEditorJump, hasEditorJump, type EditorPlace } from '@/lib/editorJump'

const CodeMode: React.FC = () => {
  const { isDesktop } = useResponsive()
  const { updateFileContent, activeFile, files } = useSimulatorStore()
  const fileContent = files[activeFile]
  const codeEditorRef = useRef<CodeEditorRef>(null)

  const [isCheatSheetOpen, setIsCheatSheetOpen] = useState(true)
  // On a phone the parts show first. When the run view sent the learner to a place in the code,
  // the editor shows first.
  const [tab, setTab] = useState(() => hasEditorJump() ? 'EDITOR' : 'PARSED')

  // The parts point at a place, like a mistake: the editor goes there. On a phone it opens first.
  const handleShowPlace = (place: EditorPlace) => {
    askEditorJump(place)
    setTab('EDITOR')
  }

  const handleTabChange = (value: string) => {
    setTab(value)
    updateFileContent(activeFile, fileContent)
    if (value === "EDITOR") {
      // Use setTimeout to ensure the tab content is rendered before focusing
      setTimeout(() => {
        codeEditorRef.current?.focus()
      }, 0)
    }
  }

  if (isDesktop) {
    return (
      <ResizablePanelGroup orientation="vertical">
        <ResizablePanel>
          <ResizablePanelGroup orientation="horizontal">
            <ResizablePanel minSize="20%" maxSize="80%">
              <CodeEditor />
            </ResizablePanel>
            <ResizableHandle withHandle aria-label="Width of the editor and the parts" className="bg-slate-100 hover:bg-slate-200 transition-colors" />
            <ResizablePanel>
              <CodeArea onShowPlace={handleShowPlace} />
            </ResizablePanel>
          </ResizablePanelGroup >
        </ResizablePanel>
        <ResizableHandle withHandle aria-label="Height of the cheat sheet" className="bg-slate-100 hover:bg-slate-200 transition-colors" />
        <ResizablePanel
          defaultSize="30%"
          minSize="30%"
          maxSize={isCheatSheetOpen ? "70%" : "5%"}
        >
          <CheatSheetAccordion onOpenChange={setIsCheatSheetOpen} />
        </ResizablePanel>
      </ ResizablePanelGroup>
    )
  }

  return (
    <ResizablePanelGroup orientation="vertical">
      <ResizablePanel className='p-1'>
        <Tabs
          className='h-full'
          value={tab}
          onValueChange={handleTabChange}
        >
          <TabsList>
            <TabsTrigger value="EDITOR">Editor</TabsTrigger>
            <TabsTrigger value="PARSED">Parts</TabsTrigger>
          </TabsList>
          <div className='h-[calc(100%-44px)]'>
            <TabsContent value="EDITOR" className='h-full overflow-auto'>
              <CodeEditor ref={codeEditorRef} />
            </TabsContent>
            <TabsContent value="PARSED" className='h-full overflow-auto'>
              <CodeArea onShowPlace={handleShowPlace} />
            </TabsContent>
          </div>
        </Tabs>
      </ResizablePanel>
      <ResizableHandle withHandle aria-label="Height of the cheat sheet" className="bg-slate-100 hover:bg-slate-200 transition-colors" />
      <ResizablePanel
        defaultSize="50%"
        maxSize={isCheatSheetOpen ? "70%" : "5%"}
        minSize="30%"
        onResize={(size) => {
          if (Math.round(size.asPercentage) === 5) {
            setIsCheatSheetOpen(false)
          }
        }}
      >
        <CheatSheetAccordion open={isCheatSheetOpen} onOpenChange={setIsCheatSheetOpen} />
      </ResizablePanel>
    </ResizablePanelGroup >
  )
}

export default CodeMode