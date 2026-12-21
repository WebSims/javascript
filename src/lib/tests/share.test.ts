import { describe, expect, it } from 'vitest'
import { SHARE_PARAM, decodeCode, encodeCode, getMailLink, getSharePath } from '@/lib/share'

describe('getMailLink', () => {
    it('opens a new message to nobody, with the page address in its text', () => {
        const link = getMailLink('https://example.org/examples/for-loop?mode=run&x=1')
        const url = new URL(link)
        expect(url.protocol).toBe('mailto:')
        expect(url.pathname).toBe('')
        expect(url.searchParams.get('body')).toBe('Open this link on a computer:\nhttps://example.org/examples/for-loop?mode=run&x=1')
        expect(url.searchParams.get('subject')).toContain('WebSims JS')
    })

    it('keeps spaces as %20, which mail apps read', () => {
        expect(getMailLink('https://example.org/')).not.toContain('+')
    })
})

describe('a program in a link', () => {
    const CODE = 'let name = "Zoë" // ☕ 你好\nconsole.log(`hi ${name}`)\n'

    it('comes out of the link as it went in', () => {
        expect(decodeCode(encodeCode(CODE))).toBe(CODE)
    })

    it('uses only letters, digits, - and _, which an address carries as they are', () => {
        const text = encodeCode('a>b ? c/d : e+f // ~~~ ???')
        expect(text).toMatch(/^[A-Za-z0-9_-]+$/)
        expect(encodeURIComponent(text)).toBe(text)
    })

    it('gives null for a link with no code or with text that is no code', () => {
        expect(decodeCode(null)).toBeNull()
        expect(decodeCode('')).toBeNull()
        expect(decodeCode('not base64!')).toBeNull()
        // one character too many for base64
        expect(decodeCode('abcde')).toBeNull()
        // bytes that are no UTF-8 text
        expect(decodeCode('_w')).toBeNull()
        // only blanks
        expect(decodeCode(encodeCode('  \n'))).toBeNull()
    })

    it('opens the program at the root of the site, in the run view when asked', () => {
        const path = getSharePath({ code: CODE, isRunning: false })
        const url = new URL(path, 'https://example.org')
        expect(url.pathname).toBe('/')
        expect(decodeCode(url.searchParams.get(SHARE_PARAM))).toBe(CODE)
        expect(url.searchParams.get('mode')).toBeNull()

        const running = new URL(getSharePath({ code: CODE, isRunning: true }), 'https://example.org')
        expect(running.searchParams.get('mode')).toBe('run')
        expect(decodeCode(running.searchParams.get(SHARE_PARAM))).toBe(CODE)
    })

    it('shares an example by its own short address', () => {
        expect(getSharePath({ code: CODE, exampleId: 'for-loop', isRunning: false })).toBe('/examples/for-loop')
        expect(getSharePath({ code: CODE, exampleId: 'for-loop', isRunning: true })).toBe('/examples/for-loop?mode=run')
    })
})
