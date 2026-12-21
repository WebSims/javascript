import { describe, expect, it } from 'vitest'
import { getMailLink } from '@/lib/share'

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
