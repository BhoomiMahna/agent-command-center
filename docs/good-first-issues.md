# Good First Issues

These tasks are intentionally small and suitable for contributors who want to understand the project shape without touching real integrations.

## 1. Add More Sample Receipts

Add one or two fictional receipt records to `examples/sample-data/` and mirror them through the demo state. Keep all content fictional.

## 2. Improve Screenshot Documentation

Expand `screenshots/README.md` with capture instructions, recommended viewport size, and a checklist for avoiding private data.

## 3. Add Playwright Smoke Test

Add a minimal browser smoke test that starts the app, opens the home page, and verifies demo-only content appears.

## 4. Split Demo Server Modules

Refactor `server.mjs` into small modules for state loading, task creation, queue updates, and static serving while keeping behavior unchanged.

## 5. Add Theme Tokens Documentation

Document the visual tokens used by the demo UI: background, borders, action color, text colors, and spacing.
