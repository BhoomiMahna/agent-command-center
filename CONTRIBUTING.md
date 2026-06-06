# Contributing

Thanks for improving Agent Command Center.

## Development

```bash
npm install
npm run dev
```

## Guidelines

- Keep demo data fictional.
- Do not commit local runtime data from `data/`.
- Keep real integrations disabled unless the user configures them explicitly.
- Prefer small, reviewable changes.
- Update docs when changing task flow, data shape, or safety behavior.

## Pull Requests

Before opening a pull request:

- Run `npm run build`.
- Check that `public/data/` and `examples/sample-data/` contain only sample data.
- Scan for local paths and credentials.
