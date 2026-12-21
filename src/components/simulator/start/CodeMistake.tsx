import React from 'react'
import { PencilIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { getCodeExcerpt, readCodeError } from '@/lib/codeError'
import '@fontsource/jetbrains-mono/latin-500.css'

type CodeMistakeProps = {
    code: string
    // what the parser said
    error: string
    // go to the editor, at this place of the code
    onFix: (place: { line: number, column: number } | null) => void
}

// The run view of code with a mistake in it: there is nothing to play, so it says what is
// wrong in plain words, shows the place, and leads back to it in the editor.
const CodeMistake: React.FC<CodeMistakeProps> = ({ code, error, onFix }) => {
    const mistake = readCodeError(error, code)
    const excerpt = getCodeExcerpt(code, mistake)
    const place = excerpt ? { line: excerpt.markLine, column: excerpt.markColumn } : null

    return (
        <div className='flex h-full items-center justify-center overflow-y-auto bg-slate-100 p-4'>
            <section role='alert' className='flex w-full max-w-lg flex-col gap-4 rounded-2xl border border-rose-200 bg-white p-6 shadow-sm'>
                <div>
                    <p className='text-sm font-semibold text-rose-700'>The code can't run yet</p>
                    <h2 className='mt-1 text-lg font-semibold text-slate-950'>
                        {mistake.line === null ? 'There is a mistake in the code' : `There is a mistake on line ${excerpt?.markLine ?? mistake.line}`}
                    </h2>
                    <p className='mt-1 text-slate-700'>{mistake.message}</p>
                    {mistake.noticedLine !== null && (
                        <p className='mt-1 text-sm text-slate-600'>
                            {mistake.noticedLine > code.split('\n').length
                                ? 'The computer only noticed at the end of the code.'
                                : `The computer only noticed on line ${mistake.noticedLine}.`}
                        </p>
                    )}
                </div>

                {excerpt && (
                    <pre aria-label='The lines around the mistake' className='overflow-x-auto rounded-xl bg-slate-50 py-3 pl-2 pr-4 font-code text-sm leading-6 text-slate-900'>
                        {excerpt.lines.map(line => (
                            <React.Fragment key={line.number}>
                                <div className={line.number === excerpt.markLine ? 'bg-rose-50' : undefined}>
                                    <span aria-hidden='true' className='inline-block w-8 select-none pr-3 text-right text-slate-500'>{line.number}</span>
                                    {line.text || ' '}
                                </div>
                                {line.number === excerpt.markLine && (
                                    <div aria-hidden='true' className='bg-rose-50 font-bold leading-4 text-rose-600'>
                                        <span className='inline-block w-8' />
                                        {' '.repeat(excerpt.markColumn - 1)}^
                                    </div>
                                )}
                            </React.Fragment>
                        ))}
                    </pre>
                )}

                <div className='flex flex-wrap items-center justify-between gap-3'>
                    <Button onClick={() => onFix(place)}>
                        <PencilIcon aria-hidden='true' />
                        Fix it in the code
                    </Button>
                    {mistake.raw !== mistake.message && (
                        <p className='min-w-0 text-xs text-slate-500'>
                            In JavaScript's own words: <span className='font-code'>{mistake.raw}</span>
                        </p>
                    )}
                </div>
            </section>
        </div>
    )
}

export default CodeMistake
