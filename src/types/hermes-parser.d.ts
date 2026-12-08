declare module 'hermes-parser' {
    import * as ESTree from 'estree'

    // ESNode is ESTree.Node with range property
    export interface ESNode extends ESTree.Node {
        range?: [number, number]
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    export function parse(code: string, options?: { tokens?: boolean; range?: boolean }): ESTree.Program & { tokens?: any[] }
}
