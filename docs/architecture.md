# Architecture

Agent Command Center has two parts:

- React front end in `src/`.
- Local demo server in `server.mjs`.

The front end reads:

- `/api/state`
- `/api/capabilities`
- `/api/local-actions`

During Vite development, it can also fall back to `public/data/`.

The demo server reads sample data from `examples/sample-data/` and writes runtime changes to `data/demo-state.json`.

No real executor is connected in this phase.
