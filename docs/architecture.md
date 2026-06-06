# Architecture

Agent Command Center is a local-first demo application for supervising AI-assisted work. It is intentionally small in the first public release so the task model, safety defaults, and sample ledger are easy to inspect.

## Components

```text
React UI
  -> demo API routes in server.mjs
  -> examples/sample-data/
  -> ignored runtime state in data/
```

### Front End

The React front end lives in `src/`. It renders:

- home tasks;
- side-panel records;
- approvals;
- execution queue items;
- task details;
- receipts and validation summaries.

The UI reads these endpoints when the demo server is running:

- `GET /api/state`
- `GET /api/capabilities`
- `GET /api/local-actions`

During Vite development, the UI can fall back to static files under `public/data/`.

### Demo Server

`server.mjs` provides the local demo API and static serving after build. It reads fictional sample records from `examples/sample-data/` and writes runtime demo state to `data/demo-state.json`.

The server does not call real Agent tools in this release.

### Sample Data

`examples/sample-data/` is the source of truth for public demo records. `public/data/` mirrors the core JSON files so the front end can run during Vite development even if the demo server is not active.

## Data Flow

```text
User Command
  -> Task
  -> Plan
  -> Approval
  -> ExecutionLog
  -> Validation
  -> Receipt
  -> Local Ledger
```

The public demo simulates this flow locally. It is meant to show the product shape, not to automate real work.

## Safety Boundary

Real execution is disabled by default. File access is limited to relative sample-data previews. Future integrations should be opt-in, environment-driven, protected by allowlists, and gated by manual approval.
