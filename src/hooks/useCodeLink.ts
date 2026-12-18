import { useContext } from 'react'
import CodeLinkContext from '@/contexts/CodeLinkContext'

export const useCodeLink = () => {
    const link = useContext(CodeLinkContext)
    if (!link) throw new Error('useCodeLink must be used inside a CodeLinkProvider')
    return link
}
