# Task Flow

The product model is:

```text
Task -> Plan -> Approval -> Queue -> Execution Log -> Validation -> Receipt
```

In demo mode:

1. A user creates a task from the command bar.
2. The server creates a plan and an approval record.
3. A user approves the plan manually.
4. The server creates a local queue item.
5. A user records the result manually.
6. The server creates a receipt.

No step starts a real external executor.
