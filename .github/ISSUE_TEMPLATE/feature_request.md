---
name: Feature request
about: Propose a change to the local-first agent supervision workflow
title: "[Feature]: "
labels: enhancement
assignees: ""
---

## Problem

What workflow or review problem should this solve?

## Proposed behavior

Describe the feature as a user-facing workflow. Keep it clear whether this is demo-only, configurable, or a real integration proposal.

## Task flow impact

Which part of the flow changes?

- [ ] Task
- [ ] Plan
- [ ] Approval
- [ ] ExecutionLog
- [ ] Validation
- [ ] Receipt
- [ ] Local ledger
- [ ] Integration placeholder

## Safety boundary

- Should this require manual approval before execution?
- Does it need file-system access? If yes, what allowlist should apply?
- Does it introduce a real OpenClaw, QClaw, Codex, GPT, or other external tool call?

## Demo data

What fictional sample data should be added or changed to demonstrate this feature?

## Acceptance criteria

- [ ] Works with `examples/sample-data/`
- [ ] Does not require real execution by default
- [ ] Does not expose private local data
- [ ] Passes `npm run smoke`
- [ ] Passes `npm run build`
