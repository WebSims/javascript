import React from 'react'
import { Layer } from '@/core/stepViews'
import { CODE_GUTTER, CODE_PAD_TOP, CodeLayout, Metrics, Run, SLAB, getFocusRects, getLineTexts, getRunRect } from '@/components/stage/layout'
import { Label, Plate, Pop, Tile } from '@/components/stage/primitives'
import { COLORS, getObjectColor } from '@/components/stage/colors'

type CodeSheetProps = {
    layer: Layer
    layout: CodeLayout
    metrics: Metrics
}

type ValueTileProps = {
    run: Run
    metrics: Metrics
    isAnswer: boolean
}

const getTileColors = (run: Run, isAnswer: boolean) => {
    if (run.ref !== undefined) return { color: getObjectColor(run.ref), textColor: '#ffffff' }
    if (isAnswer) return { color: COLORS.answer, textColor: COLORS.answerText }
    if (run.isFresh) return { color: COLORS.moving, textColor: COLORS.movingText }
    return { color: COLORS.value, textColor: COLORS.valueText }
}

// A part of the code that already has a value: the value lies on the code as a small tile.
const ValueTile: React.FC<ValueTileProps> = ({ run, metrics, isAnswer }) => {
    const rect = getRunRect(run, metrics)
    const { color, textColor } = getTileColors(run, isAnswer)

    return (
        <Pop u={rect.u + rect.width / 2} v={rect.v}>
            <Tile
                width={rect.width - metrics.char * 0.2}
                depth={metrics.pitch * 0.8}
                color={color}
                text={run.text}
                textColor={textColor}
                size={metrics.font}
            />
        </Pop>
    )
}

// The code of one layer, written on its slab. Parts that have a value are replaced by that value.
const CodeSheet: React.FC<CodeSheetProps> = ({ layer, layout, metrics }) => {
    const lines = getLineTexts(layout.runs, layout.lineCount)
    const focusRects = getFocusRects(layout.runs.filter(run => !run.isValue), run => getRunRect(run, metrics))
    const focusLines = [...new Set(layout.runs.filter(run => run.inFocus).map(run => run.line))]
    const isReturning = layer.status === 'returning'
    const hasLineBand = focusLines.length > 0 && focusLines.length <= 2

    return (
        <group>
            {hasLineBand && focusLines.map(line => (
                <Plate
                    key={`band-${line}`}
                    u={SLAB.width / 2}
                    v={getRunRect({ line, col: 0, cols: 0 } as Run, metrics).v}
                    width={SLAB.width - 0.36}
                    depth={metrics.pitch * 0.96}
                    height={0.003}
                    radius={0.1}
                    color={isReturning ? COLORS.answerBand : COLORS.lineBand}
                />
            ))}
            {!isReturning && focusRects.map(rect => (
                <Plate
                    key={`focus-${rect.v}`}
                    u={rect.u + rect.width / 2}
                    v={rect.v}
                    width={rect.width + metrics.char * 0.5}
                    depth={metrics.pitch * 0.8}
                    height={0.006}
                    radius={0.09}
                    color={COLORS.focus}
                />
            ))}
            {lines.map((text, line) => {
                const v = getRunRect({ line, col: 0, cols: 0 } as Run, metrics).v
                return (
                    <React.Fragment key={line}>
                        <Label
                            text={String(layout.firstLineNumber + line)}
                            u={CODE_GUTTER - metrics.char * 1.6}
                            v={v}
                            size={metrics.font * 0.7}
                            color={COLORS.lineNumber}
                            align='right'
                        />
                        {text.trim() && <Label text={text} u={CODE_GUTTER} v={v} height={0.01} size={metrics.font} color={COLORS.code} />}
                    </React.Fragment>
                )
            })}
            {layout.hasLinesAbove && (
                <Label text='...' u={CODE_GUTTER} v={CODE_PAD_TOP * 0.45} size={metrics.font * 0.7} color={COLORS.lineNumber} />
            )}
            {layout.hasLinesBelow && (
                <Label text='...' u={CODE_GUTTER} v={layout.depth - CODE_PAD_TOP * 0.4} size={metrics.font * 0.7} color={COLORS.lineNumber} />
            )}
            {layout.runs.filter(run => run.isValue).map(run => (
                <ValueTile key={`${run.range[0]}-${run.range[1]}`} run={run} metrics={metrics} isAnswer={isReturning && run.inFocus} />
            ))}
        </group>
    )
}

export default CodeSheet
