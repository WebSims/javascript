import React, { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Share2, Copy, Check } from 'lucide-react'

interface ShareButtonProps {
    url?: string
    title?: string
    text?: string
    // what a screen reader calls the button
    label?: string
    className?: string
    variant?: 'default' | 'outline' | 'ghost' | 'destructive' | 'secondary'
    size?: 'default' | 'sm' | 'lg' | 'icon'
    showText?: boolean
}

const ShareButton: React.FC<ShareButtonProps> = ({
    url = window.location.href,
    title = document.title,
    text = '',
    label,
    className = '',
    variant = 'outline',
    size = 'default',
    showText = false
}) => {
    const canShare = typeof navigator !== 'undefined' && 'share' in navigator

    // After a copy the button says so for a moment.
    const [isCopied, setIsCopied] = useState(false)
    const copiedRef = useRef(0)
    useEffect(() => () => window.clearTimeout(copiedRef.current), [])
    const showCopied = () => {
        setIsCopied(true)
        window.clearTimeout(copiedRef.current)
        copiedRef.current = window.setTimeout(() => setIsCopied(false), 2000)
    }

    const handleShare = async () => {
        if (canShare) {
            try {
                await navigator.share({
                    title,
                    text,
                    url
                })
            } catch (error) {
                // User cancelled or error occurred, fall back to clipboard
                if (error instanceof Error && error.name !== 'AbortError') {
                    handleFallbackShare()
                }
            }
        } else {
            handleFallbackShare()
        }
    }

    const handleFallbackShare = async () => {
        try {
            await navigator.clipboard.writeText(url)
            showCopied()
        } catch {
            // Fallback to manual copy
            const textArea = document.createElement('textarea')
            textArea.value = url
            document.body.appendChild(textArea)
            textArea.select()
            document.execCommand('copy')
            document.body.removeChild(textArea)
            showCopied()
        }
    }

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            handleShare()
        }
    }

    return (
        <>
        <span role='status' className='sr-only'>{isCopied ? 'Link copied' : ''}</span>
        <Button
            onClick={handleShare}
            onKeyDown={handleKeyDown}
            variant={variant}
            size={size}
            className={className}
            tabIndex={0}
            aria-label={label ?? (canShare ? 'Share this page' : 'Copy link to clipboard')}
        >
            {isCopied ? (
                <>
                    <Check className={`h-4 w-4${showText ? ' mr-2' : ''}`} />
                    {showText && 'Copied'}
                </>
            ) : canShare ? (
                <>
                    <Share2 className={`h-4 w-4${showText ? ' mr-2' : ''}`} />
                    {showText && 'Share'}
                </>
            ) : (
                <>
                    <Copy className={`h-4 w-4${showText ? ' mr-2' : ''}`} />
                    {showText && 'Copy Link'}
                </>
            )}
        </Button>
        </>
    )
}

export default ShareButton
