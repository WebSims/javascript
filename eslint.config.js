import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import { reactRefresh } from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'dist-lib']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite(),
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      'react-refresh/only-export-components': 'warn',
      'no-restricted-syntax': ['error', {
        // <Section title='…'> is a prop of ours; <button title='…'> is the browser's own tooltip
        selector: 'JSXOpeningElement[name.name=/^[a-z]/] > JSXAttribute[name.name="title"]',
        message: 'No native tooltips. Show the words, or give them to screen readers with aria-label or aria-description.',
      }],
    },
  },
  {
    // The engine runs code in generators, so that a function body can pause (see Run in
    // src/core/types.ts). A handler is a generator also when it has nothing to wait for, and
    // code that can pause only runs when it is run with yield*.
    files: ['src/core/**'],
    rules: {
      'require-yield': 'off',
      'no-restricted-syntax': ['error', {
        selector: [
          'ExpressionStatement > CallExpression[callee.property.name=/^(traverseExec|traverseShown|runStatements|runBlock|runInScope|runBody|callDirect|bindPattern|bindParameters)$/]',
          // the generator helpers of execution.ts, called as helper.call(this, …)
          'ExpressionStatement > CallExpression[callee.property.name="call"][callee.object.name=/^(evaluateKey|evaluateMember|evaluateArguments|runLoopBody|bindLoopHead|callSuper|defineClass|pauseAtYield|delegateYield)$/]',
        ].join(', '),
        message: 'This only makes the run, it does not run it. Write `yield*` before it, or wrap it in `this.runToEnd(…)` where the code cannot pause.',
      }],
    },
  },
  {
    // shadcn components export their style variants beside the component
    files: ['src/components/ui/**'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
])
