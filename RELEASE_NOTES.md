# Release Notes

## v0.1.0 Demo Release

Initial open-source demo of Agent Command Center.

### Included

- Local-first dashboard for supervising AI-assisted tasks.
- Fictional sample data under `examples/sample-data/` and `public/data/`.
- Task, plan, approval, execution-log, validation, and receipt data model.
- Demo approval and receipt workflow.
- Demo server in `server.mjs`.
- Safety defaults with real execution disabled.
- Public screenshots for README and repository review.

### Safety Defaults

- No real agent execution by default.
- No API key required for the demo.
- File previews stay inside sample data.
- Runtime state is written under ignored `data/`.
- External integrations are configurable placeholders only.

### Known Limitations

- No real Codex, OpenClaw, QClaw, or GPT automation is connected.
- No production authentication or multi-user model.
- No persistent database beyond local JSON demo state.
- No Playwright/browser smoke test yet.
- Demo server is intentionally compact and may be split into modules later.
