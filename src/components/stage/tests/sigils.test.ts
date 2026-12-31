import { expect, it } from 'vitest'
import { toMark } from '@/core/stepViews/scrolls'
import { getSigil } from '@/components/stage/sigils'

it('gives no two functions the same sigil, up to 104 of them', () => {
    const looks = [
        ...Array.from({ length: 70 }, (_, index) => toMark(index)),
        ...Array.from({ length: 34 }, (_, index) => toMark(index, true)),
    ].map(mark => {
        const { shape, color } = getSigil(mark)
        return `${shape.body} ${color}`
    })
    expect(new Set(looks).size).toBe(104)
})

it('changes both the shape and the color from one function to the next', () => {
    const [first, second] = [getSigil(toMark(0)), getSigil(toMark(1))]
    expect(first.shape).not.toBe(second.shape)
    expect(first.color).not.toBe(second.color)
})
