import React, { useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Text } from '@react-three/drei'
import { FONT, GLYPHS } from '@/components/stage/fonts'

// Building blocks for a slab. All of them live in the slab's flat space:
// u goes right, v goes toward the viewer, height goes up from the slab's top face.
//
// The scene is drawn only when something changes. Anything that moves asks for the next
// frame with invalidate() until it has come to rest.

const BEVEL = 0.012

const makeRoundedRect = (width: number, depth: number, radius: number) => {
    const r = Math.min(radius, width / 2, depth / 2)
    const x = -width / 2
    const y = -depth / 2
    const shape = new THREE.Shape()
    shape.moveTo(x + r, y)
    shape.lineTo(x + width - r, y)
    shape.quadraticCurveTo(x + width, y, x + width, y + r)
    shape.lineTo(x + width, y + depth - r)
    shape.quadraticCurveTo(x + width, y + depth, x + width - r, y + depth)
    shape.lineTo(x + r, y + depth)
    shape.quadraticCurveTo(x, y + depth, x, y + depth - r)
    shape.lineTo(x, y + r)
    shape.quadraticCurveTo(x, y, x + r, y)
    return shape
}

type BlockProps = {
    u: number
    v: number
    width: number
    depth: number
    thickness: number
    top?: number
    radius?: number
    color: string
    hasShadow?: boolean
}

// A solid rounded block. (u, v) is its center, `top` the height of its top face.
export const Block: React.FC<BlockProps> = ({ u, v, width, depth, thickness, top = thickness, radius = 0.08, color, hasShadow = false }) => {
    const geometry = useMemo(() => {
        const shape = makeRoundedRect(width - BEVEL * 2, depth - BEVEL * 2, radius)
        const solid = new THREE.ExtrudeGeometry(shape, {
            depth: Math.max(thickness - BEVEL * 2, 0.001),
            bevelEnabled: true,
            bevelSize: BEVEL,
            bevelThickness: BEVEL,
            bevelSegments: 2,
            curveSegments: 8,
        })
        solid.translate(0, 0, BEVEL)
        return solid
    }, [width, depth, thickness, radius])

    return (
        <mesh geometry={geometry} position={[u, -v, top - thickness]} castShadow={hasShadow} receiveShadow>
            <meshStandardMaterial color={color} roughness={0.85} metalness={0} />
        </mesh>
    )
}

type PlateProps = {
    u: number
    v: number
    width: number
    depth: number
    height?: number
    radius?: number
    color: string
    opacity?: number
}

// A flat colored mark painted on the slab, such as a highlight. (u, v) is its center.
export const Plate: React.FC<PlateProps> = ({ u, v, width, depth, height = 0.004, radius = 0.06, color, opacity = 1 }) => {
    const geometry = useMemo(() => new THREE.ShapeGeometry(makeRoundedRect(width, depth, radius), 8), [width, depth, radius])

    return (
        <mesh geometry={geometry} position={[u, -v, height]} receiveShadow>
            <meshBasicMaterial color={color} transparent={opacity < 1} opacity={opacity} toneMapped={false} />
        </mesh>
    )
}

type LabelProps = {
    text: string
    u: number
    v: number
    height?: number
    size: number
    color: string
    opacity?: number
    isBold?: boolean
    align?: 'left' | 'center' | 'right'
}

// Text lying flat on the slab. Spaces are kept as written so columns line up.
export const Label: React.FC<LabelProps> = ({ text, u, v, height = 0.008, size, color, opacity = 1, isBold = false, align = 'left' }) => (
    <Text
        font={isBold ? FONT.bold : FONT.medium}
        characters={GLYPHS}
        fontSize={size}
        color={color}
        fillOpacity={opacity}
        anchorX={align}
        anchorY='middle'
        position={[u, -v, height]}
    >
        {text.replace(/ /g, ' ')}
    </Text>
)

const easeOutBack = (t: number) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2)

type PopProps = {
    u: number
    v: number
    isHidden?: boolean
    children: React.ReactNode
}

// Makes its children pop into view. While hidden they wait, for example for a flying value to land.
export const Pop: React.FC<PopProps> = ({ u, v, isHidden = false, children }) => {
    const groupRef = useRef<THREE.Group>(null)
    const startRef = useRef<number | null>(null)

    useFrame(({ clock, invalidate }) => {
        const group = groupRef.current
        if (!group) return
        if (isHidden) {
            startRef.current = null
            group.visible = false
            return
        }
        if (startRef.current === null) startRef.current = clock.elapsedTime
        const progress = Math.min(1, (clock.elapsedTime - startRef.current) / 0.3)
        group.visible = true
        group.scale.setScalar(Math.max(0.001, easeOutBack(progress)))
        if (progress < 1) invalidate()
    })

    return (
        <group ref={groupRef} position={[u, -v, 0]} visible={false}>
            {children}
        </group>
    )
}

type TileProps = {
    width: number
    depth: number
    thickness?: number
    color: string
    text: string
    textColor: string
    size: number
    isBold?: boolean
    hasShadow?: boolean
}

// A small raised tile with a value written on it, centered where it is placed.
export const Tile: React.FC<TileProps> = ({ width, depth, thickness = 0.07, color, text, textColor, size, isBold = true, hasShadow = true }) => (
    <>
        <Block u={0} v={0} width={width} depth={depth} thickness={thickness} radius={0.09} color={color} hasShadow={hasShadow} />
        <Label text={text} u={0} v={0} height={thickness + 0.006} size={size} color={textColor} isBold={isBold} align='center' />
    </>
)
