import React, { useEffect, useState, useRef } from 'react'

import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import CodeArea from '@/components/simulator/code-area/CodeArea'
import CheatSheet from '@/components/simulator/cheat-sheet/CheatSheet'
import { useResponsive } from '@/hooks/useResponsive'
import CodeEditor, { CodeEditorRef } from '@/components/code-editor/CodeEditor'
import { askEditorJump, hasEditorJump, onJumpAsked, type EditorPlace } from '@/lib/editorJump'

type PhoneTab = 'EDITOR' | 'PARSED'

// The tab of the phone layout that was open last, kept while the page is.
let lastTab: PhoneTab = 'EDITOR'
// Whether the cheat sheet ribbon is open on a computer, kept while the page is.
let isWideSheetOpen = true

type CodeModeProps = {
  // true while the starter program invites a first change
  hasInvite: boolean
}

const CodeMode: React.FC<CodeModeProps> = ({ hasInvite }) => {
  const { isDesktop } = useResponsive()
  const codeEditorRef = useRef<CodeEditorRef>(null)

  const [isCheatSheetOpen, setIsCheatSheetOpenState] = useState(isWideSheetOpen)
  const setIsCheatSheetOpen = (isOpen: boolean) => {
    isWideSheetOpen = isOpen
    setIsCheatSheetOpenState(isOpen)
  }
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

  // A place asked for from outside code mode, like from a mistake: on a phone the editor
  // opens.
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

  // On a computer the cheat sheet is a ribbon under the editor and the parts.
  if (isDesktop) {
    return (
      <div className="flex h-full flex-col">
        <div className="min-h-0 flex-1">
          <ResizablePanelGroup orientation="horizontal">
            <ResizablePanel minSize="20%" maxSize="80%">
              <CodeEditor hasInvite={hasInvite} />
            </ResizablePanel>
            <ResizableHandle
              aria-label="Width of the editor and the parts"
              className="bg-slate-200 after:z-10 after:rounded-full after:transition-colors after:duration-150 data-[separator=hover]:after:bg-sky-300 data-[separator=active]:after:bg-sky-500"
            />
            <ResizablePanel>
              <CodeArea onShowPlace={handleShowPlace} />
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
        <CheatSheet isRoomy isOpen={isCheatSheetOpen} onOpenChange={setIsCheatSheetOpen} />
      </div>
    )
  }

  // On a phone the ribbon sits at the bottom, under the thumb.
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 p-1">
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
              <CodeEditor ref={codeEditorRef} hasInvite={hasInvite} />
            </TabsContent>
            <TabsContent value="PARSED" className='h-full overflow-auto'>
              <CodeArea onShowPlace={handleShowPlace} />
            </TabsContent>
          </div>
        </Tabs>
      </div>
      <CheatSheet isOpen={isPhoneSheetOpen} onOpenChange={setIsPhoneSheetOpen} />
    </div>
  )
}

export default CodeMode
