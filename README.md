# WebSims JS

A JavaScript simulator that plays code one step at a time, like a video you can pause, rewind and scrub.

It is made for people who have never coded. Every step shows what the computer does, in plain words: the line that runs, the value it makes, and where that value goes in memory.

Live: https://websims-js.pages.dev

## What it does

- **Run mode.** The program plays on an endless canvas. The main program and every function stand there as paper scrolls: the code as it was written, with a wax seal that has a symbol of its own. A variable that holds a function shows that seal. When the program starts, its scroll opens wider to make room for its memory. A call is a running copy of a scroll, on the same paper: the code, the part that runs now and its own memory. Values fly from where they are made to where they are kept. Every object and array sits beside the cards as a character with a shape, a color and eyes of its own, and whatever links to it holds its pale ghost. Point at a ghost to see the line to its object, or at a property to see the whole way there. What nothing links to any more fades away.
- **A player.** Play, pause, step forward and back, skip a call, finish a call, or drag the slider. Going back rewinds the step exactly. Each step has a sentence and a sound.
- **Code mode.** An editor that shows the parts of the code as boxes on the text you type, and a cheat sheet of what each part is called. Point at one and the other shows the same part.
- **A voice.** Every step can be read out loud. The voice is Kokoro, run in the browser, after a one-time download of about 90 MB.
- **Examples.** Short programs in the menu, from math to closures, recursion, promises and async/await.
- **Its own engine.** The code runs in a small JavaScript engine written for this project, so every step and every change to memory is recorded. Tests compare its results with Node.

## Where it is going

The simulator is the engine of a platform for learning JavaScript from zero. The lessons have a repository of their own, which installs the simulator as a package.

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Type check, then build to `dist/` |
| `npm run preview` | Serve the build |
| `npm test` | Run the tests once |
| `npm run lint` | Lint the code |

With Docker:

```bash
docker compose up development   # dev server on http://localhost:5173
docker compose up production    # built app on http://localhost:8080
```

## Pages

| Path | What is there |
| --- | --- |
| `/` | The simulator. `?mode=run` opens run mode. |
| `/examples/:exampleId` | The simulator with an example loaded |
| `/parts` | Every part of the code on its own, and across its steps |

## How it works

```
code  ->  parser  ->  engine  ->  steps  ->  step views  ->  canvas and player
```

1. `hermes-parser` turns the code into a tree of parts.
2. The engine walks the tree and records one step for every action, with the change it makes to memory.
3. `stepViews` turns each step into what the screen needs: the sentence, the cards, the values that move.
4. The stage draws the step and animates from the one before it.

To run code from a new feature, import from `@/core`:

```ts
import { createStepViews, parseCode, runProgram } from '@/core'

const steps = runProgram(parseCode(code))
const views = createStepViews(steps, code)
```

## Folders

| Folder | What is in it |
| --- | --- |
| `src/core` | The engine. `index.ts` is its way in, `types.ts` holds its types. Inside: `simulator.ts`, `execution.ts`, `hoisting.ts`, `coercion.ts`, `builtins.ts`, `promises.ts` (promises, async functions, timers and the event loop), and `stepViews/` and `runTree.ts`, which shape steps for the screen. |
| `src/components/stage` | Run mode: canvas, cards, memory, flights, camera, sound |
| `src/components/code-view` | Code drawn as parts, one component per kind of part |
| `src/components/code-editor` | The code editor (CodeMirror), with the parts of the code drawn on its text |
| `src/components/simulator` | The player and the cheat sheet. `player/steps.ts` gives each kind of step its name and colour. |
| `src/voice` | The voice: the model in a worker, sentences a site recorded ahead, and code turned into words |
| `src/sim` | The simulator as a package for other sites: what they may use, in three entries |
| `src/components/ui` | shadcn components |
| `src/containers` | Pages |
| `src/contexts` | `SimulatorContext`, made of three hooks in `simulator/`: the files, the run and the player. `CodeLinkContext` links the editor and the cheat sheet. |
| `src/examples` | The example programs. Their titles and descriptions are in `src/configs/examples.ts`. |

Tests sit in a `tests` folder beside the code they test.

## Add an example

1. Add `src/examples/<id>/main.js`.
2. Add an entry with the same `id` to `src/configs/examples.ts`.

Write the description for someone who has never coded.

## Use the simulator in another site

The simulator is also a package, `@websims/js-sim`. The lessons site is built on it. Every release on GitHub carries it as a file:

```sh
npm install https://github.com/WebSims/javascript/releases/download/v<version>/websims-js-sim-<version>.tgz
```

It has three entries:

- `@websims/js-sim`: everything, with the run view (`SimulatorProvider`, `RunMode`, the player, the voice).
- `@websims/js-sim/engine`: the engine on its own (`parseCode`, `runProgram`, `createStepViews`). It draws nothing and runs in Node too.
- `@websims/js-sim/light`: small parts for pages that show no run. They open fast, without the engine.

The site's CSS imports the theme after Tailwind, and its Vite config leaves the package as it is, so the voice finds its worker:

```css
@import 'tailwindcss';
@import '@websims/js-sim/theme.css';
```

```ts
optimizeDeps: { exclude: ['@websims/js-sim'] }
```

A site with recorded sentences names them with `setRecordings(names, folder)`. Only what `src/sim` exports is kept from release to release. `npm run build:lib` builds the package into `dist-lib`; `npm pack ./dist-lib` makes the file.

## Code style

- TypeScript, React function components, Tailwind classes.
- No semicolons. `const` arrow functions. Event handlers are named `handleX`.
- Commit messages: `type(scope): subject`, for example `fix(stage): center the main program`.

## Versions

Every pull request ends with a version commit made by `npm version patch`, `minor` or `major`. It adds a section to [CHANGELOG.md](CHANGELOG.md) from the `feat` and `fix` commits. When a version lands on `main`, a workflow tags it and publishes a GitHub release.

## Built with

React 19, TypeScript, Vite, Tailwind CSS 4, shadcn/ui, CodeMirror, hermes-parser, GSAP, kokoro-js, Vitest.
