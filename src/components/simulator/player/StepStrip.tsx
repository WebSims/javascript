import React, { useLayoutEffect, useRef } from 'react'
import { ExecStep } from '@/core/types'
import { getStripColumns } from '@/components/simulator/player/steps'

type StepStripProps = {
    steps: ExecStep[]
    // how wide the strip is on the page, in CSS pixels
    width: number
}

// The coloured strip under the slider, which shows how deep the code is at every step. It is
// one picture, drawn when the steps or the width change: a run can have a million steps, far
// more than an element each. Moving through the steps does not draw it again.
const StepStrip: React.FC<StepStripProps> = React.memo(({ steps, width }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null)

    useLayoutEffect(() => {
        const canvas = canvasRef.current
        if (!canvas) return
        // One column for each pixel of the screen. The picture is one pixel high and stretched.
        const columns = getStripColumns(steps, Math.round(width * window.devicePixelRatio))
        canvas.width = columns.length
        canvas.height = 1
        const context = canvas.getContext('2d')
        if (!context) return
        let start = 0
        columns.forEach((color, column) => {
            if (columns[column + 1] === color) return
            context.fillStyle = color
            context.fillRect(start, 0, column + 1 - start, 1)
            start = column + 1
        })
    }, [steps, width])

    return <canvas ref={canvasRef} aria-hidden='true' className='block h-full w-full rounded-full [image-rendering:pixelated]' />
})

StepStrip.displayName = 'StepStrip'

export default StepStrip
