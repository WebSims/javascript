# Changelog

Every version of the app, newest first. The header shows the version that is running.

Every pull request ends with a new version. Before opening it, on a branch that is up to date with `main`:

```sh
npm version patch   # fixes and chores: 2.0.0 -> 2.0.1
npm version minor   # new features:     2.0.0 -> 2.1.0
npm version major   # big rebuilds:     2.0.0 -> 3.0.0
```

`npm version` bumps `package.json`, adds a section below from the `feat` and `fix` commits since the last version and commits it. If `main` moves before the merge, rebase without that commit and run it again. When the new version lands on `main`, a GitHub Action tags it (`v2.0.1`) and publishes a GitHub release with the same notes.

<!-- versions -->

## 2.208.0 (2026-12-31)

A function call now shows one thing at a time: the spirit comes to the call, its play button is pressed, a light runs to the scroll, and a new card comes out of it.

### New

- **stage:** play a call as one chain from the spirit to its new card (f90a7a75)

## 2.207.0 (2026-12-31)

Code mode is one panel: you type right inside the boxes that show the parts of the code, and they slide smoothly to their places.

### New

- **editor:** draw the parts of the code on the text you type (7a27a6b7)
- **simulator:** fade between the code and the run view (a4b9d888)
- **editor:** slide the boxes to their place and soften the blur (dffad5a2)

## 2.205.2 (2026-12-31)

The line of a waiting card shows its call in full. A variable stands next to it whole, or not at all.

### Fixes

- **stage:** keep the waiting line and its variables whole on the strip (65f132b3)

## 2.205.1 (2026-12-31)

The Beginner / Advanced switch sits in the middle of the header.

### Fixes

- **header:** move the beginner and advanced switch to the center (c524a99)

## 2.205.0 (2026-12-31)

Variables and properties stand in low paper trays, as wide as the sheet of paper in them. The value is printed on the sheet and lies flat.

### New

- **stage:** draw boxes as low paper trays with the value printed on a sheet (a4fcceff)

## 2.204.1 (2026-12-31)

The voice turns on again on a computer, a click on the slider jumps straight to a step, and a phone can repeat a step.

### Fixes

- **voice:** let a computer turn the voice on, and repeat a step on a phone (0fcc037)
- **player:** jump on a click on the slider without playing a change (ecc60b0)
- **step-views:** name a called function instead of repeating the line (b14ae3f)

## 2.204.0 (2026-12-31)

A scroll is now only the code, and it stays as it was written; what runs is a copy of it on its own card, with its own memory. A name that holds a function shows that function's spirit with a play button, and every call presses it.

### New

- **stage:** keep the scroll as code only and run a copy on its own card (50c7fa93)

## 2.201.3 (2026-12-26)

The cheat sheet marks the row you point at with a soft tint instead of a border.

### Fixes

- **cheat-sheet:** mark the pointed row with a soft tint, not a border (29faf188)

## 2.201.2 (2026-12-26)

A call has one connector: its answer goes back in a tube that takes the exact place of the call line, and both bend in smooth, round corners.

### Fixes

- **stage:** send an answer back along the very line of its call, with round bends (9c51ed08)

## 2.201.1 (2026-12-26)

The paper of a running card is clean at the top: no blue line under its rod, and no black line over the line of its caller.

### Fixes

- **stage:** remove the blue and black lines at the top of a running card (3e6675f4)

## 2.201.0 (2026-12-26)

What waits to run later stands on the canvas as paper tickets with the seals of their functions, beside a clock whose hand moves. Beginner sentences say "next in line" in place of "microtask queue".

### New

- **stage:** show what waits to run as paper tickets with a clock, in plain words for a beginner (2ec99a75)

## 2.200.0 (2026-12-26)

The canvas is quieter: the line of a finished call shows only while you point at its card, or in the overview. Memory that a function keeps has no frame any more: it glows on the pale card.

### New

- **stage:** show the line of a finished call on hover only, and take the frame off kept memory (6379e582)

## 2.199.0 (2026-12-26)

After the first run, the invitation to change the code stands right at the number to change. Change it, and the Run button invites again.

### New

- **start:** invite the first change right at the number in the code (7200344a)

## 2.198.0 (2026-12-26)

On a first visit the Run button itself invites: it says "Watch it run" and a slow ring goes out from it. The blue bar above the code is gone.

### New

- **start:** let the Run button invite a new visitor in place of the blue bar (035128f3)

## 2.197.2 (2026-12-26)

Point at a reference and its ghost comes to life: it takes the full color of its object, and both glow softly, with no extra borders. The line between them goes past the variables, not over them.

### Fixes

- **stage:** light up a pointed reference and its object without frames (7c3e9539)

## 2.197.1 (2026-12-25)

The line of a call runs in one piece from the call to its card, over the rod of the scroll it leaves.

### Fixes

- **stage:** draw the line of a call in one piece over the rod of a scroll (dca81d22)

## 2.197.0 (2026-12-25)

The cheat sheet shows Data, Values and Steps at once, with thin lines between its areas, like the printed sheet.

### New

- **cheat-sheet:** show the whole map without tabs, with lines between its areas (2610098a)

## 2.196.0 (2026-12-25)

The paper stays when a program runs: the main scroll opens wider to make room for its memory, and every function call runs on a paper of its own.

### New

- **stage:** keep the paper style while the program runs (cc6ba792)

## 2.195.0 (2026-12-25)

The cheat sheet is calmer: one part at a time, in gray, and only the kinds in your code stand out.

### New

- **cheat-sheet:** show one group at a time in quiet colors (c391307d)

## 2.194.1 (2026-12-25)

When the program starts, its scroll turns into the running card. Code and memory stand right on that card, without boxes of their own.

### Fixes

- **stage:** turn the scroll into the running card, without frames inside (0a5a612d)
- **stage:** drop the frame around the objects on a phone (53a42954)

## 2.194.0 (2026-12-25)

Point at an operator in code mode and only its signs stay sharp: what it works on is blurred and highlighted, every other line is blurred, and its name stands below.

### New

- **code-mode:** blur the code around a pointed operator (51b95718)

## 2.193.1 (2026-12-25)

In code mode a part shows its name while you point at it, and nothing stays lit after. A click only brings the editor to its code.

### Fixes

- **code-mode:** remove click-to-keep, pointing shows a part (df4cb65e)

## 2.193.0 (2026-12-25)

In code mode, the whole `let` line and the name and value inside it now have different names. The names follow the Beginner and Advanced switch.

### New

- **code:** give each part its own name in the words of each level (8e95418e)

## 2.192.0 (2026-12-25)

Every object is now a character with its own shape, vivid color and eyes, and whatever links to it holds its pale ghost. Lines show only while you point: at a link for the line to its object, at a deep property for the whole way there. Runs with more objects get richer shapes and accessories. Object properties and array items are the same low, open cardboard boxes as variables. The OBJECTS heading and the browser's own tooltips are gone.

### New

- **stage:** draw object properties and array items as cardboard boxes (13e5ea24)
- **stage:** draw objects as characters, links as their ghosts and lines on hover (64b0aa28)

### Fixes

- **ui:** remove native tooltips (a55795f0)

## 2.191.0 (2026-12-25)

Less text around the code: the help line on the canvas, the heading over the function scrolls and the note that code is kept are gone.

### New

- **stage:** drop the canvas help text, the functions heading and the saved note (a4634010)

## 2.190.0 (2026-12-25)

What a program prints comes out of a small printer on a strip of paper, line by line. The paper no longer covers the code; point at it to see all of it.

### New

- **stage:** print on a strip of paper that never covers the code (7aa21a6c)

## 2.189.0 (2026-12-25)

The knob follows how fast your hand goes: slowly, you move back and forth inside one step, also in a long program; quickly, you cross the whole run.

### New

- **player:** let a slow hand move the knob through one step at a time (23c89b34)

## 2.186.0 (2026-12-25)

On a computer the cheat sheet may take half of the page: a large screen shows Data, Values and Steps together with every name, a smaller one shows all names of one tab. The line between the editor and the parts has no knob any more; it lights up when you point at it and you can drag it.

### New

- **code-mode:** give the cheat sheet half the page and drop the resize knob (0e843467)

## 2.185.0 (2026-12-25)

The lessons have moved out to a repository of their own. The simulator keeps the playground and the examples.

### New

- **lessons:** move the lessons out to their own repository (60324a7e)

## 2.184.0 (2026-12-25)

Less text and fewer panels: the notes in code mode, the cheat sheet's intro and counts, the key to the value types, the "What next?" bar, the history of a variable and the Share button are gone. Links shared before still open.

### New

- **ui:** remove extra notes, panels and the share button (cbc2bf37)

## 2.183.0 (2026-12-25)

The main program and every function are paper scrolls on the canvas, each function has a wax seal of its own, and what nothing links to fades away.

### New

- **stage:** show functions and the main program as scrolls (8ce9aaeb)
- **stage:** fade out scrolls and objects that nothing links to (fc0b3e62)

## 2.182.0 (2026-12-25)

Every variable is now a low cardboard box with its name taped to the front. A plain value lies inside as a solid block, a link to an object or a function as a tag on a string. A `const` is a steel box whose glass lid slides shut over its value.

### New

- **stage:** show variables as boxes with a taped name (186a2f9f)

## 2.181.0 (2026-12-25)

Memory now opens empty as soon as the main program gets its scope. One step later all its variables pop in, one right after another, with one mark over their names.

### New

- **stage:** open memory empty with its scope and fill it in one burst (366e075c)

## 2.180.0 (2026-12-25)

The cheat sheet sits at the bottom of code mode on a computer too, so the code starts right under the header.

### New

- **cheat-sheet:** move the ribbon to the bottom on a computer (d6776691)

## 2.179.1 (2026-12-24)

A call's line now leaves its call with no bar under it and no circle at the card's edge, and an answer's glass tube runs from the answer to the value in "gives back".

### Fixes

- **stage:** call lines leave the call without a bar or a port, and an answer's tube runs from the answer to its value (d2e203ec)

## 2.179.0 (2026-12-24)

The cheat sheet has the map of the printed one: Data, Expressions and Statements, with bands such as Read, Write, New and Finish function. Each kind shows the shape of its code with colored blanks, in place of a small drawing.

### New

- **cheat-sheet:** follow the printed sheet's map and code shapes (8b1a50bb)

## 2.178.0 (2026-12-24)

The cheat sheet ribbon follows the word level: plain names for beginners, JavaScript terms such as Statements and Expressions for advanced. The examples in its tips have the quiet code colors.

### New

- **cheat-sheet:** ribbon words follow the beginner and advanced level (2fd6531c)

## 2.177.0 (2026-12-24)

The step sentences no longer read the code out: they say what happens. Beginner keeps plain words (memory, card, gives back). Advanced uses the words of JavaScript (scope, call stack, heap, hoisting, closure, evaluates to), and the stage names the main card Global, memory Scope and objects Heap. The seekbar's step names follow the level too.

### New

- **stage:** read step sentences in the words of the chosen level (3d0d59f)
- **stage:** say calls, scopes and hoisting in the words of each level (6553420)
- **stage:** say waits, queues, loop jumps and patterns in the words of each level (bb844a3)
- **stage:** say the steps inside a card in beginner and advanced words without reading out code (2e2119c)
- **stage:** say what a line and a part do in each level's words, without reading code out (96f1f52)
- **stage:** say array methods, callbacks and built-in hints in the words of each level (1ad1c16)
- **stage:** say classes and kept memory in the words of each level (0ceeab4)
- **stage:** name the main card, memory and objects in the words of each level (152d786)

### Fixes

- **player:** name the steps in the words of the chosen level (3fe5512)

## 2.175.1 (2026-12-24)

The release builds the simulator package again: a merge had dropped its script. Nothing changes on screen.

### Fixes

- **sim:** bring back the script that builds the package (9e6106d)

## 2.175.0 (2026-12-24)

Values on the canvas move like small objects: a laser beam reads them, envelopes carry them into a call, a glass tube takes an answer back, and a shockwave goes out where they land. New sounds play exactly backward, a slow scrub ticks, a fast one stays silent, and the canvas glides after a drag.

### New

- **stage:** written-out sounds that play exactly backward, new cues and a scrub tick (8b5af41)
- **stage:** the canvas glides after a drag and slides with two fingers on a trackpad (13aa9d5)
- **stage:** laser beams, envelopes, glass tubes, shockwaves and physical flights (6f00366)
- **stage:** a slow scrub ticks at each step and a released knob plays the rest of its sound (eddc697)

## 2.174.0 (2026-12-24)

The cheat sheet is a colorful ribbon with small drawings, like an Office ribbon, so it needs no scrolling.

### New

- **cheat-sheet:** show the cheat sheet as a colorful ribbon with drawings (7d502a1)

## 2.173.0 (2026-12-24)

The simulator is also a package that other sites install, like the lessons site to come: every release carries it as a file. Nothing changes on screen.

### New

- **sim:** one public entry for sites built on the simulator (0e2c750)
- **sim:** build the simulator as a package (271bbfe)

## 2.172.0 (2026-12-24)

Code now has quiet, dim syntax colors, and the editor and the run view draw code with the same component.

### New

- **code:** quiet syntax colors shared by every code view (eab85f5)

## 2.171.0 (2026-12-24)

Drag the slider's glass knob to move through a step as slowly as you like; let go and it plays on to the nearest step. Jumps of more than one step move only the camera. The player has step buttons for each level, and the voice has play, pause, stop and again buttons beside the sentence.

### New

- **player:** seek inside a step while the knob is held, snap on release (d3656c3)

## 2.170.0 (2026-12-24)

A switch in the header (in the menu on a phone) picks the words of the app: Beginner for plain words, Advanced for the words of JavaScript. The choice is kept on the device.

### New

- **level:** add the beginner and advanced switch for word levels (775aa3e)

## 2.169.1 (2026-12-22)

The card of a function that a built-in calls says that the built-in waits for its answer, a do-while names its first round, and a join of one item says why the text between is missing.

### New

- **stage:** name the built-in that waits for a callback's answer (d27ebf4)

## 2.169.0 (2026-12-22)

A call that never ends says why: "countDown calls itself every time it runs, and nothing stops it", or "sum(3) calls sum(3) again: the input never changes". A new value for an input says that it stays inside the function, a call with a value too many says which value is not used, a division by 0 says what it gives, and a run that only makes a function says that no line calls it.

### New

- **engine:** say why calls never end and hint at function call mistakes (5613f23)

## 2.168.1 (2026-12-22)

The pane beside the editor no longer flashes a red mistake note at each half-typed line: it waits until the typing rests.

### Fixes

- **code-mode:** tell a mistake in the parts pane once the typing rests (d2bb6c6)

## 2.168.0 (2026-12-22)

A deleted property and the items a shorter length cuts off stay in view for one step, marked as leaving.

### New

- **stage:** a deleted property and cut array items leave in view (1dafde0)

## 2.167.0 (2026-12-22)

The items a splice takes out keep their rows for one step and fly into the new array.

### New

- **stage:** items a splice takes out fly into the new array (2261207)

## 2.166.0 (2026-12-22)

Plain words typed as code, like Hello world, get an answer that shows how to print them with console.log.

### New

- **playground:** tell plain words from code and show how to print them (2f11594)

## 2.165.0 (2026-12-22)

A return with no value now says that the function stops and gives nothing back, and its card shows no answer.

### New

- **stage:** a return with no value gives nothing back (40a934a)

## 2.164.0 (2026-12-22)

Pasted code in another language (HTML, Python, Java, C, CSS) is called by its name, with what to do, in place of a remark about one sign.

### New

- **playground:** tell pasted code in another language by its name (c77e7a1)

## 2.163.0 (2026-12-22)

The item that pop or shift takes out of an array keeps its row for one step and flies from it into the code.

### New

- **run-view:** keep the row of an item that pop or shift takes out for one step (8122965)

## 2.162.0 (2026-12-22)

A loop that can never end stops after 1,000 rounds and says why: "Nothing inside the loop changes n, so n > 0 stays true forever", "i gets smaller in every round", or "count++ is not inside the loop: without { }, a loop repeats only the line right after it". It used to run a million steps first. Loops also get hints for an answer nothing keeps (i + 1), a read one place past the end, a return in every path, and an array compared with a number.

### New

- **engine:** stop a loop that can never end after 1,000 rounds and say why (037556e)
- **engine:** hints for an answer nothing keeps, a read past the end and a return in every path (dc0eac9)

## 2.161.0 (2026-12-22)

A new lesson, More than one input: the order of the values in a call counts. Long answers no longer break inside their button on small phones.

### New

- **learn:** add a lesson on functions with more than one input (c5c0c9d)

## 2.160.0 (2026-12-22)

After the first run, a "Your turn" note asks a newcomer for one small change to the starter program and a guess, shows where to make it, and then says to press Run.

### New

- **playground:** ask a newcomer for a first change after the first run (e2246c5)

## 2.159.0 (2026-12-22)

The new array of a map or a filter is on the stage from the first call on and grows with each answer.

### New

- **run-view:** show the new array of a map or a filter while it grows (0517183)

## 2.158.1 (2026-12-22)

The reading of Lists and text no longer shows objects before their unit, and a test guards the order of the path.

### Fixes

- **learn:** keep objects out of the list unit and guard the order of the path (bca5cea)

## 2.158.0 (2026-12-22)

A sort with a function says which two items it compares and what the answer means for their order, and marks both items in the array.

### New

- **run-view:** say which two items a sort compares and what the answer means (21cf5be)
- **run-view:** mark the two items a sort compares and fly them from their rows (a30b05f)

## 2.157.1 (2026-12-22)

On the list of lessons, the card of lesson 1 comes in with the first screen: it showed about three seconds late.

### Fixes

- **learn:** bring in the first lesson's card with the first screen (ea74830)

## 2.157.0 (2026-12-22)

Code that cannot run says what is wrong in plain words for 45 more slips: await in a function that is not async, a word of JavaScript used as a name, -> for an arrow, =< and <>, a : after an if, function or let inside a class, a comment that starts with # or one /, a case without its colon. Code with an await at its top level now shows its real mistake, not the await. And if (age => 18) gets a hint that => makes a function.

### New

- **engine:** hint at => written for >= in a test (d7ed8cd)
- **editor:** say 45 more slips that stop the code in plain words (b9addb6)

## 2.156.0 (2026-12-22)

A new lesson, Functions that call functions: a pile of waiting calls, and where an answer goes.

### New

- **learn:** add a lesson on functions that call functions (cb2c554)

## 2.155.1 (2026-12-22)

A window exactly 1024 px wide, like a tablet on its side, has its menu again: the header had neither the menu button nor the links there.

### Fixes

- **layout:** give a 1024 px wide window its menu again (2a85230)

## 2.155.0 (2026-12-22)

A ?. that finds no value says where it stopped and why, loops inside loops say which loop a round belongs to, and a return inside a loop says that it ends the loop.

### New

- **run-view:** say where a ?. stops, which loop a round belongs to and that a return ends its loop (f8bf7bf)

## 2.154.0 (2026-12-22)

Nine mistakes with classes, promises and maps get help where they show: a getter that is called, a static method called on an object, name = name in a constructor, a #private field read from outside, a promise that never gets a value, a then without return, forEach with an async function, a map written like an object, and a JSON text read like an object.

### New

- **core:** help for mistakes with classes, promises and maps (262cf19)

## 2.153.0 (2026-12-22)

Lists and objects are two units now. Objects has its own reading, puzzle, bug hunt and project.

### New

- **learn:** split lists and objects into two units (5cff8c7)

## 2.152.1 (2026-12-22)

On a phone the running card is no longer cut at its sides when kept memory stands beside it.

### Fixes

- **run-view:** keep the running card whole on a phone when kept memory stands beside it (1f19cdd)

## 2.152.0 (2026-12-22)

A copy made with three dots now says which property gets a new value after the copy: "Then price gets its new value, 8." A property written before the dots gets a warning, since the copy takes its place. An arrow function without { } starts its work one step sooner.

### New

- **core:** a copy with three dots says what gets a new value (313fe16)

## 2.151.0 (2026-12-22)

Code in the run view stays big enough to read on a phone: at least 10 pixels, with the view on the line that runs or on the object the step changes.

### New

- **run-view:** keep the code big enough to read on a phone (5d5f859)

## 2.150.0 (2026-12-22)

Ten more typical mistakes get a word of help at the step where they show: a return inside forEach, "false" or an empty array in an if, indexOf in an if, list[-1], "Age: " + age + 1, a case of another type, a variable in a block that hides one outside, for...in over an array.

### New

- **core:** help for ten more typical mistakes (5043e91)

## 2.149.2 (2026-12-22)

On a phone a card stays as big after its call is over as it was before the call.

### Fixes

- **run-view:** keep a card's size on a phone after its call is over (e342099)

## 2.149.1 (2026-12-22)

Leaving a lesson with its X or "All lessons" opens the list at that lesson, not at the top.

### Fixes

- **learn:** open the list of lessons at the step that was left (492c931)

## 2.149.0 (2026-12-22)

Decisions and loops are two units now. Decisions has its own reading, puzzle, bug hunt and project.

### New

- **learn:** split decisions and loops into two units (9d44f64)

## 2.148.0 (2026-12-22)

Text and array lookups say what their answer means: which places slice takes, what -1 from indexOf means, that replace changes only the first one.

### New

- **run-view:** say what the answer of a text or array lookup means (1153079)

## 2.147.0 (2026-12-22)

A loop or a block now opens in one step, not two: "Start the loop. Make room for i. It lives only inside the for loop." Each round of a loop whose body makes a variable is one step shorter.

### New

- **core:** open a loop or a block in one step (bfaea99)

## 2.146.0 (2026-12-22)

A method call is named as the code calls it (rex.play(), super.play()), and a method taken off its object gets a warning about this.

### New

- **run-view:** name a method call with its object and warn when a method loses it (b3f0238)

## 2.145.0 (2026-12-22)

The menu of examples has a fifth group, "Code that waits", for promises, async, await and the event loop, and each group is a column on a laptop.

### New

- **examples:** give the examples about waiting a group of their own (6d5c6fd)

## 2.144.0 (2026-12-22)

"Work out …" is now said only in the middle of a line, where it shows which part comes next. A line no longer starts with up to three such steps in a row. A key that comes from a variable is named by the place it leads to: "grid[row][col] is grid[1][0] here: 3." and "counts.the now holds 2."

### New

- **core:** start a part with a step only in the middle of a line (0451922)

## 2.143.0 (2026-12-22)

An object that nothing links to any more fades with the note "no link left" and then leaves the stage, as JavaScript throws it away.

### New

- **run-view:** let an object go when nothing links to it any more (08c5f66)

## 2.142.0 (2026-12-22)

The phone menu shows the examples one group at a time, with the four groups as a map on top.

### New

- **phone:** show the examples of the menu one group at a time (d6367d6)

## 2.141.0 (2026-12-22)

A new lesson, Objects that do things: your own methods and the word this.

### New

- **learn:** add a lesson on objects with their own methods (d0c6cc7)

## 2.140.0 (2026-12-22)

A chain like text.trim().split(" ").join("-") now reads from left to right, one call after the other. The steps show the array each call works on, and say what split and join do: "["hello", "world"].join(" ") is "hello world": the items joined into one text, with a space between them." A text in quotes keeps its spaces in a sentence.

### New

- **core:** read a chain of methods from left to right (89b5e53)

## 2.139.1 (2026-12-22)

The programs under "Watch these next" open in the run view, as the list says.

### Fixes

- **learn:** open the programs under watch these next in the run view (9c7a651)

## 2.139.0 (2026-12-22)

The lines of a puzzle can be dragged into place, with a mouse or a finger.

### New

- **learn:** drag the lines of a puzzle into place (c4102ec)

## 2.138.1 (2026-12-22)

A long program opens faster after Run. A loop of 100,000 rounds is ready about a tenth sooner, and a program with two loops inside each other about a quarter sooner.

No new features or fixes.

## 2.138.0 (2026-12-22)

A new lesson, Stop the loop early: break leaves the whole loop at once.

### New

- **learn:** add a lesson on leaving a loop with break (27be2a3)

## 2.137.1 (2026-12-22)

Typing in the editor stays quick on a phone: the letter shows first, and the parts of the code follow.

### Fixes

- **editor:** show a typed letter first and let the parts of the code follow (1e7a8ba)

## 2.137.0 (2026-12-22)

Steps with a sign or a built-in of the first weeks say what the answer means: 10 % 3, 2 ** 3, typeof, !x, a || after a value, length, Math.floor, Number and toFixed.

### New

- **run-view:** say what the answers of first-week signs and built-ins mean (7d19879)

## 2.136.0 (2026-12-22)

A sentence about a long value is short now. An array of 50 numbers reads "list is a link to [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, … 40 more]." A long text shows its first 100 letters. A text that grows in a loop reads "This line adds … to the end of out. out now has 87 letters." A very long printed line says how it starts. The screen and the memory still show each value whole.

### New

- **core:** say a long array or text short in a sentence (ff33c3c)

## 2.135.0 (2026-12-22)

A new lesson, What is left over: the remainder sign, even and odd, and every third round of a loop.

### New

- **learn:** add a lesson on the remainder sign (4a423c0)

## 2.134.0 (2026-12-22)

A copy made with ... shows each value flying from the first object into the new one, a phone moves to a new object that stands far under the code, and sentences say why two names for one object are equal.

### New

- **run-view:** show a copy made with ... value by value and follow a far object on a phone (0e8f2d6)

## 2.133.0 (2026-12-22)

An if or a loop whose test is a call, like `if (isBig(n))`, now says which way the code goes ("Skip to the else."), fades the side that does not run and counts its rounds. Before, the run was silent there. A function, `[]`, `{ name: "pen" }` and `Math.max(a, b)` take one step, not two. After `super(name)` the run says that `this` is the new object from here on.

### Fixes

- **core:** let a call that returned decide an if or a loop, and cut three start steps (6761a24)

## 2.132.2 (2026-12-22)

On small phones, puzzles show long lines in full, bug hunts show every line, and an error message no longer covers the Continue button.

### Fixes

- **learn:** show every line, piece and button on a small phone (eda04e7)

## 2.132.1 (2026-12-22)

Reading, puzzle, bug hunt, project and practice pages name their browser tab, and a screen reader finds their main part and heading.

### Fixes

- **a11y:** name every lesson page in the tab, give it a main landmark and a heading (d604959)

## 2.132.0 (2026-12-22)

More mistakes get their reason. `name` in a method of a class: "name is a property of the object, not a variable. Inside a method, write this.name." `user.key` where key is a variable: "write user[key]." `let total` and then `total += 5`: "total has no value yet. Give it one to start from, like total = 0." `nums.push(3).push(4)`: "nums.push(3) is 3, a number, and has no method push." `nums.includes("2")`, `user.length` of an object and a call that gives no value to `function show({ name })` say why too.

### New

- **core:** help at a property without this and a value used by its name (9f4c741)

## 2.131.0 (2026-12-22)

The run view says why an input holds the value after its =, why a call inside a call runs first, that each call of a function that calls itself has its own memory, and that a function that is made does not run yet.

### New

- **run-view:** explain default values, calls inside calls and functions that call themselves (e1a6227)

## 2.130.1 (2026-12-22)

The browser's Back opens the list of lessons where you left it, not at the top.

### Fixes

- **learn:** open a long page where it was left after the browser's back (afc446d)

## 2.130.0 (2026-12-22)

The run names more mistakes in a test. `if (x > 5); {`: "the ; after the ) ends this if. The { } block under it is not part of it and always runs." `result === NaN`: "NaN is never equal to anything, not even to NaN." `typeof x === undefined`, `18 < age < 25`, `role === "admin" || "owner"`, `name.toLowerCase === "ana"` and `score =+ 2` each get their reason and what to write. A `;` on its own takes no step.

### New

- **core:** name the slips in a test and a stray semicolon (3c843d5)

## 2.129.0 (2026-12-22)

A new lesson, Catch the error: try and catch let a program go on after an error. On small phones, Your turn shows its pieces and the line list follows the current line.

### New

- **learn:** add a lesson on try and catch (7d109c5)

## 2.128.0 (2026-12-22)

break and continue now say which loop or switch they leave and in which round, and a loop over a text or an object says which letter or property name each round takes.

### New

- **run-view:** say what break and continue leave, and what a loop over a text takes (b571083)

## 2.127.1 (2026-12-22)

The list of lessons opens in less than half the time on a phone: it no longer downloads the engine it does not use.

### Fixes

- **learn:** open the list of lessons without downloading the engine (cc51bfa)

## 2.127.0 (2026-12-22)

A run takes about 6% fewer steps: a step that only repeated the step before it is gone. After "Next: put the value of a + b in total." the run goes straight to a, without "Work out a + b." The same holds for the value of a `return`, a `throw`, the test of an `if` and the right side of `total = total + n`. A `for...of` round starts with "n now holds 7, the next item of list.", without "Next: create n." before it.

### New

- **core:** start the value of a line without a step of its own (5d2d486)

## 2.126.0 (2026-12-22)

A new lesson, What text can do: a text method never changes the text, it gives back a new one.

### New

- **learn:** add a lesson on text methods (0895fd8)

## 2.125.0 (2026-12-22)

A run with many objects draws the objects a step needs and counts the rest, so the code stays readable and a 3,000 object run opens its last step in a quarter of a second.

### New

- **run-view:** draw the objects a step needs when a run has many (bf7eec2)

## 2.124.0 (2026-12-22)

Two more typical mistakes get plain help. A call given where a function is meant: "greet() was called right here, and setTimeout got its answer, undefined. To hand over the function itself, write greet without ( )." A line that starts with [ or ( under a line with no ; at its end: "no ; ends the line above the [, so JavaScript reads both lines as one: 2[a, b]."

### New

- **views:** explain a call given as a function and two lines read as one (6a30efc)

## 2.123.0 (2026-12-22)

Practice now brings back the programs of the readings too: one that was read wrong is asked again at once.

### New

- **learn:** bring the programs of readings back in practice (bd7820a)

## 2.122.0 (2026-12-22)

A missing `await` is named. When code uses a promise as if it were the value, the step says so: "user.name is undefined: user is a promise, not the value in it. To take the value out, write await getUser()." The same goes for sums, comparisons, texts with holes, loops and array methods on a promise.

### New

- **views:** say when a promise is used as its value (0b23db0)

## 2.121.2 (2026-12-22)

Code that cannot run, like an array with a billion places, shows the line it stopped on again.

### Fixes

- **engine:** say which line the run was on when the simulator has to stop it (26d0487)

## 2.121.1 (2026-12-22)

A run with thousands of objects opens faster. The engine now notes which objects each step changed, so the first read no longer looks at every object at every step. A loop that makes 2,400 objects is read in 0.4 s (1.5 s before).

No new features or fixes.

## 2.121.0 (2026-12-22)

A line like `const { name, age } = user` now says where each value comes from, and the value flies out of its row.

### New

- **run-view:** say where the values of a pattern come from (9552c6f)

## 2.120.0 (2026-12-22)

Programs can use `Intl`. `new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(1999)` gives "$1,999.00", and dates, lists, plural words and "3 days ago" work the same way. A formatter shows as one value, like `NumberFormat en-US`. Seven typical mistakes get plain help, like "The style "currency" needs to know which money." New example: "Prices and Dates, Written Nicely".

### New

- **engine:** run the formatters of Intl (fb2ac74)

## 2.119.0 (2026-12-22)

The path has an end now: a page with what you can do, seven next topics to watch as examples, and free books to read on.

### New

- **learn:** add a page for what comes after the path (e283ff8)

## 2.118.0 (2026-12-22)

On a phone, the step where an error is thrown opens its whole sentence, so the plain help shows without a tap.

### New

- **phone:** open the whole sentence at the step where an error is thrown (5644730)

## 2.117.0 (2026-12-22)

The variable a line puts its value in has a dashed outline in memory and always stays in view, also on a phone.

### New

- **run-view:** mark the variable a line puts its value in, and keep it in view (d198797)

## 2.116.0 (2026-12-22)

A new lesson, More than two ways: else if, and why only the first yes of a chain runs.

### New

- **learn:** add a lesson on else if (d5c20f0)

## 2.115.0 (2026-12-22)

A long array or object shows its first and last rows, the rows the step works with, and a row that counts the rest, so the cards stay readable.

### New

- **run-view:** count the rows in the middle of a long array (d51caf7)

## 2.114.0 (2026-12-22)

On a phone, a row of keys over the keyboard types the signs of code; Home and End go to the first and last step of a run.

### New

- **phone:** put the signs of code in a row of keys over the keyboard (ece6b27)

## 2.113.0 (2026-12-22)

Every lesson ends with the words programmers use for what it taught, and a new page lists all 62 with search.

### New

- **learn:** teach the words programmers use (c4e22c8)

## 2.112.0 (2026-12-22)

While map, filter or a for...of loop works on an item, the row of that item is marked in the array, and the item flies from its row into the function.

### New

- **run-view:** mark the item a loop or a built-in is at, and fly it from its row (46ca006)

## 2.111.0 (2026-12-22)

A program that fills the simulator's memory keeps its run. A loop that pushes 20,000 items showed only an error page. Now it plays up to the stop, and the last step says why: "Stopped: list has 6,307 items, and every change keeps a copy of it. Try it with fewer items." A text that grows in a long loop is stopped the same way. Long runs open faster, and a long array or text is cut short in a sentence ("… 150 more").

### New

- **engine:** keep the run when its steps fill the memory (95d236d)

## 2.110.0 (2026-12-22)

A new lesson, Text with holes: template literals, and what happens to the text when a variable changes later.

### New

- **learn:** add a lesson on template literals (b97aa8e)

## 2.109.0 (2026-12-22)

map, filter, find, reduce and forEach say which item each call is for and what they do with its answer: "Its answer is false, so filter leaves 5 out."

### New

- **run-view:** say what map, filter and reduce do with each item (e506b25)

## 2.108.0 (2026-12-22)

Every unit has a reading now: the learner says what a small program is for, then watches it run.

### New

- **learn:** add a reading to every unit (e35c0c5)
- **learn:** record the voice of the readings (812b2ce)

## 2.107.0 (2026-12-22)

On a phone, code mode opens on the editor, remembers its tab, and says a mistake in words with a tap.

### New

- **phone:** open code mode on the editor and say a mistake in words there (eed106b)

## 2.106.0 (2026-12-22)

Array methods say what they do: "scores.push(92) adds 92 to the end of scores", the line stays as code and the new value flies into the array.

### New

- **run-view:** say what push, pop, sort and splice do to the array (2efd405)

## 2.105.0 (2026-12-22)

A name typed wrong at run time gets real help. `print("hi")`: "JavaScript has no print. To print on the screen, write console.log(...)." `console.Log`, `Math.Floor` and `Object.key` name the close method. `True`, `None`, `floor(2.5)` without Math, a text without its quotes, `age.toFixed()` on a text, and a `find` that found nothing each say what happened. `cuont = 5` warns that it makes a new variable. `Math.max(list)` says to spread the array.

### New

- **engine:** say what a name typed wrong at run time is (72f0e1e)

## 2.104.1 (2026-12-22)

A call line to a second row of cards runs through the gap between the cards above it, not under them.

### Fixes

- **run-view:** route call lines through the gaps between the rows of cards (31d08db)

## 2.104.0 (2026-12-22)

A mistake in the code is said in plain words far more often. `cosnt x = 5`: "JavaScript does not know the word cosnt. Did you mean const?" A missing comma is no longer blamed on the bracket: "A , is missing at the end of this line." Also a bracket too many, a name in two words, two commands on one line, `if` without ( ), `else` without an if, curly quotes, and words of other languages like `elif`, `def` and `and`.

### New

- **playground:** say common slips in the code in plain words (cca721b)

## 2.102.1 (2026-12-22)

The head of a finished loop or if turns back into code beside its mark, and a name that a line reads twice says "here too" the second time.

### New

- **run-view:** turn the head of a finished loop or if back into code (25dde07)

## 2.102.0 (2026-12-22)

The line an error stopped gets a mark that stays while the catch runs, and the code after an error that ends a card stays faded: it never runs.

### New

- **run-view:** mark the line an error stopped and fade the code that never runs after it (a921747)

## 2.101.0 (2026-12-22)

The code editor is now CodeMirror: it works with a touch keyboard, opens about a second sooner and halves what the playground downloads.

### New

- **editor:** move the code editor to codemirror, which works with a touch keyboard (17573c1)

## 2.100.0 (2026-12-22)

The run says why at mistakes in the flow of the code. A function that builds an object, called without `new`: "Careful: Person was called without new, so this is not a new object." A `case` without `break`: "No break ends case 2, so the code runs on into case 3." Also a `return` alone on its line, and a call that gives too few values. `break` inside `forEach` is explained in plain words.

### New

- **views:** say why at a mistake in the flow of the code (05cff63)

## 2.99.0 (2026-12-22)

A new lesson, Nothing there: what undefined means, where it comes from, and the error it leads to.

### New

- **learn:** add a lesson on undefined (b610130)

## 2.98.0 (2026-12-22)

A card keeps a trace of what ran: a loop that is over shows its number of rounds, and the code an if or a try did not run stays faded with its true or false mark.

### New

- **run-view:** keep a trace of the code that ran on each card (ed6930f)

## 2.97.0 (2026-12-22)

The run says why at answers a beginner does not expect. `[10, 9, 1].sort()`: "sort compares as texts, so 10 comes before 9. Write sort((a, b) => a - b)." A new text or array that nothing keeps: "…but nothing keeps it: name is still "ana"." Also `push` giving back the new length, a function named without ( ), `0.1 + 0.2`, and `Number('12px')`.

### New

- **views:** say why at an answer a beginner does not expect (116c3ef)

## 2.96.0 (2026-12-22)

A new lesson, When the program stops: read an error message and fix the mistake.

### New

- **learn:** add a lesson on reading an error message (58cda8d)

## 2.95.0 (2026-12-22)

The run says why at mistakes that throw no error. A function without `return`: "add(2, 3) gives undefined, because add has no return." A misspelled property: "Did you mean length?" One `=` in a test, `===` between a text and a number, `+` that joins "3" as text, a sum that is NaN, and two arrays that look the same each get their reason. A method name from another language gets the JavaScript one: "nums has no method contains. In JavaScript that is includes."

### New

- **views:** say why at a mistake that throws no error (8a1b389)

## 2.94.0 (2026-12-21)

Sentences about rejected promises and promises made from long code are shorter.

### New

- **sentences:** shorten the sentences of promises that are rejected or made from long code (85eeaa3)

## 2.93.0 (2026-12-21)

The Modern JavaScript unit ends with a puzzle, a bug hunt and a project, like every other unit.

### New

- **learn:** add a puzzle, a bug hunt and a project to the modern javascript unit (60b6925)

## 2.92.0 (2026-12-21)

A call that changes a variable of the main program says where that variable lives.

### New

- **sentences:** say where a variable lives when a call changes a variable of another card (876ae3f)

## 2.91.0 (2026-12-21)

The end of a block says which names are gone from memory, and a test that compares nothing is asked as "is x true".

### New

- **sentences:** say what is gone when a block ends, ask plain tests as "is x true", name a new error object (a036538)

## 2.90.0 (2026-12-21)

A loop that never ends can be watched. When no round of a loop changes anything, the simulator stops after 100 rounds and the last step says why: "Nothing changes, so cups > 0 stays true forever." A run that gets to 1,000,000 steps keeps its steps too and names the loop that was running. Before, both showed a message and no run. New example: "A Loop That Never Ends".

### New

- **engine:** keep the run of a loop that never ends (34bd70c)

## 2.89.0 (2026-12-21)

A loop says when it checks its test and when it runs its last part, and cat[key] says which property it reads.

### New

- **sentences:** say when a loop checks its test, and which property a computed read reaches (4eed71c)

## 2.88.0 (2026-12-21)

A new unit, Modern JavaScript: lessons on const, arrow functions, map and filter, and a lock on const boxes in memory.

### New

- **learn:** add a unit on modern javascript: const, arrow functions, map and filter (06b6738)

## 2.87.1 (2026-12-21)

A tab that was open before a new release no longer goes blank when it moves to another page: it loads the new release, and a page that fails says so.

### Fixes

- **app:** load the new release, or say what is wrong, when a page fails (a11319e)

## 2.87.0 (2026-12-21)

The test of an if keeps a true or false mark while its code runs, and plain values are said plainly ("put 12 in age").

### New

- **stage:** mark what the test of an if came to, and say plain values plainly (6d2aad9)

## 2.86.1 (2026-12-21)

The phone menu marks the place that is open in blue, opens with the open example in view, and keeps Playground and Learn above the list.

### Fixes

- **nav:** mark the open place in the phone menu and bring the open example into view (fb8227e)

## 2.86.0 (2026-12-21)

Step sentences no longer quote long code or list every variable: a phone shows them whole.

### New

- **sentences:** keep long code, long lists and timer numbers out of the step sentence (f2b84e6)

## 2.85.2 (2026-12-21)

The address of the picture that shared links show is now one build setting, ready for a move to another domain.

### Fixes

- **share:** take the address of the share picture from a build setting (3038b76)

## 2.85.1 (2026-12-21)

A call written over several lines gets its bar under its last line, no longer through the middle of the code.

### Fixes

- **stage:** mark a call written over several lines under its last line (15c9238)

## 2.85.0 (2026-12-21)

Async generators run: `async function*` with `yield`, `yield*` and `await`, taken by a `for await` loop or by `next()`, `return()` and `throw()`, in the same order as real JavaScript. The sentences say that each item is handed over one turn later, and there is a new example, "Async Generator: Pages That Load One by One".

### New

- **engine:** run async generators (228e51a)

## 2.84.0 (2026-12-21)

The editor's list of names offers only what runs in the simulator: no more document or window, and console comes before confirm.

### New

- **editor:** offer only the names the simulator has while typing (150f862)

### Fixes

- **editor:** let the list of names reach over the editor's edge (dacd8a3)

## 2.83.0 (2026-12-21)

Every unit of the beginner path ends with a project: a small program you write alone, job by job, checked by running it with other numbers too.

### New

- **learn:** add a project to each unit, a small program the learner writes alone (0ed3236)

## 2.82.0 (2026-12-21)

Sentences say when two names share one object, what ... copies and when a property is new, and an error object shows its kind.

### New

- **stage:** say when two names share one object, what a spread copies and when a property is new (193daf2)

## 2.81.0 (2026-12-21)

Pages show their header at once while the app loads, shared links get a preview picture, and the site has a home screen icon.

### New

- **share:** give shared links a picture and the site a home screen icon (a692d3a)
- **perf:** show the header and a loading note from the HTML before the app arrives (ec53243)

## 2.80.1 (2026-12-21)

A finished long program stays on its last page, and a call bar is no longer drawn on a line of another page.

### Fixes

- **stage:** keep a finished program on its last page, and draw no call bar on a line of another page (135c6f6)

## 2.80.0 (2026-12-21)

`for await (const order of orders)` runs: the loop waits for each item of an array of promises, of a generator, or of an object with `[Symbol.asyncIterator]`, in the same order as real JavaScript. The sentences say what it waits for, and there is a new example, "for await: Orders That Come Later".

### New

- **engine:** run for await loops (730233f)

## 2.79.0 (2026-12-21)

The steps of a class say what a class, new, this and an inherited method are, and sentences name an object as the code does (rex.eat, not object.eat).

### New

- **stage:** say what a class, new, this and an inherited method are, and name objects as the code does (62aa8db)

## 2.78.0 (2026-12-21)

Puzzles and bug hunts speak with the recorded voice of the lessons, and no longer ask for the voice download.

### New

- **learn:** give puzzles and bug hunts a recorded voice (a05e481)

## 2.77.0 (2026-12-21)

The header and the editor name the example that is open.

### New

- **nav:** name the open example in the header and above the editor (be77722)

## 2.76.1 (2026-12-21)

On a phone, the key and the event loop chip stay readable when a card goes under them.

### Fixes

- **stage:** keep the key and the event loop chip readable over a card on a phone (3fcb727)

## 2.76.0 (2026-12-21)

Ctrl + Enter (⌘ Enter on a Mac) runs the code, and the Run button says so.

### New

- **playground:** run the code with Ctrl or Cmd and Enter (5db7a72)

## 2.75.0 (2026-12-21)

The async, promise and timer steps say the same in fewer words, and a cut sentence on a phone shows "more".

### New

- **stage:** say the async, promise and timer steps in fewer words (26a1472)
- **player:** show that a cut sentence has more on a phone (297c5ef)

## 2.74.0 (2026-12-21)

A program whose timers never stop can be watched: a `setInterval` that nothing clears, or a function that sets a timer for itself each time, now ends after 200 rounds with a sentence that says why. Before, it ran into the step limit and showed no run at all.

### New

- **engine:** end a run whose timers never stop after 200 rounds (640d5ba)

## 2.73.0 (2026-12-21)

An address that leads nowhere shows a page that says so and leads to the playground and the lessons, where the screen was empty before.

### New

- **nav:** show a page for addresses that lead nowhere (bcee831)

## 2.72.1 (2026-12-21)

The code editor comes with the app instead of a CDN: no more editor errors on some loads, and it works where CDNs are blocked.

### Fixes

- **editor:** ship the editor with the app instead of loading it from a CDN (a47f78c)

## 2.72.0 (2026-12-21)

Code with `export` runs: the declaration behind it works like any other line, and a sentence says what export is for. An `import` stops the run with a plain message and its line, since the simulator runs one file on its own. A line like `let a = 1, b = 2` now names the right variable at each step.

### New

- **engine:** run code with export, explain why an import cannot run (bd06034)

## 2.71.0 (2026-12-21)

An arrow function without { } now shows and says the answer it gives back.

### New

- **stage:** show and say the answer of an arrow function without braces (ee5086d)

## 2.70.1 (2026-12-21)

The line of a call comes in straight above a sharp arrow, and a finished call turns gray.

### Fixes

- **stage:** bring a call's line in straight above a sharp arrow, and turn a finished call gray (1c0e3d4)

## 2.70.0 (2026-12-21)

`new Number(5)`, `new String("a")`, `new Boolean(false)` and `Object(5)` make an object around the plain value, as in JavaScript: `typeof` says "object", `===` with the plain value is false, and `new Boolean(false)` counts as true. A function that is not strict gets such an object as `this` when it is called on a plain value.

### New

- **engine:** wrapper objects from new Number, new String, new Boolean and Object() (b9eadf7)

## 2.69.0 (2026-12-21)

An array can have empty places, as in JavaScript: `[1, , 3]`, `Array(3)`, `delete list[0]`, a write far past the end and a longer `length` leave places that hold nothing. The stage draws them as empty rows, the console prints `[1, empty, 3]`, and forEach, map and the like pass over them.

### New

- **engine:** keep empty places in arrays (901cecd)

## 2.68.0 (2026-12-21)

On a phone the object a step uses comes into view, wires go around the variables of the second memory row, and call lines pass behind the objects.

### New

- **stage:** show the object a step uses on a phone, and keep wires and call lines off the things between (c094a3e)

## 2.67.0 (2026-12-21)

A loop that never ends is no longer a dead end: the notice shows the line the computer was on and a button leads back to the code.

### New

- **playground:** show the line of a run that was stopped and lead back to the code (58e56fd)

## 2.66.0 (2026-12-21)

An error now says where it goes: which call it ends, which catch takes it, what a try skips; a call an error ended shows a red pill.

### New

- **stage:** say where an error goes, fade what a try skips, mark a call an error ended (0ff04ff)

## 2.65.0 (2026-12-21)

Two new lessons, a list of objects and a function that remembers (closures), and a puzzle and a bug hunt for the last unit.

### New

- **learn:** lessons on lists of objects and closures, a puzzle and a bug hunt for unit 5 (380cbe1)

## 2.64.0 (2026-12-21)

The end of a loop and of an `else if` chain is said once: a chain ends in one step instead of one for each `else if`, and a finished loop says which variable is gone from memory instead of "The loop is finished." twice.

### New

- **engine:** end an else-if chain in one step, and say once that a loop ends (2b1dc0a)

## 2.63.0 (2026-12-21)

On a phone the editor gets the room: the cheat sheet starts shut in the Editor tab, and the choices at the end of a run are no longer cut.

### New

- **phone:** give the editor the room on a phone and keep the end choices whole (b6f517e)

## 2.62.0 (2026-12-21)

`alert`, `prompt` and `confirm` now work: when you press Run, the browser asks you each question, and the steps show your answers where the program got them. A program that uses `document`, `fetch` or `require` is told why that name is not there.

### New

- **engine:** say why document, fetch or require is not there (2d204d5)
- **engine:** run alert, prompt and confirm (107c3f7)
- **examples:** add an example of prompt, confirm and alert (0773786)

## 2.61.0 (2026-12-21)

A switch now says which case matches, and &&, || and ?? say when they skip their right side; the skipped code fades.

### New

- **stage:** say which case of a switch matches and when && or || skip their right side (d366f9c)

## 2.60.0 (2026-12-21)

The keyboard can leave the code editor: Esc, then Tab, moves on to the parts and the cheat sheet.

### New

- **a11y:** let the keyboard leave the code editor with Esc then Tab (2a122b7)

## 2.59.0 (2026-12-21)

Code that gives a `const` a new value (`const max = 3; max = 5`, or `for (const i = 0; i < 3; i++)`) now runs up to that line and stops there with JavaScript's own error and what it means, instead of being refused as a syntax mistake before it starts.

### New

- **engine:** run code that gives a const a new value up to the line that throws (9e5e670)
- **examples:** add an example of const and let (4c08bd8)

## 2.58.0 (2026-12-21)

Tap a variable in memory to see every value it has held so far, with the line that set each one. Tap a value to go back to that step.

### New

- **stage:** tap a variable to see every value it has held (18c9166)

## 2.57.1 (2026-12-21)

The Parts panel shows the lines around a mistake where it was blank before, on phones and when a page opens on code with a mistake.

### Fixes

- **code:** show the lines around a mistake when no parts can show (7caafb4)

## 2.57.0 (2026-12-21)

A run takes a quarter fewer steps again: a variable, `this` or a property like `user.name` is read in one step instead of two, a name built into JavaScript (`console`, `Math`, `undefined`) and a built-in function about to be called (`console.log`, `list.push`) take no step, and a line like `total += 5` no longer starts twice.

### New

- **engine:** read a variable, this or a named property in one step, and a built-in name in none (ce17eb0)

## 2.56.0 (2026-12-21)

Lessons and the other pages show sooner when opened from a link: each page's files are asked for at once, and the header shows while they load.

### New

- **perf:** ask for each page's files from the HTML and show the header while lessons load (e58372a)

## 2.55.1 (2026-12-21)

Sentences list names the way people do: "It saves the functions square and sumOfSquares in memory."

### Fixes

- **stage:** list names with and in the sentences, and say the ? picks without so (8958938)

## 2.55.0 (2026-12-21)

One flow: a unit's last lesson leads on to its puzzle and its bug hunt, and the path marks what is next. Points can no longer be farmed by repeating a lesson.

### New

- **learn:** lessons lead on to the puzzle and the bug hunt of their unit (2e1728b)

### Fixes

- **learn:** no points for answering a lesson again before its questions are due (553e8f0)

## 2.54.0 (2026-12-21)

A run takes about a fifth fewer steps: a value written out (`5`, `"hi"`, `-1`) is no longer read in two steps, a `{ }` block that declares no names is no longer entered and left, and "This line is done." and "Nothing new to remember here." are gone.

### New

- **engine:** take no step for written values, blocks without names and finished lines (4c8c234)

## 2.53.0 (2026-12-21)

A loop shows which round it is in, on the line it starts on, and the sentence of its test says what comes next: "Round 2 starts." or "The loop ends after 3 rounds."

### New

- **stage:** show which round a loop is in (de89b35)

## 2.52.0 (2026-12-21)

Every page has its own title in the browser tab, so tabs and the history tell them apart.

### New

- **a11y:** give every page its own title in the browser tab (b43aab0)

## 2.51.0 (2026-12-21)

Bug hunts: after each of the first four units, watch a program go wrong, find the line with the bug and pick the fix.

### New

- **learn:** a bug hunt after each unit, find the wrong line and fix it (6708f80)

## 2.50.1 (2026-12-21)

On a phone the printed line no longer lies over the sound button: the camera buttons show signs there and leave it room.

### Fixes

- **stage:** keep the printed line clear of the buttons on phones (0c288b4)

## 2.50.0 (2026-12-21)

The first example now uses names that mean something: a price, a count and a total.

### New

- **examples:** give the first example names that mean something (71f4fbb)

## 2.49.0 (2026-12-21)

`await` now works in the main program, without an async function around it: the main program pauses on its card, the event loop runs what waits, and the rest of the program comes back from the microtask queue.

### New

- **engine:** run await at the top level of a program (d7bfc62)
- **examples:** add an example of await in the main program (04562d2)

## 2.48.0 (2026-12-21)

The menus have a Playground item, so the lessons and the playground are one step apart.

### New

- **nav:** add a playground item to the menus (8a9dc10)

## 2.47.0 (2026-12-21)

With many objects the wires no longer tangle: the wire of the link a step uses is drawn strong, the others step back, and pointing at a link or an object lights up its wires.

### New

- **stage:** make the wire of the link in use stand out (2c3a0a0)

## 2.46.0 (2026-12-21)

Changing an example no longer costs the program you wrote: it is set aside, and one button brings it back.

### New

- **playground:** set the own code aside when an example takes its place, and say whose code is open (f4adbd3)

## 2.45.0 (2026-12-21)

The side of an if that the program skips fades, in every call's card too, and the sentence says where the code goes on: into the if, to the else, or to the else if.

### New

- **stage:** fade the side of an if that is skipped (1905677)

## 2.44.0 (2026-12-21)

A bracket that is never closed is now marked where it is, in the editor too, with a button that takes you there.

### New

- **playground:** mark a mistake at the bracket that is never closed, in the editor too (8a9ffb0)

## 2.43.0 (2026-12-21)

A function called on its own now gets the global object as `this`, as in JavaScript: a method taken off its object reads undefined, and a class-like function called without `new` makes global variables you can see. `globalThis` works too.

### New

- **engine:** add globalThis, and make this the global object in a function called on its own (b7e9e69)
- **examples:** add an example of a method that loses its object (25a30af)

## 2.42.0 (2026-12-21)

Puzzles: after each of the first four units, put the mixed-up lines of a small program in order and watch what you built run.

### New

- **learn:** a puzzle after each unit, put the lines of a program in order (70b0e9e)

## 2.41.1 (2026-12-21)

Comments and the names of called functions are easier to read in code mode.

### Fixes

- **a11y:** give comments and called function names enough contrast in code mode (43f0e6a)

## 2.41.0 (2026-12-21)

Long variable names and values in memory are shown whole: the memory panel grows with the program and a row shares its width between name and value.

### New

- **stage:** show long names and values in memory whole (ddf5922)

## 2.40.0 (2026-12-21)

The try and catch example is now a short program: a division by zero throws, the program catches the error and goes on.

### New

- **examples:** make the try and catch example a short program a beginner can read (e6649a9)

## 2.39.0 (2026-12-21)

The console can do more than log: console.table draws a list as a table, group keeps lines together, count, assert and time work too. JSON runs toJSON, a replacer and a reviver, a class expression can use its own name, and an error prints the way it reads.

### New

- **engine:** run toJSON, a replacer and a reviver in JSON (174f609)
- **engine:** add console.table, group, count, assert and time (ba52d09)
- **engine:** let a class expression use its own name, and instanceof ask Symbol.hasInstance (f396df5)
- **examples:** add examples for the console tools and for JSON with functions (fdedf38)

### Fixes

- **engine:** make an error list no properties of its own, and add error.stack (faa4e9f)

## 2.38.0 (2026-12-21)

At the end of a run, the player offers what to do next: change the code, watch the next example, or take the lessons.

### New

- **player:** offer what to do next at the end of a run (4d16e4a)

## 2.37.0 (2026-12-21)

In a for...of loop over an array in a variable, the value of each round now flies out of the array's item into the loop's variable, and the sentence says which item it is: "price now holds 10, the next item of prices."

### New

- **stage:** let the value of a for...of loop fly out of the array, and say which item it is (4fb07f4)

## 2.36.0 (2026-12-21)

The cheat sheet says every entry in plain words, and each group starts with a sentence that says what it is.

### New

- **cheat-sheet:** say every entry in plain words (7253d2b)

## 2.35.0 (2026-12-21)

Inside a call, the objects the call uses now stand beside its card (under it on a phone), with the heading "Objects this call uses". A value that flies into an object or out of one stays on the screen, and a variable is wired to the object beside it.

### New

- **stage:** show the objects a call uses beside its card, so values that fly to them stay on screen (dfe2f7a)

## 2.34.0 (2026-12-21)

Practice: the questions of your lessons come back after 1, 3, 7, 16 and 35 days, mistakes on the same day. The path shows how many are ready.

### New

- **learn:** practice that brings the questions of past lessons back, mistakes first (26ee3c2)

## 2.33.0 (2026-12-21)

The playground has a share button: it makes a link that opens your program, in the run view too.

### New

- **playground:** share a program with a link (23a1163)

## 2.32.0 (2026-12-21)

When JavaScript throws an error, the step now says what it means in this program: which part is undefined and why, what a value that is not a function really is, and which name a misspelled one comes close to.

### New

- **run-view:** explain common runtime errors in plain words, with the cause in this program (37e3a4f)

### Fixes

- **player:** keep a two-line sentence clear of the buttons on a desktop (9f28875)

## 2.31.0 (2026-12-21)

Play has a speed button: slow, normal or fast, and the choice is kept for the next visit.

### New

- **player:** add a speed button for play with slow, normal and fast (3613ad6)

## 2.30.0 (2026-12-21)

Pressing Run on code with a mistake now explains the mistake in plain words, shows where it is, and takes you back to that line.

### New

- **playground:** explain a mistake in the code in plain words and lead back to its line (87e1bb9)

## 2.29.0 (2026-12-21)

The beginner path has 14 lessons in 5 units now. New: "True or false" (`===`, `&&`, `||`), "Loop until it is done" (`while`), "Every call has its own memory" (what a function is given, and its own boxes) and "Visit every item" (`for...of`). On the path every unit has a heading that says how many of its lessons are done.

### New

- **lessons:** add lessons on true or false, while loops, the memory of a call and for...of, in units (6873577)
- **learn:** show the units of the path with a heading each (759a193)

## 2.28.0 (2026-12-21)

A function can now call itself 1,000 calls deep. One that never stops gets JavaScript's own "Maximum call stack size exceeded" error, with a sentence that says what it means, where the simulator used to crash near 400 calls.

### New

- **engine:** run deep recursion without crashing and stop endless recursion with a RangeError (fab58fa)
- **run-view:** say in plain words what the stack overflow error means (2fe60ed)

## 2.27.0 (2026-12-21)

On a phone the memory of a call with three or more variables now has two rows, so every variable stays in view. An old value no longer pushes a variable out: it shows where its row has room.

### New

- **stage:** show the memory of a phone in two rows, so every variable stays in view (870d09a)

## 2.26.0 (2026-12-21)

The examples If Statements, For Loop, Properties of an Object, Functions Calling Functions and Classes are now short programs about one idea each. They used to be long lists of edge cases that were written to try the engine; those now live with the engine's tests.

### New

- **examples:** make the first examples short programs a beginner can read (930945f)

## 2.25.0 (2026-12-21)

The lessons page opens with a quarter of the download it needed before (186 kB, was 707 kB), because the parser now loads only with the playground. The big files that do not change keep their names between releases, so a returning learner's browser does not fetch them again.

### New

- **load:** open the lessons page without the parser and keep big files between releases (e152d30)

## 2.24.0 (2026-12-21)

Values now visibly travel to and from objects. Making `{ name: "Ana" }` flies each value from the code into its row. `user.age = 31` flies 31 to the row, and `user.name` flies the value out of its row into the code. Sentences say "A new object is made", "user now holds a link to { … }" and "user.email is undefined: the object has no email".

### New

- **run-view:** fly values to and from the rows of an object, and say that a variable holds a link (a061c76)
- **stage:** let a value land on a row of an object, and leave from one (313c675)

## 2.23.0 (2026-12-21)

A lesson now uses the whole screen of a phone. The header and the big player make room for the canvas, the coach talks first and the question comes at the next press, and the camera keeps the code big enough to read: when a card is too tall it shows the line that runs and what is under it.

### New

- **stage:** keep the code readable on a narrow canvas that is short too (3ea53f6)
- **lessons:** give a lesson the whole screen of a phone (522db68)

## 2.22.0 (2026-12-21)

An object now turns itself into text or a number with its own `toString()`, `valueOf()` or `[Symbol.toPrimitive]()`, and the run view shows that call as a card of its own.

### New

- **engine:** call an object's own toString, valueOf and Symbol.toPrimitive where a plain value is needed (e949060)
- **examples:** add the toString and valueOf example (aff1d64)

## 2.20.1 (2026-12-21)

Text on the Run and Code buttons, the grey hints and the editor's line numbers are dark enough to read. A screen reader gets a named step slider, a main region and a page heading, and the phone menu works by keyboard.

### Fixes

- **a11y:** readable button and hint colors, a named step slider, a main landmark and a phone menu the keyboard can use (e3b3b90)

## 2.20.0 (2026-12-21)

Memory now says where a variable lives. A variable made in a loop, an `if` or a `{ }` block carries a small label (`for loop`) and a bar, and the sentence says "It lives only inside the for loop". When a loop has its own `i` and the program has another, the outer one turns pale and says it is hidden. A `catch` now says that it gets the error.

### New

- **run-view:** say which loop or block a variable lives in, and which variable it hides (7d4bd2c)
- **stage:** mark the variables of a loop or a block in memory, and dim a hidden one (65cf3d4)

## 2.19.0 (2026-12-21)

The examples menu lists the easiest example of each group first, shows all four groups at once on a wide screen, and opens by keyboard and by touch, where it used to open only under a mouse. The Class example is on again.

### New

- **examples:** order the examples menu easy first and open it by keyboard and touch (2ae2fad)

## 2.18.0 (2026-12-21)

The engine is now measured against real JavaScript: `npm run audit` runs 465 short programs in the engine and in Node and lists what differs. The first round fixes a crash when an error is thrown into a paused generator, makes `for...in` visit inherited properties, requires `super()` before `this`, and adds `new.target`, set math like `union`, `Map.groupBy`, `Promise.withResolvers` and `AggregateError`.

### New

- **engine:** run new.target, set math, Map.groupBy and more built-ins the audit missed (96324f7)

## 2.17.0 (2026-12-21)

A change can now be read, not only seen. `i++` and `score += 2` say what they do ("5 + 2 is 7, so score now holds 7") and the new value flies to its variable. For as long as the step is on the screen, the old value stays beside the new one, crossed out, in memory and in objects. On a phone the memory row no longer overlaps when a program has many variables.

### New

- **run-view:** spell out what ++ and += do, and fly the new value to its variable (cff89cc)
- **stage:** show the old value crossed out beside the new one, and fit a phone's memory row to its width (e60000b)

## 2.16.1 (2026-12-21)

On phones, the note about using a computer no longer interrupts a first visit: it waits for a later visit and shows once. Its email button now opens the learner's own mail app with the link, where it used to say an email was sent when none was.

### Fixes

- **phone:** show the computer reminder once, after the first run, with a real mail link (87912f4)

## 2.16.0 (2026-12-21)

The beginner path has 10 lessons now. Lesson 3, "Working with text", joins pieces of text and counts their letters. Lesson 4, "A copy, not a link", swaps two values to show that `=` copies a value and never ties two boxes together.

### New

- **lessons:** add lessons on text and on copies of values (4c31e4a)

## 2.15.0 (2026-12-21)

In the run view of the playground, Play is now the main button. A first visit is told to press Play or Next, Space plays and pauses, and at the end the button plays the run again from the start.

### New

- **player:** make play the main button, with a start hint, the space key and play again (a7963ec)

## 2.14.0 (2026-12-21)

A first visit to the playground opens on a small starter program with a welcome note that says what Run does. An empty editor and an empty run view offer the starter, the lessons and three easy examples.

### New

- **playground:** open a first visit on a starter program with a welcome note (dd60037)

## 2.13.0 (2026-12-19)

The simulator now runs getters and setters, #private fields and methods, static parts and class fields, Symbol, Map and Set, and Object.freeze, and shows each one on the stage. The Class example is on, and four new examples present them: Getters and Setters, Private Fields, Map and Set, and Frozen Objects.

### New

- **engine:** run getters, setters, private members, symbols, maps and sets (2a7d4a8)
- **stage:** show getter and setter calls, private fields, frozen objects, maps and sets (15bf369)
- **examples:** turn on the class example (b970dc6)
- **examples:** add getters and setters, private fields, map and set, frozen objects (4439e7d)

### Fixes

- **menu:** let the examples list scroll on short screens (c68800a)
- **engine:** word the error like node when a built-in gets a value it cannot go through (30e29f9)
- **engine:** name methods after their property, copy maps and sets with structuredClone (ce9c597)
- **run-view:** keep the views working when await calls an object's then method (4429bbb)

## 2.12.0 (2026-12-19)

The simulator now runs promises, async functions with await, setTimeout and setInterval, and shows the event loop: what runs now, the microtask queue, the timers and the clock. Three new examples present them: Event Loop, Promise, and Async and Await.

### New

- **engine:** add promises, async functions, timers and the event loop (00b3a42)
- **run-view:** add step sentences for promises, timers, jobs and await (72af705)
- **stage:** show promises, the event loop's queues and async examples (610c715)

## 2.11.0 (2026-12-19)

The simulator now runs regular expressions, dates, tagged templates and many more built-in functions. Six new examples present them: Regular Expressions, Dates, Bubble Sort, Same Object or a Copy?, this and bind, and Tagged Templates.

### New

- **engine:** run regular expressions, dates, tagged templates and many more built-ins (d700e31)
- **stage:** show regular expressions and dates as values, and a tagged template as a call (05decad)
- **examples:** add regex, dates, bubble sort, copies, bind and tagged template examples (b020eb5)

## 2.10.1 (2026-12-19)

A second example shows how an object hands out its items one by one to a loop. Async generators now say that they cannot run yet.

### New

- **examples:** add an iterator range example (11aeff8)

### Fixes

- **engine:** say that async generators can't run yet (dc436f5)

## 2.10.0 (2026-12-19)

The simulator now runs generator functions: a call pauses at every yield, keeps its memory on its card and goes on when it is asked for the next value. Loops, spread and destructuring work with anything that can hand out items one by one.

### New

- **engine:** add the iterator protocol with Symbol.iterator (dd7e8c7)
- **engine:** add generator functions with yield and yield* (447957a)
- **examples:** add a generator countdown example (f41fbb6)
- **stage:** show a paused generator call on its card (2bc2624)

## 2.7.3 (2026-12-19)

The name badge of a part sits just above the top left of its ring and covers no code. A part you keep with a click now wears its badge too, so its name stays beside it.

### Fixes

- **code-mode:** put the name badge above its ring, also on a kept part (d0c4487)

## 2.7.2 (2026-12-18)

Code mode has more room: the ring around a hovered or picked part no longer covers the words beside it or the rows above and below, and its name tag no longer hides the row above.

### Fixes

- **code-mode:** keep rings and name tags off the code around them (8b9aef5)
- **parts:** give the step rows room for the wider code (ab75c7a)

## 2.7.1 (2026-12-18)

The lessons now speak from ready-made recordings: the coach's lines and the explanation of every step play at once, with no download. Other code still uses the voice made on your device, and asks before its one-time download.

### New

- **voice:** play recorded audio in the lessons, without the model download (ed9cad8)

## 2.6.6 (2026-12-18)

The engine code that describes each step is split into one small function per kind of step. Nothing changes on screen.

No new features or fixes.

## 2.6.5 (2026-12-18)

The two biggest screen files are split into smaller ones and dead engine code is gone. Nothing changes on screen.

No new features or fixes.

## 2.6.4 (2026-12-18)

Folders regrouped by feature and every lint warning fixed. Nothing changes on screen.

No new features or fixes.

## 2.6.3 (2026-12-18)

The line of a call now starts at the call itself, as it is written in the code, with a bar under it, and ends in an arrow that points at the call's card. It draws itself while the card opens and follows the code when a value takes the call's place.

### Fixes

- **stage:** show where a call line starts and ends (817d10b)

## 2.6.2 (2026-12-18)

Nothing new on screen. The 1,400-line file that turns steps into what the screen shows is now a folder of smaller files.

## 2.6.1 (2026-12-18)

Nothing new on screen. Inside, the engine has one way in for lessons, the voice and new pages, and the app's shared state is split into the files, the run and the player.

## 2.6.0 (2026-12-18)

A voice reads every step and every line of the lessons out loud. It is Kokoro, run in the browser with WebAssembly after a one-time download of about 90 MB.

### New

- **voice:** read every step out loud with kokoro tts in the browser (2021404)
- **learn:** give the coach of the lessons a voice (6a3f429)

## 2.5.0 (2026-12-18)

A beginner path at `/learn`: 8 short lessons, from variables to a function that calls itself. A coach says what to watch, and the learner says what the code will do before the computer does it: pick an answer, fill the memory boxes or tap the next line, then check. Right answers give points and a streak, mistakes can be practiced, and at the end the learner finishes the code from pieces for a small task that the engine checks.

### New

- **player:** hold the run at a step limit (5c327db)
- **learn:** add a beginner path of 8 lessons on the run view (745e29f)
- **learn:** add exercises with a check button, points, streaks and practice (706640c)

## 2.4.0 (2026-12-18)

A function remembers the variables around it after the call that made it has ended (a closure), and the run view now shows it. That memory stays bright on the finished card with a backpack, the function carries the same backpack, and values fly between the two when the function is called.

### New

- **engine:** keep the scopes a closure can still use in every step's memory (6659e86)
- **stage:** show the memory a closure keeps alive after its call ends (8523554)
- **examples:** add a closure counter example (7d5d994)

## 2.3.0 (2026-12-18)

In code mode, the editor, the code parts and the cheat sheet now follow each other. Point at a part, or put the caret in it, and its cheat sheet entry lights up; point at an entry and every part of that kind lights up in the code. The cheat sheet counts each entry in your code, dims the ones you have not used and shows a small example of each.

### New

- **code-mode:** link the editor, the code parts and the cheat sheet both ways (679f8bf)

### Fixes

- **editor:** keep every character when typing fast (e41b08e)
- **code-mode:** name the line of a mistake in every error note (282bed1)

## 2.2.1 (2026-12-18)

The app loads about three times less code, the page has its own title, description and icon, and the examples are described in plain words.

### Fixes

- **build:** stop shipping the typescript compiler to the browser (046f947)
- give the page its own title, description and icon (4631cb0)
- **examples:** describe the examples in plain words (5714890)

## 2.2.0 (2026-12-18)

The run view fits a phone: the sentence has its own line, every player button is there and as big as a fingertip, and the main program shows no empty memory.

### New

- **player:** give the sentence its own line and show the skip buttons on phones (cc4604e)
- **stage:** say that a run was stopped at a limit, with a heading that fits (6a6bc64)
- **stage:** fold the printed lines to the newest one on phones (66c623e)

### Fixes

- **stage:** hide the main program's empty memory on narrow screens (d9e9ee9)

## 2.1.2 (2026-12-09)

The main program stands in the middle of the screen from the first step. Its memory opens beside the code when the first variable comes, and objects come into view with the first of them.

### Fixes

- **stage:** center the main program until its memory opens (3ec87f9)

## 2.1.1 (2026-12-09)

In the run view, the highlight, the line behind it and a value now fit inside one another at every code size, and a value that replaces a name grows into its place without covering the code beside it (#12).

### Fixes

- **stage:** fit the marks and value tiles to the code line (6b2a487)
- **stage:** land a flying value on the place its tile takes (88ae3bf)
- **stage:** fade a long tab out instead of cutting it (3d2a65f)
- **stage:** line the dots for more lines up with the line numbers (c7aad18)

## 2.1.0 (2026-12-09)

Big programs like fib(20) now open and play: the limit is 1,000,000 steps, the step slider is one drawn strip, and two new buttons skip a call or finish the call that runs (#14). This is the last of four parts.

### New

- run and play programs of up to a million steps (168b272)

## 2.0.4 (2026-12-09)

The canvas now draws only the calls the camera can see, so a step no longer slows down as a run makes more calls, and calls that are many levels deep show in the right place (#13). This is the third of four parts that let big programs like fib(20) run.

### Fixes

- **stage:** draw only the calls the camera can see (1e15865)

## 2.0.3 (2026-12-09)

A program opens about three times faster: the picture of a step is now built when the step is shown, not for every step up front (#11). This is the second of four parts that let big programs like fib(20) run.

### Fixes

- build the view of a step only when it is shown (b7afd6b)

## 2.0.2 (2026-12-09)

The engine now keeps only what changed in each step, so it runs long programs about 14 times faster with about 20 times less memory (#9). This is the first of four parts that let big programs like fib(20) run.

## 2.0.1 (2026-12-09)

Every version that lands on `main` is now tagged and published as a GitHub release automatically, including 1.0.0 to 2.0.0.

## 2.0.0 (2026-12-09)

The run view is rebuilt as an endless canvas: each function call opens inside its caller, values fly between them and every step plays forward or backward with sound (#1). Code mode draws each part of the code as its own box (#2, #3). The engine now matches real JavaScript, checked against Node: names are looked up where the code is written, loops and errors work, and built-ins like console.log, Math and array methods, this, new and classes are supported (#6, #8). All packages are on their latest versions, with Tailwind CSS 4 (#5, #7).

### New

- **ShareButton:** implement share button component with clipboard fallback (9fe7283)
- **EmailReminder:** add ShareButton to email reminder footer (95081d0)
- **MemoryModelVisualizer:** implement single step change handling (faf2388)
- **MemoryModelVisualizer:** enhance memval handling with sequential animations and connection drawing (4cc9bf6)
- **MemoryModelVisualizer:** improve memval section rendering and animation handling (f60d532)
- **MemoryModelVisualizer:** add JSX visualize (c0013da)
- **MemoryModelVisualizer:** integrate animation handling and visualization data transformation (0056757)
- **MemoryModelVisualizer:** integrate react-archer for enhanced visualization connections (8f1c5af)
- **MemoryModelVisualizer:** add showConnection property for memval items (0555a1c)
- **JsxVisualizer:** dynamic positioning for memory model containers (ca8e41f)
- **Docker:** add Docker configuration (1a2d008)
- **JsxVisualizer:** implement memory dimensions hook for dynamic layout calculations (1fd9a93)
- **JsxVisualizer:** scaling for memory visualization (5a7ce5a)
- **CodeArea:** add ReadVar component and useNodeData hook for variable evaluation state (473df64)
- **Popover:** add Shadcn popover component (09c7152)
- **CallExpression, FunctionDeclaration:** integrate execution UI context and render depth for enhanced function call visualization (c09461b)
- **Scope Management:** introduce ActiveScope and ScopeOverlay contexts for enhanced call stack and variable value visualization (a9d7d65)
- **walkthrough:** turn engine steps into plain-english beginner steps (64a727a)
- **run-mode:** add simple view with code, call cards and step bar (07ed05e)
- **examples:** rewrite fibonacci as beginner code with fib(4) (71bd97a)
- **step-views:** describe every engine step as layers, memory and a sentence (36b7b46)
- **stage:** show each call and its memory as stacked 3d layers (f6e0d09)
- **step-views:** say which value moves in each step (57961f7)
- **stage:** rebuild the execution view as a three.js scene (3546fdc)
- **step-views:** show where answers and assigned values come from (43cf48b)
- **stage:** rebuild the run view with css 3d and full animation (c364aa0)
- **step-views:** fly a function from its code into memory (f28eb36)
- **stage:** draw every value by its type and keep the stack centered (d83fff0)
- **stage:** show the whole run on an endless canvas (6059057)
- **stage:** send values through pipes as packets (e1ca48d)
- **stage:** throw values in arcs, animate both ways and add sound (e8910bd)
- **stage:** play each step as a film that runs forward, backward or fast (52d59f3)
- **player:** show a snapshot of the step when hovering the slider (cf53932)
- **code-view:** draw each part of the code with its own component (e2a889c)
- **parts:** add a page with every part, the whole program and a cut of the steps (a4d3e10)
- **code-view:** show each part as its own box (0641f75)
- **step-views:** describe loops, jumps and errors in plain words (97390fd)
- **examples:** turn on the module pattern example (71109ab)
- **ui:** use shadcn toggle group, toggle, kbd and spinner (780f5b8)
- **engine:** add built-ins, this, new and classes (0a6ff5d)
- **step-views:** describe built-in calls, callbacks and classes (7e72186)
- **header:** show the branch and commit on preview builds (95bc6bc)

### Fixes

- **StepSlider:** fix tooltip flash (f38932b)
- **StepSlider:** prevent tooltip from closing when pointer is inside slider (aa9c894)
- **engine:** run the else branch only when the if test is false (7827ea2)
- **engine:** keep object properties in the order they are written (b4b36a6)
- **player:** show a real sentence for each step and step with arrow keys (4b0ee6a)
- **step-views:** leave plain values like 2 as code instead of value chips (ab46e2e)
- **code-mode:** show the code as written and stop crashing while typing (fb621e3)
- **editor:** use the code font and quiet colors (be46e1b)
- **editor:** tighten line spacing (daac8a9)
- **code-view:** drop nested borders, use soft fills (832a5e7)
- **code-view:** keep nested parts off their parent's edges (088ffbc)
- **code-view:** give every part the same room on all sides (2cfc602)
- **editor:** load the installed monaco version from the cdn (5924c2e)
- **engine:** look names up where code is written and add missing statements (e3ac32c)
- **code-view:** add more space around cards, boxes and the hover ring (c3b8256)
- **code-view:** drop the cards around top-level statements (b85b9fd)
- **code-view:** shrink the space between statements (90f2414)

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
