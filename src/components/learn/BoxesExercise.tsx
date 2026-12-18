import React from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { CheckIcon, XIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ExerciseProps } from '@/components/learn/ChoiceExercise'
import ValueTile from '@/components/learn/ValueTile'
import { BoxesQuestion } from '@/lessons/types'

type BoxesExerciseProps = ExerciseProps<BoxesQuestion, string[]> & {
    // the values to pick from, and the right value of every box
    tiles: string[]
    truth: string[]
}

// Which tile stands in each box: the first free tile with the box's value. -1 for an empty box.
const getPlaced = (values: string[], tiles: string[]) => {
    const placed: number[] = []
    values.forEach(value => {
        placed.push(value === '' ? -1 : tiles.findIndex((tile, index) => tile === value && !placed.includes(index)))
    })
    return placed
}

// Fill the memory: the learner puts a value in the box of each variable, like the computer
// will. A press on a value puts it in the first empty box. A press on a box takes it out again.
const BoxesExercise: React.FC<BoxesExerciseProps> = ({ question, pick, isOpen, isCompact, tiles, truth, onPick }) => {
    const values = question.boxes.map((_, index) => pick?.[index] ?? '')
    const placed = getPlaced(values, tiles)

    const handlePlace = (tile: number) => {
        const box = values.indexOf('')
        if (box < 0 || placed.includes(tile)) return
        onPick(values.map((value, index) => index === box ? tiles[tile] : value))
    }

    const handleClear = (box: number) => onPick(values.map((value, index) => index === box ? '' : value))

    useHotkeys('1, 2, 3, 4, 5, 6, 7, 8, 9', event => handlePlace(Number(event.key) - 1), { enabled: isOpen }, [values, tiles])
    useHotkeys('backspace', () => {
        const last = values.map(value => value !== '').lastIndexOf(true)
        if (last >= 0) handleClear(last)
    }, { enabled: isOpen }, [values])

    return (
        <div>
            <div role='group' aria-label='Memory' className={cn('flex flex-wrap rounded-xl border-2 border-slate-200 bg-white', isCompact ? 'gap-x-4 gap-y-1.5 px-2.5 py-2' : 'flex-col gap-2 p-3')}>
                {question.boxes.map((name, index) => {
                    const value = values[index]
                    const isRight = value === truth[index]
                    return (
                        <div key={name} className='flex items-center gap-2'>
                            <span className={cn('font-code text-sm font-semibold text-slate-700', !isCompact && 'w-24 truncate')}>{name}</span>
                            <button
                                type='button'
                                disabled={!isOpen || value === ''}
                                onClick={() => handleClear(index)}
                                aria-label={value === '' ? `The box of ${name} is empty` : `${name} holds ${value}. Press to take it out.`}
                                data-mark={isOpen ? undefined : isRight ? 'right' : 'wrong'}
                                className={cn(
                                    'flex h-10 min-w-16 items-center justify-center rounded-lg border-2 px-1.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-300',
                                    value === '' && 'border-dashed border-slate-300 bg-slate-50',
                                    value !== '' && isOpen && 'border-blue-200 bg-blue-50 hover:border-blue-400',
                                    !isOpen && isRight && 'border-emerald-500 bg-emerald-50',
                                    !isOpen && !isRight && 'border-rose-400 bg-rose-50',
                                )}
                            >
                                {value !== '' && <ValueTile key={value} text={value} className='animate-in zoom-in-50 duration-200' />}
                            </button>
                            {!isOpen && (isRight
                                ? <CheckIcon aria-label='Right' className='size-5 shrink-0 text-emerald-600' />
                                : <XIcon aria-label='Not right' className='size-5 shrink-0 text-rose-500' />)}
                        </div>
                    )
                })}
            </div>

            {isOpen && (
                <div role='group' aria-label='Values to pick from' className='mt-2.5 flex flex-wrap gap-2'>
                    {tiles.map((tile, index) => {
                        const isUsed = placed.includes(index)
                        return (
                            <button
                                key={index}
                                type='button'
                                disabled={isUsed}
                                onClick={() => handlePlace(index)}
                                aria-label={`Put ${tile} in a box`}
                                className={cn(
                                    'flex h-11 min-w-12 items-center justify-center rounded-xl border-2 border-b-4 border-slate-200 bg-white px-2 outline-none transition-all focus-visible:ring-2 focus-visible:ring-blue-300',
                                    isUsed ? 'border-b-2 bg-slate-100 opacity-40' : 'hover:border-blue-300 hover:bg-blue-50 active:translate-y-0.5 active:border-b-2',
                                )}
                            >
                                <ValueTile text={tile} className={cn(isUsed && 'invisible')} />
                            </button>
                        )
                    })}
                </div>
            )}
        </div>
    )
}

export default BoxesExercise
