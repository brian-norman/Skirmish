---
name: verify
description: Check that a change to Skirmish works, by running the tests it needs and looking at it in the real game. Use before pushing or opening a pull request, or when asked to verify, test or check a change.
---

Work in the repository root. GitHub runs only `npm test`, which is part of them, the linter, and the checks of types and format, and every push to `main` goes live.

1. **Test.** `node test/verify.js` picks the tests by the files that changed and runs them side by side. It can take several minutes, so run it in the background, and leave the files alone meanwhile, as tests read them while they run. `--list` shows what it would run.
2. **Answer its questions.** It ends with checks that depend on what the change was meant to do. Run those that apply. Name the long ones (`improve.js`, `lab.js`) to the user instead if they did not ask for a change to the balance.
3. **Look at it.** If players can see, hear or touch the change, play that part with the `run-skirmish` skill, on a phone-size screen too, and look at the screenshots.
4. **Fix what fails, and run it again** with `--only` and its name, then everything once more. Never loosen a check to get past it. If a test also fails without the change, say so.
5. **Report** what passed, what failed, and what was not checked.
