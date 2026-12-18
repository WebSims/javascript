import { parse as hermesParser } from "hermes-parser"

// The code as a tree of parts (ESTree), with its tokens.
export const astOf = (codeStr: string) => hermesParser(codeStr, { tokens: true })
