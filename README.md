# WebSims JS

A JavaScript simulator that plays code one step at a time, like a video you can pause, rewind and scrub.

It is made for people who have never coded. Every step shows what the computer does, in plain words: the line that runs, the value it makes, and where that value goes in memory.

Live: https://websims-js.pages.dev

## What it does

- **Run mode.** The program plays on an endless canvas. The main program and every function stand there as paper scrolls: the code as it was written, with a wax seal that has a symbol of its own. A variable that holds a function shows that seal. A call is a running copy of a scroll: a card with the code, the part that runs now and its own memory. Values fly from where they are made to where they are kept. Objects and arrays sit beside the cards, linked to the variables that point at them. What nothing links to any more fades away.
- **A player.** Play, pause, step forward and back, skip a call, finish a call, or drag the slider. Going back rewinds the step exactly. Each step has a sentence and a sound.
- **Code mode.** An editor on the left, the same code as named parts on the right, and a cheat sheet of what each part is called. Point at one and the other two show the same part.
- **Lessons.** A beginner path of short lessons at `/learn`, from variables to remainders, `break`, functions with several inputs, functions that call functions, text methods, objects with their own methods, text with holes, arrow functions, `map`, `try` and `catch`, and a function that calls itself. A coach plays a program, stops, and asks what happens next. Right answers give points and a streak. Each unit ends with a reading (say what a program is for before it runs), a puzzle (drag the lines into order), a bug hunt (find the wrong line and fix it) and a project (write a small program alone), and practice brings old questions and the programs of the readings back, the ones that went wrong first. Every lesson ends with the words programmers use for what it taught, and `/learn/words` lists them all.
- **A voice.** Every step and every lesson line can be read out loud. The lessons, readings, puzzles and bug hunts are recorded, so they speak at once. For any other code the voice is Kokoro, run in the browser, after a one-time download of about 90 MB.
- **Examples.** Short programs in the menu, from math to closures, recursion, promises and async/await.
- **Its own engine.** The code runs in a small JavaScript engine written for this project, so every step and every change to memory is recorded. Tests compare its results with Node.

## Where it is going

The simulator is the engine of a platform for learning JavaScript from zero. The lessons are the first part of it. More lessons, more of the language and more ways to practice come next.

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
| `/learn` | The beginner path: all lessons |
| `/learn/:lessonId` | One lesson on the run view |
| `/learn/practice` | Questions of finished lessons and programs of readings, back when they are due |
| `/learn/words` | The words programmers use, by lesson, with search |
| `/learn/next` | What comes after the path: next topics as examples, and books to read on |
| `/learn/read/:unitId` | The reading of a unit |
| `/learn/puzzle/:unitId` | The puzzle of a unit |
| `/learn/bug/:unitId` | The bug hunt of a unit |
| `/learn/project/:unitId` | The project of a unit |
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
| `src/components/code-editor` | The code editor (CodeMirror) |
| `src/components/simulator` | The player and the cheat sheet. `player/steps.ts` gives each kind of step its name and colour. |
| `src/components/learn` | The lesson screen: coach, questions, feedback, "Your turn" |
| `src/lessons` | The lessons themselves, their questions and the learner's progress |
| `src/voice` | The voice: recorded sentences, the model in a worker, and code turned into words |
| `src/sim` | The simulator as a package for other sites: what they may use, in three entries |
| `src/components/ui` | shadcn components |
| `src/containers` | Pages |
| `src/contexts` | `SimulatorContext`, made of three hooks in `simulator/`: the files, the run and the player. `CodeLinkContext` links the editor, the code parts and the cheat sheet. |
| `src/examples` | The example programs. Their titles and descriptions are in `src/configs/examples.ts`. |

Tests sit in a `tests` folder beside the code they test.

## Add a lesson

Add it to a unit in `UNITS` in `src/lessons/lessons.ts`. The tests run every lesson in the engine and say if a question has no answer.

The words programmers use are in `src/lessons/words.ts`: a new lesson needs two to four. Readings are in `src/lessons/reads.ts`, puzzles in `src/lessons/puzzles.ts`, bug hunts in `src/lessons/bugs.ts` and projects in `src/lessons/projects.ts`. The voice of all of them is recorded: after a change to what they say or to their code, run `npm run voice` (it needs `ffmpeg`) and commit the new files in `public/voice`.

## Add an example

1. Add `src/examples/<id>/main.js`.
2. Add an entry with the same `id` to `src/configs/examples.ts`.

Write the description for someone who has never coded.

## Use the simulator in another site

The lessons are moving to a site of their own, which installs the simulator as a package, `@websims/js-sim`. Every release on GitHub carries it as a file:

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
