import React, { useRef } from 'react'
import * as THREE from 'three'
import { useFrame } from '@react-three/fiber'
import { Layer } from '@/core/stepViews'
import { Metrics, SLAB, SlabLayout, getSlabOrigin } from '@/components/stage/layout'
import { Block } from '@/components/stage/primitives'
import { COLORS } from '@/components/stage/colors'
import CodeSheet from '@/components/stage/CodeSheet'
import Lip from '@/components/stage/Lip'
import { ScopeColorConfig } from '@/helpers/steps'

type SlabProps = {
    layer: Layer
    layout: SlabLayout
    metrics: Metrics
    color: ScopeColorConfig
    isLeaving: boolean
    isAnimated: boolean
    hasCode: boolean
}

const DROP_HEIGHT = 2.2
const LIFT_HEIGHT = 2.6
const SPEED = 9

// One layer: a slab with its code on top and its name and memory on the front edge.
// A new slab drops onto the stack. A finished one lifts off and disappears.
const Slab: React.FC<SlabProps> = ({ layer, layout, metrics, color, isLeaving, isAnimated, hasCode }) => {
    const groupRef = useRef<THREE.Group>(null)
    const hasStartedRef = useRef(false)
    const isMovingRef = useRef(false)
    const [x, y, z] = getSlabOrigin(layer.depth, layout.depth)
    const centerX = x + SLAB.width / 2
    const centerZ = z + layout.depth / 2
    const codeDepth = layout.depth - SLAB.lip

    useFrame(({ invalidate }, delta) => {
        const group = groupRef.current
        if (!group) return
        const targetY = isLeaving ? y + LIFT_HEIGHT : y
        const targetScale = isLeaving ? 0.001 : 1

        if (!hasStartedRef.current) {
            hasStartedRef.current = true
            const startsAbove = isAnimated && !isLeaving
            group.position.set(centerX, startsAbove ? y + DROP_HEIGHT : targetY, centerZ)
            group.scale.setScalar(isAnimated ? (isLeaving ? 1 : 0.94) : targetScale)
        }

        // After a pause the time since the last frame is long; a move must not start with a jump.
        const step = isMovingRef.current ? Math.min(delta, 0.1) : 1 / 60
        group.position.x = centerX
        group.position.z = THREE.MathUtils.damp(group.position.z, centerZ, SPEED, step)
        group.position.y = THREE.MathUtils.damp(group.position.y, targetY, SPEED, step)
        group.scale.setScalar(THREE.MathUtils.damp(group.scale.x, targetScale, SPEED, step))
        // A leaving slab is taken away as soon as it is small, so it does not linger as a speck.
        if (isLeaving && group.scale.x < 0.3) group.scale.setScalar(targetScale)
        group.visible = group.scale.x > 0.02

        isMovingRef.current = Math.abs(group.position.y - targetY) > 0.001
            || Math.abs(group.position.z - centerZ) > 0.001
            || Math.abs(group.scale.x - targetScale) > 0.001
        if (isMovingRef.current) invalidate()
    })

    return (
        <group ref={groupRef} visible={false}>
            <group position={[-SLAB.width / 2, 0, -layout.depth / 2]} rotation={[-Math.PI / 2, 0, 0]}>
                <Block
                    u={SLAB.width / 2}
                    v={codeDepth / 2}
                    width={SLAB.width}
                    depth={codeDepth}
                    thickness={SLAB.thickness}
                    top={0}
                    radius={0.12}
                    color={COLORS.sheet}
                    hasShadow
                />
                <Block
                    u={SLAB.width / 2}
                    v={codeDepth + SLAB.lip / 2}
                    width={SLAB.width}
                    depth={SLAB.lip}
                    thickness={SLAB.thickness}
                    top={0}
                    radius={0.12}
                    color={color.backgroundColor}
                    hasShadow
                />
                {hasCode && <CodeSheet layer={layer} layout={layout.code} metrics={metrics} />}
                <Lip layer={layer} layout={layout.lip} textColor={color.textColor} />
            </group>
        </group>
    )
}

export default Slab
