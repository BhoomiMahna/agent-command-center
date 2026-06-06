---
name: Bug report
about: Report a problem in demo mode or local command-center behavior
title: "[Bug]: "
labels: bug
assignees: ""
---

## What happened?

Describe the problem and the screen or action where it happened.

## Expected behavior

What did you expect Agent Command Center to do?

## Reproduction steps

1. Run `npm install`
2. Run `npm run dev` or `npm run start`
3. Open:
4. Click or type:

## Demo data or runtime state

- Did this happen with the default `examples/sample-data/` data?
- Did this happen after creating local demo tasks?
- Please do not attach private `data/`, logs, receipts, task cards, or local machine paths.

## Safety boundary

- Did the app attempt to read a file outside `examples/sample-data/` or configured allowlisted roots?
- Did the app attempt to call a real agent even though demo mode should keep real execution off?

## Environment

- OS:
- Node version:
- Browser:
- Command used: `npm run dev` / `npm run start` / other

## Checks

- [ ] I ran `npm run smoke`
- [ ] I ran `npm run build`
- [ ] This report does not include credentials, private paths, or real task records
