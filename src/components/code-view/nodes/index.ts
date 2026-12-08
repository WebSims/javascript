import React from 'react'
import { NodeProps } from '@/components/code-view/nodes/types'
import ArrayExpression from '@/components/code-view/nodes/ArrayExpression'
import AssignmentExpression from '@/components/code-view/nodes/AssignmentExpression'
import AssignmentPattern from '@/components/code-view/nodes/AssignmentPattern'
import BinaryExpression from '@/components/code-view/nodes/BinaryExpression'
import BlockStatement from '@/components/code-view/nodes/BlockStatement'
import CallExpression from '@/components/code-view/nodes/CallExpression'
import CatchClause from '@/components/code-view/nodes/CatchClause'
import ClassBody from '@/components/code-view/nodes/ClassBody'
import ClassDeclaration from '@/components/code-view/nodes/ClassDeclaration'
import ConditionalExpression from '@/components/code-view/nodes/ConditionalExpression'
import ExpressionStatement from '@/components/code-view/nodes/ExpressionStatement'
import ForOfStatement from '@/components/code-view/nodes/ForOfStatement'
import ForStatement from '@/components/code-view/nodes/ForStatement'
import FunctionDeclaration from '@/components/code-view/nodes/FunctionDeclaration'
import FunctionExpression from '@/components/code-view/nodes/FunctionExpression'
import Identifier from '@/components/code-view/nodes/Identifier'
import IfStatement from '@/components/code-view/nodes/IfStatement'
import Literal from '@/components/code-view/nodes/Literal'
import MemberExpression from '@/components/code-view/nodes/MemberExpression'
import MethodDefinition from '@/components/code-view/nodes/MethodDefinition'
import ObjectExpression from '@/components/code-view/nodes/ObjectExpression'
import Program from '@/components/code-view/nodes/Program'
import Property from '@/components/code-view/nodes/Property'
import ReturnStatement from '@/components/code-view/nodes/ReturnStatement'
import SwitchCase from '@/components/code-view/nodes/SwitchCase'
import SwitchStatement from '@/components/code-view/nodes/SwitchStatement'
import TemplateElement from '@/components/code-view/nodes/TemplateElement'
import TemplateLiteral from '@/components/code-view/nodes/TemplateLiteral'
import ThrowStatement from '@/components/code-view/nodes/ThrowStatement'
import TryStatement from '@/components/code-view/nodes/TryStatement'
import UnaryExpression from '@/components/code-view/nodes/UnaryExpression'
import UpdateExpression from '@/components/code-view/nodes/UpdateExpression'
import VariableDeclaration from '@/components/code-view/nodes/VariableDeclaration'
import VariableDeclarator from '@/components/code-view/nodes/VariableDeclarator'
import WhileStatement from '@/components/code-view/nodes/WhileStatement'

export type { NodeProps } from '@/components/code-view/nodes/types'

// One component per type of node. Each one works on its own or inside the others.
// Types not listed here (like `this`, `break` or `...items`) are drawn by Fallback.
export const NODES = {
    Program,

    // values and names
    Literal,
    Identifier,
    PrivateIdentifier: Identifier,
    TemplateLiteral,
    TemplateElement,
    ArrayExpression,
    ObjectExpression,
    Property,
    FunctionExpression,
    ArrowFunctionExpression: FunctionExpression,

    // expressions
    BinaryExpression,
    LogicalExpression: BinaryExpression,
    UnaryExpression,
    UpdateExpression,
    AssignmentExpression,
    AssignmentPattern,
    ConditionalExpression,
    CallExpression,
    NewExpression: CallExpression,
    MemberExpression,

    // statements
    ExpressionStatement,
    VariableDeclaration,
    VariableDeclarator,
    FunctionDeclaration,
    ReturnStatement,
    ThrowStatement,
    IfStatement,
    BlockStatement,
    StaticBlock: BlockStatement,
    ForStatement,
    ForOfStatement,
    ForInStatement: ForOfStatement,
    WhileStatement,
    DoWhileStatement: WhileStatement,
    TryStatement,
    CatchClause,
    SwitchStatement,
    SwitchCase,
    ClassDeclaration,
    ClassExpression: ClassDeclaration,
    ClassBody,
    MethodDefinition,
    PropertyDefinition: MethodDefinition,
} as unknown as Record<string, React.FC<NodeProps>>
