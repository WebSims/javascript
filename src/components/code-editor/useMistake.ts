import { useEffect, useMemo, useState } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { getCodeExcerpt, readCodeError } from '@/lib/codeError'

// How long the code must rest before a mistake is told: half-typed code is not a mistake yet.
const TYPING_REST = 700

// The mistake in the code of the editor, once the learner has stopped typing for a moment, with
// the place to look at. It is gone as soon as the code can be read again.
export const useMistake = () => {
    const { astError, files, activeFile } = useSimulatorStore()
    const code = files[activeFile] ?? ''
    const [rested, setRested] = useState<{ error: string, code: string } | null>(null)
    if (!astError && rested) setRested(null)

    useEffect(() => {
        if (!astError) return
        const timer = setTimeout(() => setRested({ error: astError, code }), TYPING_REST)
        return () => clearTimeout(timer)
    }, [astError, code])

    return useMemo(() => {
        if (!rested) return null
        const mistake = readCodeError(rested.error, rested.code)
        const excerpt = getCodeExcerpt(rested.code, mistake)
        return { ...mistake, place: excerpt && { line: excerpt.markLine, column: excerpt.markColumn } }
    }, [rested])
}
