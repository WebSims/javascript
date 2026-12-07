import React, { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { Vec3 } from '@/components/stage/layout'

type CameraRigProps = {
    bounds: { min: Vec3, max: Vec3 }
    shift: Vec3
    resetCount: number
}

// The starting view: from the front and above, so the top slab reads like a page
// and the front edges of the slabs underneath show as steps.
const ELEVATION = THREE.MathUtils.degToRad(60)
const AZIMUTH = THREE.MathUtils.degToRad(0)
const MARGIN = 1.07
const SPEED = 5

const getCorners = ({ min, max }: CameraRigProps['bounds']) => {
    const corners: THREE.Vector3[] = []
    for (const x of [min[0], max[0]]) {
        for (const y of [min[1], max[1]]) {
            for (const z of [min[2], max[2]]) corners.push(new THREE.Vector3(x, y, z))
        }
    }
    return corners
}

// Finds where the camera must stand, and what it must look at, to fit the whole box in view.
const fitView = (bounds: CameraRigProps['bounds'], fov: number, aspect: number) => {
    const direction = new THREE.Vector3(
        Math.sin(AZIMUTH) * Math.cos(ELEVATION),
        Math.sin(ELEVATION),
        Math.cos(AZIMUTH) * Math.cos(ELEVATION),
    )
    const forward = direction.clone().negate()
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()
    const up = new THREE.Vector3().crossVectors(right, forward)
    const tanV = Math.tan(THREE.MathUtils.degToRad(fov) / 2)
    const tanH = tanV * aspect
    const corners = getCorners(bounds)
    const target = new THREE.Vector3(...bounds.min).add(new THREE.Vector3(...bounds.max)).multiplyScalar(0.5)
    let distance = 1

    // Near things look bigger, so the middle of the box is not the middle of the picture.
    // A few rounds of "fit, then re-center" settle it.
    for (let round = 0; round < 4; round++) {
        const relative = corners.map(corner => corner.clone().sub(target))
        distance = Math.max(...relative.map(point => {
            const depth = point.dot(forward)
            return Math.max(Math.abs(point.dot(right)) / tanH, Math.abs(point.dot(up)) / tanV) - depth
        })) * MARGIN
        const xs = relative.map(point => point.dot(right) / (distance + point.dot(forward)))
        const ys = relative.map(point => point.dot(up) / (distance + point.dot(forward)))
        target.addScaledVector(right, ((Math.max(...xs) + Math.min(...xs)) / 2) * distance)
        target.addScaledVector(up, ((Math.max(...ys) + Math.min(...ys)) / 2) * distance)
    }

    return { target, position: target.clone().addScaledVector(direction, distance), distance }
}

// Aims the camera at the stack. The viewer can drag to turn and scroll to zoom;
// after that the camera stays where they put it until they reset the view.
const CameraRig: React.FC<CameraRigProps> = ({ bounds, shift, resetCount }) => {
    const controlsRef = useRef<OrbitControlsImpl>(null)
    const isFreeRef = useRef(false)
    const hasStartedRef = useRef(false)
    const isMovingRef = useRef(false)
    const camera = useThree(state => state.camera) as THREE.PerspectiveCamera
    const size = useThree(state => state.size)
    const [shiftX, shiftY, shiftZ] = shift

    const view = useMemo(() => {
        const fitted = fitView(bounds, camera.fov, size.width / Math.max(size.height, 1))
        const offset = new THREE.Vector3(shiftX, shiftY, shiftZ)
        return { target: fitted.target.add(offset), position: fitted.position.add(offset), distance: fitted.distance }
    }, [bounds, camera.fov, size.width, size.height, shiftX, shiftY, shiftZ])

    const invalidate = useThree(state => state.invalidate)

    useEffect(() => {
        isFreeRef.current = false
        invalidate()
    }, [resetCount, invalidate])

    useFrame(({ invalidate }, delta) => {
        const controls = controlsRef.current
        if (!controls || isFreeRef.current) return
        if (!hasStartedRef.current) {
            hasStartedRef.current = true
            camera.position.copy(view.position)
            controls.target.copy(view.target)
        }
        // After a pause the time since the last frame is long; a move must not start with a jump.
        const step = isMovingRef.current ? Math.min(delta, 0.1) : 1 / 60
        camera.position.x = THREE.MathUtils.damp(camera.position.x, view.position.x, SPEED, step)
        camera.position.y = THREE.MathUtils.damp(camera.position.y, view.position.y, SPEED, step)
        camera.position.z = THREE.MathUtils.damp(camera.position.z, view.position.z, SPEED, step)
        controls.target.x = THREE.MathUtils.damp(controls.target.x, view.target.x, SPEED, step)
        controls.target.y = THREE.MathUtils.damp(controls.target.y, view.target.y, SPEED, step)
        controls.target.z = THREE.MathUtils.damp(controls.target.z, view.target.z, SPEED, step)
        controls.update()
        isMovingRef.current = camera.position.distanceTo(view.position) > 0.005 || controls.target.distanceTo(view.target) > 0.005
        if (isMovingRef.current) invalidate()
    })

    const handleStart = () => {
        isFreeRef.current = true
    }

    return (
        <OrbitControls
            ref={controlsRef}
            makeDefault
            enableDamping
            dampingFactor={0.12}
            minPolarAngle={0.1}
            maxPolarAngle={1.32}
            minDistance={view.distance * 0.3}
            maxDistance={view.distance * 2.2}
            onStart={handleStart}
        />
    )
}

export default CameraRig
