import React, { useState } from 'react'
import { ChevronDownIcon, ChevronUpIcon, BookOpenIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useCodeLink } from '@/hooks/useCodeLink'
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import CheatSheetBox from '@/components/simulator/cheat-sheet/components/CheatSheetBox'
import { SHEET } from '@/components/simulator/cheat-sheet/sheet'
import { Group } from '@/components/code-view/tones'
import { useResponsive } from '@/hooks/useResponsive'
import CheatSheet from '@/components/simulator/cheat-sheet/CheatSheet'

interface CheatSheetAccordionProps {
    open?: boolean
    onOpenChange?: (isOpen: boolean) => void
}

const CheatSheetAccordion: React.FC<CheatSheetAccordionProps> = ({ open = true, onOpenChange }) => {
    const { isDesktop } = useResponsive()
    const { group, setGroup } = useCodeLink()
    const [isOpen, setIsOpen] = useState<boolean>(open)
    // When the parent opens or shuts it, it follows.
    const [lastOpen, setLastOpen] = useState<boolean>(open)
    if (lastOpen !== open) {
        setLastOpen(open)
        setIsOpen(open)
    }

    const handleOpenChange = (value: boolean) => {
        setIsOpen(value)
        onOpenChange?.(value)
    }

    return (
        <div className='h-full'>
            <Tabs
                value={group}
                onValueChange={(value) => setGroup(value as Group)}
                className='w-full h-full'
            >
                <div className='h-full w-full flex flex-col justify-center'>
                    {/* Shut, it is a thin bar: on a phone a tap anywhere on the bar opens it. */}
                    <div
                        onClick={!isOpen && !isDesktop ? () => handleOpenChange(true) : undefined}
                        className={`flex items-center justify-between px-2 lg:px-3 ${isOpen && isDesktop ? 'py-2 border-b border-slate-100' : 'py-1 text-sm'}`}
                    >
                        {isOpen && !isDesktop ? (
                            <TabsList>
                                {SHEET.map((entry) => (
                                    <TabsTrigger key={entry.id} value={entry.id}>
                                        {entry.title}
                                    </TabsTrigger>
                                ))}
                            </TabsList>
                        ) : (
                            <div className="flex items-center gap-2">
                                <BookOpenIcon className={`${isOpen ? 'h-5 w-5' : 'h-4 w-4'} text-muted-foreground`} />
                                <h2 className="font-semibold text-foreground">Cheat Sheet</h2>
                                {isOpen && isDesktop && (
                                    <p className="ml-2 text-xs text-slate-500">Every kind of part in JavaScript. Point at one to find it in your code.</p>
                                )}
                            </div>
                        )}
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={(event) => {
                                event.stopPropagation()
                                handleOpenChange(!isOpen)
                            }}
                            aria-label={isOpen ? "Collapse cheat sheet" : "Expand cheat sheet"}
                            aria-expanded={isOpen}
                            className={`${isDesktop || !isOpen ? 'h-6 w-6' : 'h-9 w-9'} hover:bg-accent/80 transition-colors`}
                        >
                            {isOpen ? (
                                <ChevronUpIcon className="transition-transform duration-200" />
                            ) : (
                                <ChevronDownIcon className="transition-transform duration-200" />
                            )}
                        </Button>
                    </div>
                    <div
                        className={`overflow-hidden transition-all duration-300 ease-in-out ${isOpen ? 'h-[calc(100%-48px)] opacity-100' : 'h-0 opacity-0'}`}
                    >
                        {isDesktop ? (
                            <CheatSheet />
                        ) : (
                            <div className="h-full relative">
                                {/* Every group stays on the page, so a change of tab can fade. */}
                                {SHEET.map((entry) => (
                                    <TabsContent
                                        key={entry.id}
                                        value={entry.id}
                                        forceMount
                                        inert={group !== entry.id}
                                        className={`absolute inset-0 transition-opacity duration-200 ${group === entry.id ? 'opacity-100' : 'opacity-0 pointer-events-none'
                                            }`}
                                    >
                                        <CheatSheetBox group={entry} />
                                    </TabsContent>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </Tabs>
        </div>
    )
}

export default CheatSheetAccordion