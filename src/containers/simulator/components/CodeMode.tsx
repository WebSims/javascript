import React, { useEffect, useState, useRef } from 'react'

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import CodeArea from '@/components/simulator/code-area/CodeArea'
import CheatSheetAccordion from './CheatSheetAccordion'
import { useResponsive } from '@/hooks/useResponsive'
import CodeEditor, { CodeEditorRef } from '@/components/code-editor/CodeEditor'
import { askEditorJump, hasEditorJump, onJumpAsked, type EditorPlace } from '@/lib/editorJump'

type PhoneTab = 'EDITOR' | 'PARSED'

// The tab of the phone layout that was open last, kept while the page is.
let lastTab: PhoneTab = 'EDITOR'

const CodeMode: React.FC = () => {
  const { isDesktop } = useResponsive()
  const codeEditorRef = useRef<CodeEditorRef>(null)

  const [isCheatSheetOpen, setIsCheatSheetOpen] = useState(true)
  // On a phone the editor shows first: the whole program is there to read and to change. Later
  // in the visit, code mode opens on the tab the learner was on, unless the run view sent them
  // to a place in the code.
  const [tab, setShownTab] = useState<PhoneTab>(() => hasEditorJump() ? 'EDITOR' : lastTab)
  const setTab = (next: PhoneTab) => {
    lastTab = next
    setShownTab(next)
  }
  // On a phone the editor needs the room, so the cheat sheet starts shut there. It belongs with
  // the parts: a tap on a part opens its entry. Each tab keeps what the learner chose for it.
  const [isSheetOpenIn, setIsSheetOpenIn] = useState<Record<PhoneTab, boolean>>({ EDITOR: false, PARSED: true })
  const isPhoneSheetOpen = isSheetOpenIn[tab]
  const setIsPhoneSheetOpen = (isOpen: boolean) => setIsSheetOpenIn(current => ({ ...current, [tab]: isOpen }))

  // A place asked for from outside code mode, like from the note above the code: on a phone
  // the editor opens.
  useEffect(() => onJumpAsked(() => {
    lastTab = 'EDITOR'
    setShownTab('EDITOR')
  }), [])

  // The parts point at a place, like a mistake: the editor goes there. On a phone it opens first.
  const handleShowPlace = (place: EditorPlace) => {
    askEditorJump(place)
    setTab('EDITOR')
  }

  const handleTabChange = (value: string) => {
    setTab(value as PhoneTab)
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
        maxSize={isPhoneSheetOpen ? "70%" : "5%"}
        minSize="30%"
        onResize={(size) => {
          if (Math.round(size.asPercentage) === 5) {
            setIsPhoneSheetOpen(false)
          }
        }}
      >
        <CheatSheetAccordion open={isPhoneSheetOpen} onOpenChange={setIsPhoneSheetOpen} />
      </ResizablePanel>
    </ResizablePanelGroup >
  )
}

export default CodeMode