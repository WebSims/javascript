import { describe, expect, it, vi } from 'vitest'
import { createSeekHead } from '@/contexts/simulator/seekHead'

describe('the knob of the slider while it is held', () => {
    it('is nowhere until it is held, and tells who listens where it goes', () => {
        const head = createSeekHead()
        const listener = vi.fn()
        const stop = head.subscribe(listener)
        expect(head.get()).toBeNull()
        head.set(3.4)
        head.set(3.4)
        head.set(null)
        expect(listener).toHaveBeenCalledTimes(2)
        stop()
        head.set(1)
        expect(listener).toHaveBeenCalledTimes(2)
    })
})
