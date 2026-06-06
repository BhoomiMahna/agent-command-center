# Security Notes

The public demo is intentionally narrow.

It does not:

- read arbitrary absolute paths;
- scan external folders;
- upload files;
- call real agent tools;
- publish runtime records.

Allowed preview paths must be relative and must stay inside `examples/sample-data/`.

Runtime data is ignored by Git through `.gitignore`.
