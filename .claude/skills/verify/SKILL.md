---
name: verify
description: Check that a change to Skirmish works, by running the tests it needs and looking at it in the real game. Use before pushing or opening a pull request, or when asked to verify, test or check a change.
---

Work in the repository root. Every push to `main` goes live.

1. **Test.** `npm run check` checks the format, the linter's rules and the types, and runs every test. It takes several minutes, so run it in the background, and leave the files alone meanwhile, as tests read them while they run. While you work, `npm run test:changed` runs only what the change can break.
2. **Measure.** *What to run besides the tests* in `.claude/rules/testing.md` lists what depends on the purpose of the change. *When nothing may change*, just above it, is for a change that nobody should notice. Run what applies. Name the long ones (`improve.js`, `lab.js`) to the user instead if they did not ask for a change to the balance.
3. **Look at it.** If players can see, hear or touch the change, play that part with the `run-skirmish` skill, on a phone-size screen too, and look at the screenshots.
4. **Fix what fails, and run it again** by its name (`npx vitest run fights`, `npx playwright test play`), then everything once more. Never loosen a check to get past it. If a test also fails without the change, say so.
5. **Report** what passed, what failed, and what was not checked. A test that failed once and then passed belongs in the report.
