## Change Summary

What changed, and why?

## Scope

- [ ] Frontend UI
- [ ] Demo server
- [ ] Sample data
- [ ] Documentation
- [ ] Security boundary
- [ ] Integration placeholder

## Safety Review

- Does this affect file access or allowlisted roots?
- Does this affect runtime writes under `data/`?
- Does this add, enable, or change any real execution path?
- Does this call OpenClaw, QClaw, Codex, GPT, or another external tool automatically?

## Demo Data Review

- [ ] Uses only fictional sample data
- [ ] Does not include private paths
- [ ] Does not include real logs, receipts, task cards, uploads, or runtime records

## Validation

- [ ] `npm run smoke`
- [ ] `npm run build`
- [ ] Manual demo page check, if UI changed

## Notes

Add screenshots or short notes for reviewers when the change affects the visible workflow.
