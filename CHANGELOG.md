# Changelog

Every version of the app, newest first. The header shows the version that is running.

To release a new version, on an up-to-date `main`:

```sh
npm version minor   # new features: 1.1.0 -> 1.2.0
npm version patch   # fixes only:   1.1.0 -> 1.1.1
git push --follow-tags
```

`npm version` bumps `package.json`, adds a section below from the `feat` and `fix` commits since the last version, commits it and tags it (`v1.2.0`). Pushing the tag publishes a GitHub release with the same notes.

<!-- versions -->

## 1.0.2 (2025-08-16)

### New

- **StepSlider:** implement mobile touch event handling (dd9027d)
- **Drawer:** add Drawer component (9eb3632)
- **EmailReminder:** implement email reminder component with user interaction tracking (ca1a984)
- **CodeEditor:** add focus method to CodeEditor component and integrate with CodeMode (156a0bf)
- **execution:** add handlers for Property and FunctionExpression in execution logic (0c8c870)
- **module-pattern:** add module pattern example with closures and private variables (fff1f99)
- **simulator:** introduce RunMode component and replace ExecutionMode (2748594)

## 1.0.1 (2025-08-10)

### New

- **scope:** add viewport height to scope section rendering (9e304ac)
- **memval:** enhance rendering with viewport height for dynamic section growth (fd74d0f)
- **heap:** implement heap section rendering (10748dc)

### Fixes

- **MemoryModelVisualizer:** fix size of sections (c384fa0)
- **MemoryModelVisualizer:** change scale on drag (179993c)
- **sections:** update TDZ display to include emoji for better clarity (d68f66e)
- **sections:** update variable display format to use '=' instead of ':' (dcdeffb)
- **StepSlider:** seekbar drag glitch (4d265c9)

## 1.0.0 (2025-08-06)

First version with a number: the code editor, the JavaScript engine, the step player and the memory views, with examples from variables to classes.
