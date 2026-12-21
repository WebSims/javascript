import { useParams, useSearchParams } from 'react-router'
import { SHARE_PARAM, decodeCode } from '@/lib/share'

// Whose code the address of the page stands for: an example, a program that came in a shared
// link, or the learner's own code, kept on this device.
export const useCodeAddress = () => {
    const { exampleId } = useParams()
    const [searchParams] = useSearchParams()
    const sharedCode = exampleId ? null : decodeCode(searchParams.get(SHARE_PARAM))

    return {
        exampleId,
        sharedCode,
        isOwn: !exampleId && sharedCode === null,
        // Where the learner's own code lives. Code that was changed or kept moves there: the
        // address of an example or of a shared link stands for that code only.
        ownPath: searchParams.get('mode') === 'run' ? '/?mode=run' : '/',
    }
}
