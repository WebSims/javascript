import React, { useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { CHAR_RATIO, Vec3, shorten } from '@/components/stage/layout'
import { Tile } from '@/components/stage/primitives'
import { COLORS, getObjectColor } from '@/components/stage/colors'

type FlightTokenProps = {
    text: string
    objectRef?: number
    from: Vec3
    to: Vec3
    size: number
    stays: boolean
    isAnimated: boolean
    onLand: () => void
}

export const FLIGHT_SECONDS = 0.45
const HOVER_HEIGHT = 0.95

const easeInOut = (t: number) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2

// A value on the move: it flies in an arc from where it was to where it is needed.
// A value that "stays" keeps hovering over its target, waiting to be used in the next step.
const FlightToken: React.FC<FlightTokenProps> = ({ text, objectRef, from, to, size, stays, isAnimated, onLand }) => {
    const groupRef = useRef<THREE.Group>(null)
    const startRef = useRef<number | null>(null)
    const hasLandedRef = useRef(false)
    const objectColor = objectRef !== undefined ? getObjectColor(objectRef) : null
    const label = shorten(text, 16)

    useFrame(({ clock, invalidate }) => {
        const group = groupRef.current
        if (!group) return
        if (startRef.current === null) startRef.current = clock.elapsedTime
        const progress = isAnimated ? Math.min(1, (clock.elapsedTime - startRef.current) / FLIGHT_SECONDS) : 1
        const eased = easeInOut(progress)
        const restHeight = stays ? HOVER_HEIGHT : 0.05
        const distance = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2])
        const arc = Math.sin(Math.PI * progress) * (0.7 + distance * 0.12)
        const bob = progress === 1 ? Math.sin(clock.elapsedTime * 3) * 0.04 : 0

        group.position.set(
            THREE.MathUtils.lerp(from[0], to[0], eased),
            THREE.MathUtils.lerp(from[1], to[1] + restHeight, eased) + arc + bob,
            THREE.MathUtils.lerp(from[2], to[2], eased),
        )
        group.visible = progress < 1 || stays
        if (group.visible) invalidate()

        if (progress === 1 && !hasLandedRef.current) {
            hasLandedRef.current = true
            onLand()
        }
    })

    return (
        <group ref={groupRef} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
            <Tile
                width={(label.length + 1.2) * size * CHAR_RATIO}
                depth={size * 1.5}
                thickness={0.08}
                color={objectColor ?? (stays ? COLORS.answer : COLORS.moving)}
                text={label}
                textColor={objectColor || stays ? '#ffffff' : COLORS.movingText}
                size={size}
            />
        </group>
    )
}

export default FlightToken
