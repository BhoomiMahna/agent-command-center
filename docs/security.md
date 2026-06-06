# Security Notes

The public demo is intentionally narrow. It is designed to be inspectable before it is powerful.

## Defaults

- `ENABLE_REAL_EXECUTION=false`
- `ENABLE_OPENCLAW=false`
- `ENABLE_QCLAW=false`
- `ENABLE_CODEX=false`
- `ENABLE_FILE_UPLOAD=false`
- `ENABLE_DAILY_SCAN=false`

No API key is required for the demo.

## What The Demo Does Not Do

The public demo does not:

- read arbitrary absolute paths;
- scan external folders;
- upload files;
- call real agent tools;
- publish runtime records;
- require cloud credentials.

## File Access

Allowed preview paths must be relative and must stay inside `examples/sample-data/`. Future local file access should be configured with explicit allowlists such as `COMMAND_CENTER_ALLOWED_ROOTS`.

Do not add unrestricted file reads. Do not follow user-provided paths outside configured roots.

## Runtime Data

Runtime demo state is written under `data/`, which is ignored by Git. Do not commit real logs, receipts, task cards, uploads, credentials, local paths, or production records.

## Integration Safety

External integrations should remain configurable placeholders until explicitly implemented. Any future integration should be:

- off by default;
- configured through environment variables;
- gated by approval;
- logged;
- validated;
- documented with its security boundary.
