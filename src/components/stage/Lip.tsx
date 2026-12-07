import React from 'react'
import { Layer } from '@/core/stepViews'
import { CHAR_RATIO, LIP_FONT, LipLayout, MemoryBox, getFocusRects, getSummaryRunRect, shorten } from '@/components/stage/layout'
import { Block, Label, Plate, Pop, Tile } from '@/components/stage/primitives'
import { COLORS, getObjectColor } from '@/components/stage/colors'
import { useIsAwaitingMemoryValue } from '@/components/stage/motion'

type LipProps = {
    layer: Layer
    layout: LipLayout
    textColor: string
}

const BOX_HEIGHT = 0.16
const RUNNING_WIDTH = 1.6

type MemoryBoxViewProps = {
    layerId: number
    box: MemoryBox
    v: number
    textColor: string
}

// One variable: its name, and a box that holds its value.
const MemoryBoxView: React.FC<MemoryBoxViewProps> = ({ layerId, box, v, textColor }) => {
    const { cell, text, labelU, boxU, boxWidth, boxDepth, nameFont, valueFont } = box
    const isAwaited = useIsAwaitingMemoryValue(layerId, cell.name)
    const centerU = boxU + boxWidth / 2
    const objectColor = cell.kind === 'object' && cell.ref !== undefined ? getObjectColor(cell.ref) : null
    const isShowingChange = cell.changed && !isAwaited
    const boxColor = objectColor ?? (isShowingChange ? COLORS.boxChanged : cell.read ? COLORS.boxRead : COLORS.box)
    const valueColor = objectColor ? '#ffffff' : cell.kind === 'function' ? COLORS.functionText : COLORS.boxText

    return (
        <group>
            <Label text={cell.name} u={labelU} v={v} size={nameFont} color={textColor} />
            {cell.kind === 'empty' && (
                <Plate u={centerU} v={v} width={boxWidth} depth={boxDepth} radius={0.1} color='#ffffff' opacity={0.22} />
            )}
            {cell.kind !== 'empty' && (
                <>
                    <Block u={centerU} v={v} width={boxWidth} depth={boxDepth} thickness={BOX_HEIGHT} radius={0.1} color={boxColor} hasShadow />
                    <Pop key={cell.value} u={centerU} v={v} isHidden={isAwaited}>
                        <Label text={text} u={0} v={0} height={BOX_HEIGHT + 0.006} size={valueFont} color={valueColor} isBold align='center' />
                    </Pop>
                </>
            )}
        </group>
    )
}

const RunningDot: React.FC<{ u: number, v: number }> = ({ u, v }) => (
    <mesh position={[u, -v, 0.006]}>
        <circleGeometry args={[0.095, 24]} />
        <meshBasicMaterial color={COLORS.running} toneMapped={false} />
    </mesh>
)

// The front edge of a slab. It stays in view when other slabs are stacked on top,
// and shows the layer's name, what it is doing, and its memory.
const Lip: React.FC<LipProps> = ({ layer, layout, textColor }) => {
    const { v, title, titleU, afterTitleU, room, boxes, hiddenCount, hiddenU, summary } = layout
    const answerText = `gives back ${shorten(layer.result ?? '', 14)}`.trim()
    const answerWidth = (answerText.length + 2) * LIP_FONT.word * CHAR_RATIO

    return (
        <group>
            <Label text={title} u={titleU} v={v} size={LIP_FONT.title} color={textColor} isBold />

            {layer.status === 'running' && room >= RUNNING_WIDTH && (
                <>
                    <RunningDot u={afterTitleU + 0.1} v={v} />
                    <Label text='running' u={afterTitleU + 0.32} v={v} size={LIP_FONT.word} color={textColor} opacity={0.8} />
                </>
            )}

            {layer.status === 'done' && room >= RUNNING_WIDTH && (
                <Label text='finished' u={afterTitleU} v={v} size={LIP_FONT.word} color={textColor} opacity={0.8} />
            )}

            {layer.status === 'returning' && room >= answerWidth && (
                <Pop u={afterTitleU + answerWidth / 2} v={v}>
                    <Tile width={answerWidth} depth={0.5} color={COLORS.answer} text={answerText} textColor={COLORS.answerText} size={LIP_FONT.word} />
                </Pop>
            )}

            {layer.status === 'waiting' && summary && (
                <group>
                    {getFocusRects(summary.runs, run => getSummaryRunRect(run, layout)).map(rect => (
                        <Plate
                            key={`waiting-${rect.u}`}
                            u={rect.u + rect.width / 2}
                            v={v}
                            width={rect.width + summary.char * 0.6}
                            depth={summary.font * 1.75}
                            height={0.005}
                            radius={0.1}
                            color={COLORS.waiting}
                        />
                    ))}
                    {summary.runs.map(run => {
                        if (run.isValue) return null
                        const rect = getSummaryRunRect(run, layout)
                        return (
                            <Label
                                key={`${run.range[0]}-${run.range[1]}`}
                                text={run.text}
                                u={rect.u}
                                v={v}
                                height={0.01}
                                size={summary.font}
                                color={run.inFocus ? COLORS.waitingText : textColor}
                                isBold={run.inFocus}
                            />
                        )
                    })}
                    {summary.runs.filter(run => run.isValue).map(run => {
                        const rect = getSummaryRunRect(run, layout)
                        const objectColor = run.ref !== undefined ? getObjectColor(run.ref) : null
                        return (
                            <group key={`${run.range[0]}-${run.range[1]}`} position={[rect.u + rect.width / 2, -v, 0.006]}>
                                <Tile
                                    width={rect.width - summary.char * 0.2}
                                    depth={summary.font * 1.4}
                                    thickness={0.04}
                                    color={objectColor ?? COLORS.value}
                                    text={run.text}
                                    textColor={objectColor ? '#ffffff' : COLORS.valueText}
                                    size={summary.font}
                                    hasShadow={false}
                                />
                            </group>
                        )
                    })}
                </group>
            )}

            {hiddenCount > 0 && (
                <Label text={`+${hiddenCount}`} u={hiddenU} v={v} size={LIP_FONT.word} color={textColor} opacity={0.8} align='right' />
            )}
            {boxes.map((box, position) => (
                <MemoryBoxView key={`${box.cell.name}-${position}`} layerId={layer.id} box={box} v={v} textColor={textColor} />
            ))}
        </group>
    )
}

export default Lip
