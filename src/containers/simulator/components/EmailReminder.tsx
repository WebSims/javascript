import React, { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import ShareButton from '@/components/ui/share-button'
import { MailIcon, X } from 'lucide-react'
import {
    Drawer,
    DrawerContent,
    DrawerDescription,
    DrawerFooter,
    DrawerHeader,
    DrawerTitle,
} from '@/components/ui/drawer'
import { getMailLink } from '@/lib/share'
import { isPlayerUsed, isWelcomeSeen } from '@/lib/storage'

interface EmailReminderProps {
    isOpen: boolean
    onClose: () => void
}

const EMAIL_REMINDER_COUNT_KEY = 'emailReminderCount'
// The reminder is said once on a device: a learner who closed it has read it.
const MAX_SHOW_COUNT = 1

const getShowCount = (): number => {
    try {
        const stored = localStorage.getItem(EMAIL_REMINDER_COUNT_KEY)
        return stored ? parseInt(stored, 10) : 0
    } catch {
        return 0
    }
}

const incrementShowCount = (): void => {
    try {
        localStorage.setItem(EMAIL_REMINDER_COUNT_KEY, (getShowCount() + 1).toString())
    } catch {
        // nothing is kept
    }
}

// A newcomer first gets to run the code and use the player. The reminder waits for a later
// visit: it asks once, when the page loads, if that first run is behind the learner.
const WAS_PAST_FIRST_RUN = isWelcomeSeen() && isPlayerUsed()

const EmailReminder: React.FC<EmailReminderProps> = ({ isOpen, onClose }) => {
    const [isDragging, setIsDragging] = useState(false)

    // Each time the drawer is asked to open, the counter says if it may show.
    const [opening, setOpening] = useState({ isOpen: false, isAllowed: false })
    if (opening.isOpen !== isOpen) {
        setOpening({ isOpen, isAllowed: isOpen && WAS_PAST_FIRST_RUN && getShowCount() < MAX_SHOW_COUNT })
    }
    const shouldRender = opening.isOpen && opening.isAllowed

    // An opening that shows is counted. One that may not show is closed at once.
    useEffect(() => {
        if (!opening.isOpen) return
        if (opening.isAllowed) incrementShowCount()
        else onClose()
    }, [opening, onClose])

    const handleClose = () => {
        onClose()
    }

    const handleDragStart = () => {
        setIsDragging(true)
    }

    const handleDragEnd = () => {
        // Reset dragging state after a short delay to allow for potential close
        setTimeout(() => {
            setIsDragging(false)
        }, 100)
    }

    const handleExplicitClose = () => {
        setIsDragging(true) // Allow explicit close
        handleClose()
    }

    const handleOpenChange = (open: boolean) => {
        // Only allow closing if we're dragging or explicitly closing
        if (!open && isDragging) {
            handleClose()
            setIsDragging(false)
        }
    }

    // Nothing is drawn when the reminder may not show
    if (!shouldRender) {
        return null
    }

    return (
        <Drawer
            open={isOpen}
            onOpenChange={handleOpenChange}
            shouldScaleBackground={false}
        >
            <DrawerContent
                onPointerDown={handleDragStart}
                onTouchStart={handleDragStart}
                onPointerUp={handleDragEnd}
                onTouchEnd={handleDragEnd}
                onPointerCancel={handleDragEnd}
            >
                <button
                    onClick={handleExplicitClose}
                    className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-hidden focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none z-10"
                    tabIndex={0}
                    aria-label="Close drawer"
                >
                    <X className="h-4 w-4" />
                </button>
                <DrawerHeader>
                    <DrawerTitle>There is more room on a computer</DrawerTitle>
                    <DrawerDescription>
                        Everything works on a phone. On a bigger screen you see the editor, the parts of the code and the cheat sheet side by side. Send yourself the link for later.
                    </DrawerDescription>
                </DrawerHeader>

                <DrawerFooter className="pt-0">
                    <div className="flex gap-3">
                        <Button asChild className="flex-1">
                            <a href={getMailLink(window.location.href)} onClick={handleExplicitClose}>
                                <MailIcon aria-hidden="true" />
                                Email me the link
                            </a>
                        </Button>
                        <ShareButton
                            variant="outline"
                            size="icon"
                            className="shrink-0"
                            title="WebSims JS"
                        />
                    </div>
                </DrawerFooter>
            </DrawerContent>
        </Drawer>
    )
}

export default EmailReminder
