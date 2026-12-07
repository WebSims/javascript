import React from 'react'
import { CARD_STYLE, ObjectCard } from '@/components/stage/layout'
import { Block, Label, Plate, Pop } from '@/components/stage/primitives'
import { COLORS, getObjectColor } from '@/components/stage/colors'

type ObjectsShelfProps = {
    cards: ObjectCard[]
}

const BOX_HEIGHT = 0.12

const ObjectCardView: React.FC<{ card: ObjectCard }> = ({ card }) => {
    const { item, origin, depth, rows } = card
    const color = getObjectColor(item.ref)
    const { width, thickness, header, padX, keyFont } = CARD_STYLE

    return (
        <group position={origin} rotation={[-Math.PI / 2, 0, 0]}>
            <Pop u={width / 2} v={depth / 2}>
                <group position={[-width / 2, depth / 2, 0]}>
                    <Block u={width / 2} v={depth / 2} width={width} depth={depth} thickness={thickness} top={0} radius={0.12} color={COLORS.sheet} hasShadow />
                    <Plate u={width / 2} v={header / 2} width={width - 0.16} depth={header - 0.16} radius={0.09} color={color} />
                    <Label text={item.kind} u={padX} v={header / 2} size={0.24} color='#ffffff' isBold />
                    {rows.length === 0 && <Label text='empty' u={padX} v={header + CARD_STYLE.row / 2} size={0.2} color={COLORS.lineNumber} />}
                    {rows.map(row => {
                        const refColor = row.entry.ref !== undefined ? getObjectColor(row.entry.ref) : null
                        const boxColor = refColor ?? (row.entry.changed ? COLORS.boxChanged : '#f1f5f9')
                        const textColor = refColor ? '#ffffff' : row.entry.value === 'function' ? COLORS.functionText : COLORS.boxText
                        const centerU = row.boxU + row.boxWidth / 2
                        return (
                            <group key={row.entry.key}>
                                <Label text={row.entry.key} u={padX} v={row.v} size={keyFont} color={COLORS.code} />
                                <Block u={centerU} v={row.v} width={row.boxWidth} depth={0.5} thickness={BOX_HEIGHT} radius={0.09} color={boxColor} />
                                <Label text={row.text} u={centerU} v={row.v} height={BOX_HEIGHT + 0.006} size={row.valueFont} color={textColor} isBold align='center' />
                            </group>
                        )
                    })}
                </group>
            </Pop>
        </group>
    )
}

// Objects and arrays lie beside the stack. Every layer can reach them, so they belong to none.
// A variable that holds one shows the same color as its card.
const ObjectsShelf: React.FC<ObjectsShelfProps> = ({ cards }) => (
    <>
        {cards.map(card => <ObjectCardView key={card.item.ref} card={card} />)}
    </>
)

export default ObjectsShelf
