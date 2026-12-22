import { useMemo, useState } from 'react'
import * as ESTree from 'estree'
import { parseCode } from '@/core'

type Parsed = {
    program: ESTree.Program | null
    error: string | null
}

const parse = (code: string): Parsed => {
    try {
        return { program: parseCode(code), error: null }
    } catch (error) {
        return { program: null, error: error instanceof Error ? error.message : 'Unknown error' }
    }
}

// The files of the editor, the one that is open, and its code as a tree of parts.
export const useFiles = () => {
    const [files, setFiles] = useState<Record<string, string>>({ 'main.js': '' })
    const [activeFile, setActiveFile] = useState('main.js')

    const code = files[activeFile] || ''
    const { program, error } = useMemo(() => parse(code), [code])

    const initializeFiles = (newFiles: Record<string, string>) => {
        setFiles(newFiles)
        const fileNames = Object.keys(newFiles)
        setActiveFile(fileNames.find(filename => filename.includes('main.js')) || fileNames[0])
    }

    // From the files of now, not of the last drawing: the editor's changes arrive as transitions,
    // and one may still wait when the next comes.
    const updateFileContent = (filename: string, newContent: string) => {
        setFiles(current => ({ ...current, [filename]: newContent }))
    }

    return {
        files,
        activeFile,
        code,
        astOfCode: program,
        astError: error,
        initializeFiles,
        updateFileContent,
        changeCurrentFile: setActiveFile,
    }
}
