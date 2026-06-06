# Task Flow

Agent Command Center models agent-assisted work as a supervised workflow:

```text
Task -> Plan -> Approval -> ExecutionLog -> Validation -> Receipt
```

The goal is to make work reviewable before, during, and after execution.

## 1. Task

A task records the user's request or a demo work item. In the public demo, tasks are fictional and local.

## 2. Plan

A plan explains the intended objective, scope, steps, risks, and expected deliverables. Plans should be readable before any real executor is allowed to act.

## 3. Approval

Approval is the manual gate. In demo mode, approval only creates a local queue item. It does not call Codex, OpenClaw, QClaw, GPT, or any other tool.

## 4. ExecutionLog

Execution logs describe what happened. In the public release they are demo records or manual status updates. Future real integrations should write logs before they produce receipts.

## 5. Validation

Validation records the evidence, result, failed items, and next suggestion. This keeps completion separate from "the tool said it finished."

## 6. Receipt

A receipt summarizes the outcome: what changed, what was validated, and what should happen next.

## Demo Behavior

In demo mode:

1. A user creates a task from the command bar.
2. The server creates a plan and an approval record.
3. A user approves the plan manually.
4. The server creates a local queue item.
5. A user records the result manually.
6. The server creates a receipt.

No step starts a real external executor.
