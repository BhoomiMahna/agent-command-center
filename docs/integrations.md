# Integrations

Agent Command Center includes capability cards for possible integrations, but the first public release does not automatically call real tools.

## Current Demo Capabilities

- `Manual Demo`: local task intake, approval, queue, and receipt flow.
- `GPT Link Demo`: optional external chat shortcut and prompt text, without automatic API calls.
- `Codex Demo`: disabled execution placeholder for future local coding workflows.
- `OpenClaw Demo`: disabled planner placeholder.
- `QClaw Demo`: disabled ledger placeholder.

These placeholders describe routes and product intent. They are not real connected executors in this release.

## Future Integration Requirements

Future integrations should be:

- off by default;
- explicitly enabled through environment variables;
- protected by file and command allowlists;
- reviewed through the `Plan -> Approval` gate;
- logged as `ExecutionLog` records;
- validated before receipts are created;
- documented in README and security notes.

## Suggested Environment Shape

```text
ENABLE_REAL_EXECUTION=false
ENABLE_CODEX=false
ENABLE_OPENCLAW=false
ENABLE_QCLAW=false
OPENCLAW_GATEWAY_URL=
QCLAW_STATE_DIR=
CODEX_CLI_PATH=
COMMAND_CENTER_ALLOWED_ROOTS=./examples/sample-data,./data
```

Do not commit real tokens, private local paths, or production runtime records.
