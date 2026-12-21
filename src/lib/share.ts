import { getExamplePath } from '@/configs/examples'

// A link that opens the learner's own mail app with a page's address in a new message. No
// address is asked for and nothing is sent from here.
export const getMailLink = (url: string) => {
    const subject = 'WebSims JS: open this on a computer'
    const body = `Open this link on a computer:\n${url}`
    return `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

// A program travels in a link: its text, as UTF-8 bytes in the URL-safe base64 alphabet, in
// the `code` part of the address. Nothing is sent anywhere: whoever opens the link gets the
// code from the address itself.
export const SHARE_PARAM = 'code'

export const encodeCode = (code: string): string => {
    let binary = ''
    new TextEncoder().encode(code).forEach(byte => {
        binary += String.fromCharCode(byte)
    })
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// The code a link carries, or null when it carries none or it can't be read.
export const decodeCode = (text: string | null): string | null => {
    if (!text || !/^[A-Za-z0-9_-]+$/.test(text)) return null
    try {
        const binary = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
        const bytes = Uint8Array.from(binary, char => char.charCodeAt(0))
        const code = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
        return code.trim() === '' ? null : code
    } catch {
        return null
    }
}

type Shared = {
    code: string
    // an example that was not changed is shared by its own short address
    exampleId?: string
    // the link opens the run view
    isRunning: boolean
}

// The address, from the root of the site, that opens this program.
export const getSharePath = ({ code, exampleId, isRunning }: Shared): string => {
    if (exampleId) {
        const { pathname, search } = getExamplePath(exampleId, isRunning)
        return pathname + search
    }
    return `/?${SHARE_PARAM}=${encodeCode(code)}${isRunning ? '&mode=run' : ''}`
}
