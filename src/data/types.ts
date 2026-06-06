export type AbilityId = "openclaw" | "codex" | "qclaw" | "gpt" | "manual";
export type TaskStatus =
  | "draft"
  | "understood"
  | "plan_pending"
  | "approved"
  | "running"
  | "validation_pending"
  | "done"
  | "archived"
  | "blocked"
  | "failed";
export type RiskLevel = "low" | "medium" | "high";

export interface Capability {
  id: AbilityId;
  name: string;
  role: string;
  visibility: "underlying" | "shortcut";
  status: string;
  homeModule: boolean;
  routes: string[];
  confirmationPolicy: string;
}

export interface LocalAction {
  id: string;
  label: string;
  group: string;
  description: string;
  actionType: "open_url" | "sync_state" | "read_local_file" | "view_current_task_card" | "focus_approval";
  payload: {
    url?: string;
    path?: string;
  };
  riskLevel: RiskLevel;
}

export interface CommandItemRecord {
  id: string;
  title: string;
  source?: string;
  sourceAbility?: string;
  status: string;
  riskLevel?: RiskLevel;
  summary?: string;
  archive?: string;
  taskId?: string;
  planId?: string;
  note?: string;
  draftKind?: string;
  draftContent?: string;
  priority?: string;
  sourceFile?: string;
  sourceContent?: string;
  originalText?: string;
  workLane?: "front_work" | "dev_ip" | "manual";
}

export interface Plan {
  id: string;
  taskId: string;
  sourceAbility: string;
  userRequest: string;
  understanding: string;
  objective: string;
  scope: string;
  outOfScope: string;
  steps: string[];
  targetFiles: string[];
  requiredTools: string[];
  risks: string[];
  confirmationQuestions: string[];
  expectedDeliverables: string[];
  rollbackPlan: string;
  riskLevel: RiskLevel;
  createdAt: string;
}

export interface ExecutionLog {
  id: string;
  taskId: string;
  ability: string;
  stepName: string;
  action: string;
  status: string;
  startedAt: string;
  endedAt?: string;
  summary: string;
  filesTouched: string[];
  errorMessage?: string;
}

export interface Validation {
  id: string;
  taskId: string;
  validationType: string;
  result: string;
  summary: string;
  evidence: string[];
  screenshots: string[];
  failedItems: string[];
  nextSuggestion: string;
}

export interface Receipt {
  id: string;
  taskId: string;
  title: string;
  source: string;
  type: string;
  status: string;
  createdAt: string;
  summary: string;
  whatChanged: string[];
  changedFiles: string[];
  validationSummary: string;
  nextAction: string;
}

export interface RecentAccess {
  id: string;
  title: string;
  source: string;
  type: string;
  status: string;
  createdAt: string;
  summary: string;
  path?: string;
  query?: string;
  candidates?: Array<{
    path: string;
    title: string;
    folder: string;
    extension: string;
    score: number;
  }>;
}

export interface ExecutionQueueItem {
  id: string;
  taskId: string;
  planId?: string;
  approvalId: string;
  title: string;
  targetAbility: string;
  cardType?: "codex_execution" | "openclaw_plan" | "qclaw_archive";
  status: string;
  executionMode: string;
  riskLevel: RiskLevel;
  createdAt: string;
  updatedAt?: string;
  cardPath: string;
  ledgerCardPath: string;
  resultSummary?: string;
  validationResult?: string;
  changedFiles?: string[];
  nextAction?: string;
  summary: string;
}

export interface CommandCenterState {
  schemaVersion: number;
  updatedAt: string;
  strategyReminder: string;
  abilityStatus: string;
  today: CommandItemRecord[];
  workspaceItems?: CommandItemRecord[];
  approvals: CommandItemRecord[];
  receipts: Receipt[];
  plans: Plan[];
  executionLogs: ExecutionLog[];
  validations: Validation[];
  executionQueue: ExecutionQueueItem[];
  recentAccess?: RecentAccess[];
  workDrafts?: CommandItemRecord[];
  workLogs?: CommandItemRecord[];
}
