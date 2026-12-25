import { describe, expect, it } from 'vitest'
import { Face, PLAIN_LIMIT, PLAIN_SHAPES, SHAPE_LIMIT, getFace, isGhost, toFace } from '@/components/stage/faces'

const facesOf = (peak: number) => Array.from({ length: peak }, (_, slot) => toFace(slot, peak))
const count = (faces: Face[], show: (face: Face) => string) => new Set(faces.map(show)).size

describe('the characters of a run', () => {
    it('are plain shapes, each in a color of its own, while there are few', () => {
        const faces = facesOf(PLAIN_LIMIT)
        expect(count(faces, face => face.shape)).toBe(PLAIN_LIMIT)
        expect(count(faces, face => face.color)).toBe(PLAIN_LIMIT)
        expect(faces.every(face => face.extra === 'none' && (PLAIN_SHAPES as readonly string[]).includes(face.shape))).toBe(true)
    })

    it('get richer shapes when there are more, and no two share a shape', () => {
        const faces = facesOf(SHAPE_LIMIT)
        expect(count(faces, face => face.shape)).toBe(SHAPE_LIMIT)
        expect(faces.every(face => face.extra === 'none')).toBe(true)
    })

    it('dress up in a crowd, and stay all different', () => {
        const faces = facesOf(500)
        expect(faces.every(face => face.extra !== 'none')).toBe(true)
        expect(count(faces, face => `${face.shape} ${face.color} ${face.extra}`)).toBe(500)
    })

    it('go by the number the run gave the object', () => {
        const crowd = { peak: 2, slots: new Map([[41, 0], [77, 1]]) }
        expect(getFace(crowd, 77)).toEqual(toFace(1, 2))
        // outside a run an object still has a face
        expect(getFace(null, 3)).toEqual(toFace(3, 0))
    })
})

describe('a ghost', () => {
    it('stands for a link to an object, an array or a promise on the stage', () => {
        expect(isGhost({ type: 'object', ref: 1 })).toBe(true)
        expect(isGhost({ type: 'array', ref: 1 })).toBe(true)
        expect(isGhost({ type: 'promise', ref: 1 })).toBe(true)
        expect(isGhost({ type: 'object' })).toBe(false)
        expect(isGhost({ type: 'function', ref: 1 })).toBe(false)
        expect(isGhost({ type: 'number' })).toBe(false)
    })
})
