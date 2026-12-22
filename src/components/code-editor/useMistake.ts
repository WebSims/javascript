import { useEffect, useMemo, useState } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { getCodeExcerpt, readCodeError } from '@/lib/codeError'

// How long the code must rest before a mistake is told: half-typed code is not a mistake yet.
const TYPING_REST = 700

type Rested = { error: string, code: string }

// What the parser said about the code, once the learner has stopped typing for a moment. While
// a line is being typed it does not parse at most keys, and none of that is a mistake yet. Code
// that has a mistake when the page or the view opens is at rest already. It is gone as soon as
// the code can be read again.
export const useRestedError = (): Rested | null => {
    const { astError, files, activeFile } = useSimulatorStore()
    const code = files[activeFile] ?? ''
    const [rested, setRested] = useState<Rested | null>(() => astError ? { error: astError, code } : null)
    if (!astError && rested) setRested(null)

    useEffect(() => {
        if (!astError) return
        const timer = setTimeout(() => setRested({ error: astError, code }), TYPING_REST)
        return () => clearTimeout(timer)
    }, [astError, code])

    return rested
}

// The mistake in the code of the editor, once the learner has stopped typing for a moment, with
// the place to look at.
export const useMistake = () => {
    const rested = useRestedError()

    return useMemo(() => {
        if (!rested) return null
        const mistake = readCodeError(rested.error, rested.code)
        const excerpt = getCodeExcerpt(rested.code, mistake)
        return { ...mistake, place: excerpt && { line: excerpt.markLine, column: excerpt.markColumn } }
    }, [rested])
}
