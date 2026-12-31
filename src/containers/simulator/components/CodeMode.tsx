import React, { useState } from 'react'

import CheatSheet from '@/components/simulator/cheat-sheet/CheatSheet'
import { useResponsive } from '@/hooks/useResponsive'
import CodeEditor from '@/components/code-editor/CodeEditor'

// Whether the cheat sheet ribbon is open, kept while the page is. On a phone the editor needs the
// room, so it starts shut there.
const isSheetOpenOn = { computer: true, phone: false }

type CodeModeProps = {
  // true while the starter program invites a first change
  hasInvite: boolean
}

// Code mode: the editor, which shows the parts of the code right on the text, and the cheat sheet
// under it.
const CodeMode: React.FC<CodeModeProps> = ({ hasInvite }) => {
  const { isDesktop } = useResponsive()
  const [isOpenOn, setIsOpenOn] = useState(isSheetOpenOn)
  const screen = isDesktop ? 'computer' : 'phone'
  const setIsOpen = (isOpen: boolean) => {
    isSheetOpenOn[screen] = isOpen
    setIsOpenOn({ ...isSheetOpenOn })
  }

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1">
        <CodeEditor hasInvite={hasInvite} />
      </div>
      <CheatSheet isRoomy={isDesktop} isOpen={isOpenOn[screen]} onOpenChange={setIsOpen} />
    </div>
  )
}

export default CodeMode
