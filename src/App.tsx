import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Menu, MessagesSquare, PanelRightClose, PanelRightOpen, Pin, Search, Send, Sparkles, Upload, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { Capability, CommandCenterState, CommandItemRecord, ExecutionLog, LocalAction, Receipt, RecentAccess, RiskLevel } from "@/data/types";

type DetailRecord =
  | ({ kind: "today" | "approval" | "draft" | "log" } & CommandItemRecord)
  | ({ kind: "receipt" } & Receipt)
  | ({ kind: "recent" } & RecentAccess)
  | null;

type LocalFilePreview = {
  title: string;
  path: string;
  content: string;
} | null;

type LocalFileCandidate = {
  path: string;
  title: string;
  folder: string;
  extension: string;
  score: number;
};

type LocalFileSearch = {
  query: string;
  terms: string[];
  candidates: LocalFileCandidate[];
} | null;

type LocalCommandItem = {
  id: string;
  group: string;
  label: string;
  description: string;
  run: () => void | Promise<void>;
};

type SidebarTab = "status" | "work" | "recent" | "draft" | "log" | "approval";

type MainlineProgress = {
  title: string;
  subtitle: string;
  status: string;
  stageIndex: number;
  isTerminal: boolean;
  isFailed: boolean;
};

const statusLabels: Record<string, string> = {
  draft: "草稿",
  understood: "已理解",
  plan_pending: "待确认计划",
  approved: "已批准",
  running: "执行中",
  validation_pending: "待验收",
  done: "已完成",
  archived: "已归档",
  blocked: "已阻塞",
  failed: "失败",
  idle: "等待",
  partial: "部分完成",
  queued: "已排队",
  executor_confirmed: "可交执行器",
  postponed: "已暂缓",
  rejected: "已拒绝"
};

const riskLabels: Record<RiskLevel, string> = {
  low: "低",
  medium: "中",
  high: "高"
};

const capabilityStatusLabels: Record<string, string> = {
  normal: "正常",
  idle: "空闲",
  synced: "已同步",
  available: "可用"
};

const cardTypeLabels: Record<string, string> = {
  codex_execution: "Codex 本地执行卡",
  openclaw_plan: "OpenClaw 拆解计划卡",
  qclaw_archive: "QClaw 归档台账卡"
};

const defaultState: CommandCenterState = {
  schemaVersion: 1,
  updatedAt: new Date().toISOString(),
  strategyReminder: "先登记，再确认；先留痕，再执行。Demo 模式不会调用真实 Agent。",
  abilityStatus: "Demo 模式｜真实执行关闭｜本地示例数据",
  today: [],
  approvals: [],
  receipts: [],
  plans: [],
  executionLogs: [],
  validations: [],
  executionQueue: []
};

function sourceLabel(item: CommandItemRecord | Receipt | RecentAccess) {
  return "sourceAbility" in item ? item.sourceAbility || item.source || "Manual" : item.source;
}

function riskVariant(risk?: RiskLevel) {
  if (risk === "high") return "warning";
  if (risk === "medium") return "outline";
  return "success";
}

function statusText(status: string) {
  return statusLabels[status] || status;
}

function timeValue(value?: string) {
  const parsed = value ? new Date(value).getTime() : 0;
  return Number.isFinite(parsed) ? parsed : 0;
}

function latestLog(logs: ExecutionLog[]) {
  const active = logs.find((item) => item.status === "running");
  if (active) return active;
  return logs
    .slice()
    .sort((a, b) => Math.max(timeValue(b.endedAt), timeValue(b.startedAt)) - Math.max(timeValue(a.endedAt), timeValue(a.startedAt)))[0];
}

function shortLine(value: string, limit = 78) {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > limit ? `${text.slice(0, limit)}...` : text;
}

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result || "");
      resolve(value.includes(",") ? value.split(",")[1] : value);
    };
    reader.onerror = () => reject(reader.error || new Error("file read failed"));
    reader.readAsDataURL(file);
  });
}

function buildMainlineProgress(logs: ExecutionLog[], receipts: Receipt[]): MainlineProgress {
  const log = latestLog(logs.filter((item) => item.stepName !== "任务登记"));
  if (!log) {
    return {
      title: "等待任务发起",
      subtitle: "底部输入栏发起任务后，这里显示运行进度。",
      status: "idle",
      stageIndex: 0,
      isTerminal: false,
      isFailed: false
    };
  }
  const receipt = receipts.find((item) => item.taskId === log.taskId);
  const title = receipt?.title?.replace(/^待完善：\s*/, "") || log.stepName || "当前任务";
  const isFailed = log.status === "failed" || log.status === "blocked";
  const isTerminal = ["done", "failed", "blocked", "validation_pending"].includes(log.status);
  const stageIndex = isTerminal ? 3 : log.status === "running" ? 1 : log.status === "draft" ? 2 : 2;
  return {
    title,
    subtitle: shortLine(log.status === "running" ? log.summary || "Demo 任务正在记录中，完成后回写。" : log.summary || receipt?.validationSummary || "最近任务已回写。"),
    status: log.status,
    stageIndex,
    isTerminal,
    isFailed
  };
}

function hasRunningState(state: CommandCenterState) {
  return (state.executionLogs || []).some((item) => item.status === "running")
    || (state.receipts || []).some((item) => /调用状态：运行中/.test(item.summary || ""));
}

function refreshDetailFromState(detail: DetailRecord, state: CommandCenterState): DetailRecord {
  if (!detail) return detail;
  if (detail.kind === "receipt") {
    const match = state.receipts.find((item) => item.id === detail.id || item.taskId === detail.taskId);
    return match ? { ...match, kind: "receipt" } : detail;
  }
  if (detail.kind === "draft") {
    const match = (state.workDrafts || []).find((item) => item.id === detail.id || item.taskId === detail.taskId);
    return match ? { ...match, kind: "draft" } : detail;
  }
  if (detail.kind === "log") {
    const match = (state.workLogs || []).find((item) => item.id === detail.id || item.taskId === detail.taskId);
    return match ? { ...match, kind: "log" } : detail;
  }
  if (detail.kind === "today") {
    const match = (state.today || []).find((item) => item.id === detail.id || item.taskId === detail.taskId);
    return match ? { ...match, kind: "today" } : detail;
  }
  if (detail.kind === "approval") {
    const match = (state.approvals || []).find((item) => item.id === detail.id || item.taskId === detail.taskId);
    return match ? { ...match, kind: "approval" } : detail;
  }
  if (detail.kind === "recent") {
    const match = (state.recentAccess || []).find((item) => item.id === detail.id);
    return match ? { ...match, kind: "recent" } : detail;
  }
  return detail;
}

function queueCardTypeLabel(queueItem?: { cardType?: string; targetAbility?: string }) {
  if (!queueItem) return "通用任务卡";
  if (queueItem.cardType && cardTypeLabels[queueItem.cardType]) return cardTypeLabels[queueItem.cardType];
  if (queueItem.targetAbility === "OpenClaw") return cardTypeLabels.openclaw_plan;
  if (queueItem.targetAbility === "QClaw") return cardTypeLabels.qclaw_archive;
  if (queueItem.targetAbility === "Codex") return cardTypeLabels.codex_execution;
  return "通用任务卡";
}

function formatClock(date: Date) {
  return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
}

function formatDate(date: Date) {
  return date.toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric" });
}

function weekday(date: Date) {
  return date.toLocaleDateString("zh-CN", { weekday: "long" });
}

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options?.headers || {})
    }
  });
  if (!response.ok) {
    throw new Error(await response.text());
  }
  return response.json() as Promise<T>;
}

function App() {
  const [now, setNow] = useState(() => new Date());
  const [state, setState] = useState<CommandCenterState>(defaultState);
  const [capabilities, setCapabilities] = useState<Capability[]>([]);
  const [localActions, setLocalActions] = useState<LocalAction[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [detail, setDetail] = useState<DetailRecord>(null);
  const [localFilePreview, setLocalFilePreview] = useState<LocalFilePreview>(null);
  const [localFileSearch, setLocalFileSearch] = useState<LocalFileSearch>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>("work");
  const [commandOpen, setCommandOpen] = useState(false);
  const [input, setInput] = useState("");
  const [mentionOpen, setMentionOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [resultSummary, setResultSummary] = useState("");
  const [validationSummary, setValidationSummary] = useState("");
  const [taskCardPreview, setTaskCardPreview] = useState("");
  const [toast, setToast] = useState("");
  const statePollInFlightRef = useRef(false);
  const fastPollUntilRef = useRef(0);
  const stateRef = useRef<CommandCenterState>(defaultState);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    Promise.all([
      fetchJson<CommandCenterState>("/api/state").catch(() => fetchJson<CommandCenterState>("/data/command-center-state.json")),
      fetchJson<{ capabilities: Capability[] }>("/api/capabilities").catch(() => fetchJson<{ capabilities: Capability[] }>("/data/capabilities.json")),
      fetchJson<{ actions: LocalAction[] }>("/api/local-actions").catch(() => fetchJson<{ actions: LocalAction[] }>("/data/local-actions.json"))
    ])
      .then(([nextState, capabilityRegistry, actionRegistry]) => {
        setState(nextState);
        setCapabilities(capabilityRegistry.capabilities || []);
        setLocalActions(actionRegistry.actions || []);
        setHydrated(true);
      })
      .catch(() => {
        setState(defaultState);
        setHydrated(true);
      });
  }, []);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  async function pollStateNow() {
    if (statePollInFlightRef.current) return;
    statePollInFlightRef.current = true;
    try {
      const nextState = await fetchJson<CommandCenterState>(`/api/state?ts=${Date.now()}`, {
        cache: "no-store"
      });
      setState(nextState);
    } catch {
      // Keep the last good state; the manual sync button remains available.
    } finally {
      statePollInFlightRef.current = false;
    }
  }

  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setInterval(() => {
      const shouldFastPoll = hasRunningState(stateRef.current) || Date.now() < fastPollUntilRef.current;
      if (shouldFastPoll || Date.now() % 4000 < 1500) void pollStateNow();
    }, 1500);
    const onFocus = () => {
      void pollStateNow();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    void pollStateNow();
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [hydrated]);

  useEffect(() => {
    setDetail((current) => refreshDetailFromState(current, state));
  }, [state]);

  async function runLocalAction(action: LocalAction) {
    try {
      if (action.actionType === "open_url" && action.payload.url) {
        window.open(action.payload.url, "_blank", "noopener,noreferrer");
        setToast(`已调取：${action.label}`);
      }
      if (action.actionType === "sync_state") {
        await syncLocalState();
        setToast("本地台账已同步。");
      }
      if (action.actionType === "read_local_file" && action.payload.path) {
        const result = await fetchJson<LocalFilePreview>("/api/local-file", {
          method: "POST",
          body: JSON.stringify({ path: action.payload.path })
        });
        setLocalFilePreview(result);
        setToast(`已读取：${action.label}`);
      }
      if (action.actionType === "view_current_task_card") {
        const item = state.executionQueue[0];
        if (!item) {
          setToast("当前没有执行队列任务卡。");
        } else {
          const result = await fetchJson<{ title: string; cardPath: string; content: string }>("/api/task-card", {
            method: "POST",
            body: JSON.stringify({ id: item.id })
          });
          setLocalFilePreview({ title: result.title, path: result.cardPath, content: result.content });
          setToast("当前任务卡已读取。");
        }
      }
      if (action.actionType === "focus_approval") {
        const item = state.approvals[0];
        if (item) {
          setDetail({ ...item, kind: "approval" });
          setToast("已打开待确认详情。");
        } else {
          setToast("当前没有待确认事项。");
        }
      }
      setCommandOpen(false);
    } catch (error) {
      setToast(`本地调取失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  function openToolStatus() {
    setSidebarTab("status");
    setSidebarOpen(true);
  }

  const commandItems = useMemo(() => {
    const localActionItems: LocalCommandItem[] = localActions.map((action) => ({
      id: action.id,
      group: action.group,
      label: action.label,
      description: action.description,
      run: () => runLocalAction(action)
    }));
    const abilityItems: LocalCommandItem[] = capabilities.map((ability) => ({
      id: ability.id,
      group: "底层能力",
      label: `${ability.name}｜${ability.role}`,
      description: ability.routes.slice(0, 3).join(" / "),
      run: () => {
        if (ability.id === "gpt") {
          window.open("https://chatgpt.com/", "_blank", "noopener,noreferrer");
        } else {
          setToast(`${ability.name} 已作为底层能力注册，第一版不直接启动执行。`);
        }
        setCommandOpen(false);
      }
    }));
    const receiptItems: LocalCommandItem[] = state.receipts.map((receipt) => ({
      id: receipt.id,
      group: "回执归档",
      label: `回执｜${receipt.title}`,
      description: receipt.summary,
      run: () => {
        setDetail({ ...receipt, kind: "receipt" });
        setCommandOpen(false);
      }
    }));
    const todayItems: LocalCommandItem[] = state.today.map((item) => ({
      id: item.id,
      group: "今天要做",
      label: `事项｜${item.title}`,
      description: item.summary || "",
      run: () => {
        setDetail({ ...item, kind: "today" });
        setCommandOpen(false);
      }
    }));
    const queueItems: LocalCommandItem[] = (state.executionQueue || []).map((item) => ({
      id: item.id,
      group: "任务卡",
      label: `任务卡｜${item.title}`,
      description: item.summary,
      run: () => {
        const match = state.today.find((today) => today.taskId === item.taskId)
          || state.approvals.find((approval) => approval.taskId === item.taskId);
        if (match) setDetail({ ...match, kind: match.sourceAbility ? "approval" : "today" });
        setCommandOpen(false);
      }
    }));
    return [...localActionItems, ...abilityItems, ...todayItems, ...receiptItems, ...queueItems];
  }, [capabilities, localActions, state.approvals, state.executionQueue, state.receipts, state.today]);

  const commandGroups = useMemo(() => {
    return commandItems.reduce<Record<string, LocalCommandItem[]>>((groups, item) => {
      groups[item.group] = [...(groups[item.group] || []), item];
      return groups;
    }, {});
  }, [commandItems]);

  function isGptShortcut(value: string) {
    return /(开\s*gpt|gpt|问一下|文案|咨询)/i.test(value);
  }

  function isLocalFileOpenIntent(value: string) {
    return /(打开|查找|搜索|找|查看|看一下).*(本地|电脑|文件|表|资料)|((本地|电脑|文件).*(打开|查找|搜索|找|查看))/.test(value);
  }

  async function reloadState() {
    const nextState = await fetchJson<CommandCenterState>("/api/state").catch(() => state);
    setState(nextState);
  }

  async function syncLocalState() {
    type SyncResult = { state: CommandCenterState; scan?: { refreshed?: boolean; reason?: string } };
    const result = await fetchJson<SyncResult>("/api/sync", {
      method: "POST"
    }).catch(async (): Promise<SyncResult> => ({ state: await fetchJson<CommandCenterState>("/api/state") }));
    setState(result.state);
    setToast(result.scan?.refreshed ? "已扫描并同步今天工作。" : "已同步今天工作。");
  }

  async function searchLocalFiles(value: string) {
    try {
      const result = await fetchJson<Exclude<LocalFileSearch, null>>("/api/local-file-search", {
        method: "POST",
        body: JSON.stringify({ query: value })
      });
      setLocalFileSearch(result);
      setToast(result.candidates.length ? `找到 ${result.candidates.length} 个候选文件，请确认后打开。` : "没有找到匹配的本地文件。");
      setInput("");
      await reloadState();
    } catch (error) {
      setToast(`本地文件搜索失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function openLocalCandidate(candidate: LocalFileCandidate) {
    try {
      await fetchJson<{ ok: boolean; title: string; path: string }>("/api/open-local-file", {
        method: "POST",
        body: JSON.stringify({ path: candidate.path })
      });
      setToast(`已打开：${candidate.title}`);
      setLocalFileSearch(null);
    } catch (error) {
      setToast(`打开失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function uploadLocalFile(file: File) {
    if (file.size > 10 * 1024 * 1024) {
      setToast("单个文件最多 10MB。");
      return;
    }
    try {
      setToast("正在上传本地文件……");
      const contentBase64 = await fileToBase64(file);
      const result = await fetchJson<{
        ok: boolean;
        uploadPath: string;
        receipt: Receipt;
        draft: CommandItemRecord;
        state: CommandCenterState;
      }>("/api/local-file-upload", {
        method: "POST",
        body: JSON.stringify({
          name: file.name,
          type: file.type,
          size: file.size,
          contentBase64
        })
      });
      fastPollUntilRef.current = Date.now() + 30000;
      setState(result.state);
      setSidebarTab("draft");
      setSidebarOpen(true);
      setDetail({ ...result.draft, kind: "draft" });
      setToast("文件已上传为待处理草稿。");
    } catch (error) {
      setToast(`上传失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function openRecentAccess(item: RecentAccess) {
    if (item.type === "file_search" && item.candidates?.length) {
      setLocalFileSearch({ query: item.query || item.title, terms: [], candidates: item.candidates });
      return;
    }
    if (item.type === "file_search") {
      await searchLocalFiles(item.query || item.title.replace(/^搜索：/, ""));
      return;
    }
    if (item.path) {
      await openLocalCandidate({
        path: item.path,
        title: item.title,
        folder: item.path.split("/").slice(0, -1).join("/"),
        extension: item.path.split(".").pop()?.toUpperCase() || "FILE",
        score: 0
      });
      return;
    }
    setDetail({ ...item, kind: "recent" });
  }

  async function copyText(text: string, label = "内容") {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setToast(`${label}已复制。`);
        return true;
      }
    } catch {
      // Fall through to the textarea fallback below.
    }
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "true");
      textarea.style.position = "fixed";
      textarea.style.left = "-9999px";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      setToast(ok ? `${label}已复制。` : `复制失败，请在详情中手动复制。`);
      return ok;
    } catch {
      setToast(`复制失败，请在详情中手动复制。`);
      return false;
    }
  }

  async function pinToToday(item: { id?: string; title: string; taskId?: string; source?: string; sourceAbility?: string; status?: string; riskLevel?: RiskLevel; summary?: string; archive?: string; sourceFile?: string; path?: string; query?: string; priority?: string; originalText?: string; workLane?: string }) {
    try {
      const result = await fetchJson<{ state: CommandCenterState }>("/api/home-pin", {
        method: "POST",
        body: JSON.stringify({
          item: {
            ...item,
            id: item.id || `manual-pin-${Date.now()}`,
            summary: item.summary || item.query || item.path || ""
          }
        })
      });
      setState(result.state);
      setDetail(null);
      setToast("已显示到主页今天要做。");
    } catch (error) {
      setToast(`固定失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function unpinFromToday(item: CommandItemRecord) {
    try {
      const result = await fetchJson<{ state: CommandCenterState }>("/api/home-unpin", {
        method: "POST",
        body: JSON.stringify({ id: item.id })
      });
      setState(result.state);
      setToast("已从主页移除，源文件未删除。");
    } catch (error) {
      setToast(`移除主页失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function deleteRecentAccess(item: RecentAccess) {
    try {
      const result = await fetchJson<{ state: CommandCenterState }>("/api/recent-access/delete", {
        method: "POST",
        body: JSON.stringify({ id: item.id })
      });
      setState(result.state);
      setToast("已从最近调取移除。");
    } catch (error) {
      setToast(`删除调取记录失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function hideWorkDraft(item: CommandItemRecord) {
    try {
      const result = await fetchJson<{ state: CommandCenterState }>("/api/work-draft/hide", {
        method: "POST",
        body: JSON.stringify({ id: item.id, title: item.title })
      });
      setState(result.state);
      setToast("已从工作草稿移除。");
    } catch (error) {
      setToast(`移除草稿失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function confirmWorkDraft(item: CommandItemRecord) {
    try {
      const result = await fetchJson<{ state: CommandCenterState; approval: CommandItemRecord }>("/api/work-draft/confirm", {
        method: "POST",
        body: JSON.stringify({ id: item.id })
      });
      setState(result.state);
      setSidebarTab("approval");
      setSidebarOpen(true);
      setDetail({ ...result.approval, kind: "approval" });
      setToast("草稿已确认进入待确认工单。");
    } catch (error) {
      setToast(`草稿转工单失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function hideWorkLog(item: CommandItemRecord) {
    try {
      const result = await fetchJson<{ state: CommandCenterState }>("/api/work-log/hide", {
        method: "POST",
        body: JSON.stringify({ id: item.id, title: item.title })
      });
      setState(result.state);
      setToast("已从工作日志移除。");
    } catch (error) {
      setToast(`移除日志失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  function handleInputChange(value: string) {
    setInput(value);
    setMentionOpen(/(^|\s)@\w*$/i.test(value));
  }

  function selectMentionTool(tool: "openclaw" | "codex") {
    setInput((value) => {
      if (/(^|\s)@\w*$/i.test(value)) return value.replace(/(^|\s)@\w*$/i, `$1@${tool} `);
      return `${value}${value.endsWith(" ") || !value ? "" : " "}@${tool} `;
    });
    setMentionOpen(false);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  async function submitInput() {
    const value = input.trim();
    if (!value) {
      inputRef.current?.focus();
      setToast("先输入要新建的任务、资料或指令。");
      return;
    }
    if (isGptShortcut(value)) {
      window.open("https://chatgpt.com/", "_blank", "noopener,noreferrer");
      setToast("已打开 GPT 快捷入口。");
      setInput("");
      return;
    }
    if (isLocalFileOpenIntent(value)) {
      await searchLocalFiles(value);
      return;
    }

    try {
      const result = await fetchJson<{
        state: CommandCenterState;
        approval?: CommandItemRecord;
        promptDraft?: string;
        receipt?: Receipt;
        draft?: CommandItemRecord;
        localFileSearch?: Exclude<LocalFileSearch, null>;
      }>("/api/tasks", {
        method: "POST",
        body: JSON.stringify({ title: value })
      });
      fastPollUntilRef.current = Date.now() + 120000;
      setState(result.state);
      if (result.localFileSearch) {
        setLocalFileSearch(result.localFileSearch);
        setToast(result.localFileSearch.candidates.length ? `找到 ${result.localFileSearch.candidates.length} 个候选文件，请确认后打开。` : "没有找到匹配的本地文件。");
      } else if (result.promptDraft) {
        setLocalFilePreview({
          title: result.receipt?.title || "提示词草稿",
          path: "本地生成，未调用外部 AI",
          content: result.promptDraft
        });
        setToast("提示词草稿已生成。");
      } else if (result.draft) {
        setSidebarTab("draft");
        setSidebarOpen(true);
        setDetail({ ...result.draft, kind: "draft" });
        setToast(result.draft.summary || `${sourceLabel(result.draft)} 待完善草稿已登记，确认后再进入工单。`);
      } else {
        if (result.approval) {
          setDetail({ ...result.approval, kind: "approval" });
          setToast("已进入「待确认」，并打开详情。");
        } else if (result.receipt) {
          setDetail({ ...result.receipt, kind: "receipt" });
          setToast("已登记到本地台账，并打开回执详情。");
        } else {
          setToast("已登记到本地台账。");
        }
      }
      setInput("");
    } catch (error) {
      setToast(`登记失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function updateApproval(id: string, status: "approved" | "postponed") {
    try {
      const result = await fetchJson<{ state: CommandCenterState; queueItem?: unknown }>("/api/approvals", {
        method: "POST",
        body: JSON.stringify({ id, status })
      });
      setState(result.state);
      setToast(status === "approved" ? "已批准并生成任务卡，未自动执行。" : "已暂缓并落盘。");
    } catch (error) {
      setToast(`审批失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function updateQueueStatus(id: string, status: string) {
    try {
      const result = await fetchJson<{ state: CommandCenterState }>("/api/execution-queue/update", {
        method: "POST",
        body: JSON.stringify({
          id,
          status,
          resultSummary,
          validationResult: validationSummary
        })
      });
      setState(result.state);
      setToast(`执行队列已更新为：${statusText(status)}`);
      if (status === "done" || status === "blocked" || status === "failed") {
        setResultSummary("");
        setValidationSummary("");
      }
    } catch (error) {
      setToast(`回填失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function loadTaskCard(id: string) {
    try {
      const result = await fetchJson<{ content: string }>("/api/task-card", {
        method: "POST",
        body: JSON.stringify({ id })
      });
      setTaskCardPreview(result.content);
      setToast("任务卡已读取。");
    } catch (error) {
      setToast(`读取任务卡失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  const selectedTaskId = detail && "taskId" in detail ? detail.taskId : "";
  const selectedPlanId =
    detail && "planId" in detail && detail.planId
      ? detail.planId
      : detail?.id === "today-001"
        ? "plan-001"
        : detail?.id === "today-002"
          ? "plan-002"
          : "";
  const plan = state.plans.find((item) => item.taskId === selectedTaskId || item.id === selectedPlanId);
  const logs = state.executionLogs.filter((item) => item.taskId === selectedTaskId);
  const validation = state.validations.find((item) => item.taskId === selectedTaskId);
  const receipt = detail?.kind === "receipt" ? detail : state.receipts.find((item) => item.taskId === selectedTaskId);
  const queueItem = (state.executionQueue || []).find((item) => item.taskId === selectedTaskId);
  const todayToDo = (state.today || []).slice(0, 3);
  const workspaceItems = state.workspaceItems || [];
  const recentAccess = state.recentAccess || [];
  const workDrafts = state.workDrafts || [];
  const workLogs = state.workLogs || [];
  const pendingApprovals = state.approvals.filter((item) => !["approved", "postponed", "rejected"].includes(item.status));
  const mainlineProgress = useMemo(() => buildMainlineProgress(state.executionLogs || [], state.receipts || []), [state.executionLogs, state.receipts]);

  async function viewSourceDocument(item: CommandItemRecord) {
    const sourcePath = item.sourceFile || item.archive;
    if (!sourcePath) {
      setToast("这条工作没有登记原文路径。");
      return;
    }
    try {
      const result = await fetchJson<LocalFilePreview>("/api/source-document", {
        method: "POST",
        body: JSON.stringify({ path: sourcePath })
      });
      setLocalFilePreview(result);
      setToast("原文档已打开为只读预览。");
    } catch (error) {
      setToast(`读取原文失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function rewriteTodayItem(item: CommandItemRecord) {
    const title = window.prompt("整理后的标题", item.title || "");
    if (title === null) return;
    const summary = window.prompt("整理后的摘要", item.summary || "");
    if (summary === null) return;
    const priority = window.prompt("轻重缓急：特别急 / 紧急 / 重要 / 普通 / 暂存", item.priority || "普通");
    if (priority === null) return;
    try {
      const result = await fetchJson<{ state: CommandCenterState }>("/api/today-item/update", {
        method: "POST",
        body: JSON.stringify({ id: item.id, patch: { title, summary, priority } })
      });
      setState(result.state);
      setToast("今天要做已整理。");
    } catch (error) {
      setToast(`整理失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function hideTodayItem(item: CommandItemRecord) {
    if (!window.confirm("确认标记完成并从今天要做移除？不会删除源文件。")) return;
    try {
      const result = await fetchJson<{ state: CommandCenterState }>("/api/today-item/hide", {
        method: "POST",
        body: JSON.stringify({
          id: item.id,
          title: item.title,
          sourceFile: item.sourceFile,
          reason: "completed"
        })
      });
      setState(result.state);
      setDetail(null);
      setToast("已从今天要做移除，源文件未删除。");
    } catch (error) {
      setToast(`移除失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function removeWorkspaceItem(item: CommandItemRecord) {
    try {
      const result = await fetchJson<{ state: CommandCenterState }>("/api/scan-item/hide", {
        method: "POST",
        body: JSON.stringify({
          id: item.id,
          title: item.title,
          sourceFile: item.sourceFile,
          reason: "sidebar_removed"
        })
      });
      setState(result.state);
      setToast("已从目标边栏移除，源文件未删除。");
    } catch (error) {
      setToast(`移除失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  async function dispatchWorkflow(item: CommandItemRecord, mode: "openclaw" | "codex" | "openclaw_codex" | "gpt") {
    const gptTab = mode === "gpt" ? window.open("about:blank", "_blank", "noopener,noreferrer") : null;
    try {
      const result = await fetchJson<{
        state: CommandCenterState;
        prompt?: string;
        mode: string;
        approval?: CommandItemRecord;
        receipt?: Receipt;
      }>("/api/workflow-dispatch", {
        method: "POST",
        body: JSON.stringify({ item, mode })
      });
      if (result.prompt) {
        const copied = await copyText(result.prompt, "GPT 方案提示");
        setLocalFilePreview({
          title: `GPT 完善方案：${item.title}`,
          path: copied ? "已复制到剪贴板，可直接粘贴到 GPT" : "复制失败，可在这里手动复制到 GPT",
          content: result.prompt
        });
        if (gptTab) {
          gptTab.location.href = "https://chatgpt.com/";
        } else {
          window.open("https://chatgpt.com/", "_blank", "noopener,noreferrer");
        }
      }
      setState(result.state);
      if (mode !== "gpt" && result.approval) {
        setDetail({ ...result.approval, kind: "approval" });
      }
      if (mode === "gpt") {
        setToast("GPT 方案提示已生成，已尝试复制并打开 GPT。");
      } else {
        setToast("已生成本地工作流记录，并打开新记录详情；未自动调用真实执行器。");
      }
    } catch (error) {
      if (gptTab) gptTab.close();
      setToast(`发起工作流失败：${error instanceof Error ? error.message : "未知错误"}`);
    }
  }

  return (
    <main className="command-shell min-h-screen bg-[hsl(var(--canvas))] text-foreground">
      <button className="side-trigger" type="button" aria-label="隐藏边栏" onClick={() => setSidebarOpen((open) => !open)}>
        <Menu className="h-5 w-5" />
      </button>
      <div className="mx-auto flex min-h-[calc(100vh-3.5rem)] w-[84.5vw] max-w-[1512px] items-stretch gap-5 py-7">
        <div className="flex min-h-[calc(100vh-3.5rem)] min-w-0 flex-1 flex-col">
        {!hydrated ? <p className="mb-3 text-xs text-stone-600">正在读取本地监督台数据……</p> : null}
        <section className="grid gap-6 md:grid-cols-[1.12fr_0.88fr]">
          <Card className="hero-card">
            <CardHeader className="p-4">
              <div className="flex items-start gap-4">
                <div className="logo-mark">
                  <span className="logo-letter">ACC</span>
                </div>
                <div className="min-w-0">
                  <CardTitle className="brand-title">作战指挥中心</CardTitle>
                  <p className="mt-3 text-sm text-stone-700">{weekday(now)} / {formatDate(now)} / {formatClock(now)}</p>
                  <p className="brand-subtitle">Local-first agent supervision</p>
                </div>
              </div>
            </CardHeader>
          </Card>

          <Card className="quote-card">
            <CardHeader className="p-4 pb-2">
              <CardTitle className="section-title">战略提醒</CardTitle>
            </CardHeader>
            <CardContent className="px-4 pb-4">
              <p className="quote-text">
                {state.strategyReminder}
              </p>
            </CardContent>
          </Card>
        </section>

        <section className="work-surface mt-4">
          <SectionHeader icon={<span className="text-lg text-orange-500">✦</span>} title="今天要做" count={todayToDo.length} />
          <div className="mt-4 grid gap-3">
            {todayToDo.length ? todayToDo.map((item) => (
              <div key={item.id} className="item-row gap-2">
                <button className="min-w-0 flex-1 text-left" onClick={() => setDetail({ ...item, kind: "today" })}>
                  <span className="block truncate font-medium">{item.title}</span>
                  <span className="block truncate text-xs text-muted-foreground">{item.summary || "来自主页固定项。"}</span>
                </button>
                <Badge variant="outline">Codex</Badge>
                <Badge>待确认计划</Badge>
                <Button size="sm" variant="ghost" onClick={() => dispatchWorkflow(item, "gpt")}>GPT</Button>
                <Button size="sm" variant="outline" onClick={() => setDetail({ ...item, kind: "today" })}>
                  <PanelRightOpen className="h-4 w-4" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => unpinFromToday(item)}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )) : (
              <div className="item-row text-sm text-muted-foreground">主页今天要做为空。打开右侧工作边栏，把重要事项点亮到主页。</div>
            )}
          </div>
          <div className="work-ornament">
            <div className="mainline-copy">
              <span className="mainline-ring" />
              <div>
                <h3>今日主线</h3>
                <p>只看关键项，其他事项<br />进入二层处理。</p>
              </div>
            </div>
            <TaskProgressRail progress={mainlineProgress} />
            <div className="mainline-stats">
              <h3>当前节奏</h3>
              <p><span>主线任务</span><strong>2</strong></p>
              <p><span>待拍板</span><strong>1</strong></p>
              <p><span>最新回执</span><strong>2</strong></p>
            </div>
          </div>
        </section>

        <div className="command-bar-wrap relative z-40 mt-auto pt-6">
          {toast ? <p className="mb-2 text-xs text-stone-600">{toast}</p> : null}
          <div className="command-bar flex flex-col gap-2 lg:flex-row">
            <div className="relative min-w-0 flex-1">
              <Input
                ref={inputRef}
                value={input}
                onChange={(event) => handleInputChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setMentionOpen(false);
                  if (event.key === "Enter") {
                    event.preventDefault();
                    setMentionOpen(false);
                    void submitInput();
                  }
                }}
                placeholder="输入任务、查资料、开 GPT、看回执……"
                className="border-0 shadow-none focus-visible:ring-0"
              />
              {mentionOpen ? (
                <div className="absolute bottom-12 left-0 z-50 w-64 rounded-lg border border-stone-200 bg-card p-2 shadow-soft">
                  <button type="button" className="mention-option" onClick={() => selectMentionTool("openclaw")}>
                    <span className="font-semibold">OpenClaw</span>
                    <span className="text-xs text-muted-foreground">拆解、规划、判断下一步</span>
                  </button>
                  <button type="button" className="mention-option" onClick={() => selectMentionTool("codex")}>
                    <span className="font-semibold">Codex</span>
                    <span className="text-xs text-muted-foreground">本地执行、代码、任务卡</span>
                  </button>
                </div>
              ) : null}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (file) void uploadLocalFile(file);
              }}
            />
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <Button variant="outline" onClick={() => setCommandOpen(true)}>
                <Search className="h-4 w-4" />
                查资料
              </Button>
              <Button variant="outline" onClick={() => fileInputRef.current?.click()}>
                <Upload className="h-4 w-4" />
                上传
              </Button>
              <Button variant="outline" onClick={() => window.open("https://chatgpt.com/", "_blank", "noopener,noreferrer")}>
                <MessagesSquare className="h-4 w-4" />
                开 GPT
              </Button>
              <Button onClick={submitInput}>
                <Send className="h-4 w-4" />
                新建
              </Button>
            </div>
            <div className="grid grid-cols-[1fr_auto] gap-2 lg:ml-auto lg:flex lg:items-center">
              <button
                type="button"
                className="status-pill"
                aria-label="能力状态"
                title={state.abilityStatus}
                onClick={openToolStatus}
              >
                <span className="status-dot" />
              </button>
              <Button className="control-icon-button" size="icon" variant="outline" title="工作边栏" onClick={() => setSidebarOpen((open) => !open)}>
                {sidebarOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>
        </div>

        {sidebarOpen ? (
          <aside className="hidden h-[calc(100vh-3.5rem)] w-[390px] shrink-0 flex-col overflow-hidden rounded-lg border border-stone-200 bg-card shadow-soft xl:flex">
            <div className="flex items-center justify-between border-b border-stone-200 p-3">
              <div>
                <h2 className="text-sm font-semibold">工作边栏合集</h2>
                <p className="text-xs text-muted-foreground">全量列表在这里，主页只放你点亮的事项。</p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setSidebarOpen(false)}>
                <PanelRightClose className="h-4 w-4" />
              </Button>
            </div>
            <div className="grid grid-cols-6 gap-1 border-b border-stone-200 p-2">
              <SidebarTabButton active={sidebarTab === "status"} label="状态" onClick={() => setSidebarTab("status")} />
              <SidebarTabButton active={sidebarTab === "work"} label={`目标 ${workspaceItems.length}`} onClick={() => setSidebarTab("work")} />
              <SidebarTabButton active={sidebarTab === "recent"} label={`调取 ${recentAccess.length}`} onClick={() => setSidebarTab("recent")} />
              <SidebarTabButton active={sidebarTab === "draft"} label={`草稿 ${workDrafts.length}`} onClick={() => setSidebarTab("draft")} />
              <SidebarTabButton active={sidebarTab === "log"} label={`日志 ${workLogs.length}`} onClick={() => setSidebarTab("log")} />
              <SidebarTabButton active={sidebarTab === "approval"} label={`确认 ${pendingApprovals.length}`} onClick={() => setSidebarTab("approval")} />
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-3">
              {sidebarTab === "status" ? (
                <SidebarStatusList abilities={capabilities} summary={state.abilityStatus} onSync={syncLocalState} />
              ) : null}
              {sidebarTab === "work" ? (
                <SidebarWorkList
                  items={workspaceItems}
                  onOpen={(item) => setDetail({ ...item, kind: "today" })}
                  onPin={pinToToday}
                  onPreview={viewSourceDocument}
                  onRemove={removeWorkspaceItem}
                />
              ) : null}
              {sidebarTab === "recent" ? (
                <SidebarRecentList
                  items={recentAccess}
                  onOpen={(item) => setDetail({ ...item, kind: "recent" })}
                  onContinue={openRecentAccess}
                  onPin={pinToToday}
                  onDelete={deleteRecentAccess}
                />
              ) : null}
              {sidebarTab === "draft" ? (
                <SidebarDraftList
                  items={workDrafts}
                  onOpen={(item) => setDetail({ ...item, kind: "draft" })}
                  onCopy={(item) => copyText(item.draftContent || item.summary || item.title, "草稿")}
                  onConfirm={confirmWorkDraft}
                  onPin={pinToToday}
                  onDelete={hideWorkDraft}
                />
              ) : null}
              {sidebarTab === "log" ? (
                <SidebarLogList
                  items={workLogs}
                  onOpen={(item) => setDetail({ ...item, kind: "log" })}
                  onPin={pinToToday}
                  onDelete={hideWorkLog}
                />
              ) : null}
              {sidebarTab === "approval" ? (
                <SidebarApprovalList
                  items={pendingApprovals}
                  onOpen={(item) => setDetail({ ...item, kind: "approval" })}
                  onApprove={(item) => updateApproval(item.id, "approved")}
                  onPostpone={(item) => updateApproval(item.id, "postponed")}
                />
              ) : null}
            </div>
          </aside>
        ) : null}
      </div>

      <Sheet open={Boolean(detail)} onOpenChange={(open) => {
        if (!open) {
          setDetail(null);
          setTaskCardPreview("");
        }
      }}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{detail ? detail.title : "详情"}</SheetTitle>
            <SheetDescription>任务理解、计划、审批、执行、验证和回执只展示可审查摘要。</SheetDescription>
          </SheetHeader>
          {detail ? (
            <div className="space-y-5">
              <AuditBlock title="基础信息" rows={[
                ["来源能力", sourceLabel(detail) || "Manual"],
                ["当前状态", statusText(detail.status)],
                ["风险等级", "riskLevel" in detail && detail.riskLevel ? riskLabels[detail.riskLevel] : "低"]
              ]} />
              <TextBlock title="任务理解摘要" text={"summary" in detail && detail.summary ? detail.summary : "暂无摘要。"} />
              {detail.kind === "today" ? (
                <section className="rounded-lg border bg-card p-4">
                  <h3 className="mb-3 text-sm font-semibold">工作流动作</h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Button size="sm" variant="outline" onClick={() => viewSourceDocument(detail)}>原文</Button>
                    <Button size="sm" variant="outline" onClick={() => rewriteTodayItem(detail)}>整理</Button>
                    <Button size="sm" variant="outline" onClick={() => dispatchWorkflow(detail, "gpt")}>GPT 完善</Button>
                    <Button size="sm" variant="outline" onClick={() => dispatchWorkflow(detail, "openclaw")}>OpenClaw</Button>
                    <Button size="sm" variant="secondary" onClick={() => dispatchWorkflow(detail, "codex")}>Codex</Button>
                    <Button size="sm" variant="secondary" onClick={() => dispatchWorkflow(detail, "openclaw_codex")}>拆解+执行</Button>
                    <Button size="sm" variant="ghost" onClick={() => pinToToday(detail)}>固定</Button>
                    <Button size="sm" variant="destructive" onClick={() => hideTodayItem(detail)}>完成/移除</Button>
                  </div>
                  <p className="mt-3 break-all text-xs text-muted-foreground">
                    {detail.sourceFile ? `原文：${detail.sourceFile}` : "暂无原文路径。"}
                  </p>
                </section>
              ) : null}
              {detail.kind === "draft" && detail.draftContent ? <TextBlock title="草稿正文" text={detail.draftContent} /> : null}
              {detail.kind === "draft" ? (
                <section className="rounded-lg border bg-card p-4">
                  <h3 className="mb-3 text-sm font-semibold">草稿处理</h3>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => confirmWorkDraft(detail)}>确认转工单</Button>
                    <Button size="sm" variant="destructive" onClick={() => hideWorkDraft(detail)}>移除草稿</Button>
                  </div>
                </section>
              ) : null}
              {plan ? <TextBlock title="Plan 执行计划" text={`${plan.objective}\n\n范围：${plan.scope}\n\n步骤：${plan.steps.join(" / ")}\n\n不做：${plan.outOfScope}\n\n回滚：${plan.rollbackPlan}`} /> : null}
              <TextBlock title="Approval 审批记录" text={"note" in detail && detail.note ? detail.note : "暂无审批备注。"} />
              <TextBlock title="Execution Log 执行日志" text={logs.length ? logs.map((item) => `${item.stepName}：${item.summary}`).join("\n") : "第一阶段未触发真实执行。"} />
              <TextBlock
                title="执行队列 / 任务卡"
                text={
                  queueItem
                    ? `${queueItem.summary}\n\n类型：${queueCardTypeLabel(queueItem)}\n状态：${statusText(queueItem.status)}\n本地任务卡：${queueItem.cardPath}\n台账镜像：${queueItem.ledgerCardPath}\n${queueItem.resultSummary ? `\n结果摘要：${queueItem.resultSummary}` : ""}`
                    : "尚未生成执行任务卡；批准后会进入本地待执行队列。"
                }
              />
              {queueItem ? (
                <section className="rounded-lg border bg-card p-4">
                  <h3 className="mb-3 text-sm font-semibold">人工执行回填</h3>
                  <div className="space-y-3">
                    <Button size="sm" variant="outline" onClick={() => loadTaskCard(queueItem.id)}>查看任务卡</Button>
                    {taskCardPreview ? (
                      <pre className="max-h-80 overflow-auto rounded-md border bg-stone-50 p-3 text-xs leading-5 text-stone-800">
                        <code>{taskCardPreview}</code>
                      </pre>
                    ) : null}
                    <textarea
                      value={resultSummary}
                      onChange={(event) => setResultSummary(event.target.value)}
                      className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                      placeholder="填写执行结果、阻塞原因或失败原因。不会触发真实执行。"
                    />
                    <textarea
                      value={validationSummary}
                      onChange={(event) => setValidationSummary(event.target.value)}
                      className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                      placeholder="填写验证结果或验收说明。"
                    />
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
                      <Button size="sm" variant="outline" onClick={() => updateQueueStatus(queueItem.id, "running")}>执行中</Button>
                      <Button size="sm" variant="outline" onClick={() => updateQueueStatus(queueItem.id, "executor_confirmed")}>确认交付</Button>
                      <Button size="sm" variant="outline" onClick={() => updateQueueStatus(queueItem.id, "validation_pending")}>待验收</Button>
                      <Button size="sm" variant="secondary" onClick={() => updateQueueStatus(queueItem.id, "done")}>完成</Button>
                      <Button size="sm" variant="ghost" onClick={() => updateQueueStatus(queueItem.id, "blocked")}>阻塞</Button>
                      <Button size="sm" variant="destructive" onClick={() => updateQueueStatus(queueItem.id, "failed")}>失败</Button>
                    </div>
                  </div>
                </section>
              ) : null}
              <TextBlock title="Validation 验证结果" text={validation ? `${validation.result}｜${validation.summary}\n${validation.nextSuggestion}` : "等待验证。"} />
              <TextBlock title="Receipt 最终回执" text={receipt ? `${receipt.summary}\n下一步：${receipt.nextAction}` : "暂无最终回执。"} />
              <TextBlock title="相关文件 / 归档" text={("archive" in detail && detail.archive) || plan?.targetFiles.join("\n") || "暂无。"} />
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <Sheet open={Boolean(localFilePreview)} onOpenChange={(open) => {
        if (!open) setLocalFilePreview(null);
      }}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{localFilePreview?.title || "本地资料"}</SheetTitle>
            <SheetDescription>{localFilePreview?.path || "只读预览，不会修改本地文件。"}</SheetDescription>
          </SheetHeader>
          {localFilePreview ? (
            <pre className="max-h-[calc(100vh-10rem)] overflow-auto rounded-md border bg-stone-50 p-3 text-xs leading-5 text-stone-800">
              <code>{localFilePreview.content}</code>
            </pre>
          ) : null}
        </SheetContent>
      </Sheet>

      <Sheet open={Boolean(localFileSearch)} onOpenChange={(open) => {
        if (!open) setLocalFileSearch(null);
      }}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>本地文件候选</SheetTitle>
            <SheetDescription>{localFileSearch?.query || "确认后再打开文件。"}</SheetDescription>
          </SheetHeader>
          {localFileSearch ? (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                匹配词：{localFileSearch.terms.length ? localFileSearch.terms.join(" / ") : "无"}
              </p>
              {localFileSearch.candidates.length ? (
                <div className="space-y-3">
                  {localFileSearch.candidates.map((candidate) => (
                    <section key={candidate.path} className="rounded-lg border bg-card p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold">{candidate.title}</h3>
                          <p className="mt-1 break-all text-xs leading-5 text-muted-foreground">{candidate.folder}</p>
                          <div className="mt-2 flex flex-wrap gap-2">
                            <Badge variant="outline">{candidate.extension || "FILE"}</Badge>
                            <Badge variant="secondary">匹配 {candidate.score}</Badge>
                          </div>
                        </div>
                        <Button size="sm" onClick={() => openLocalCandidate(candidate)}>打开</Button>
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">没有找到匹配文件。可以换一个文件名关键词再试。</p>
              )}
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      {commandOpen ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-stone-950/20 px-4 pt-24 backdrop-blur-sm" onMouseDown={() => setCommandOpen(false)}>
          <div className="w-full max-w-2xl overflow-hidden rounded-lg border bg-background shadow-2xl" onMouseDown={(event) => event.stopPropagation()}>
            <Command>
              <CommandInput placeholder="调取能力、回执、任务或资料入口……" />
              <CommandList>
                <CommandEmpty>没有匹配结果</CommandEmpty>
                {Object.entries(commandGroups).map(([group, items]) => (
                  <CommandGroup key={group} heading={group}>
                    {items.map((item) => (
                      <CommandItem key={item.id} value={`${item.label} ${item.description}`} onSelect={item.run}>
                        <Sparkles className="mr-2 h-4 w-4 text-stone-500" />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{item.label}</p>
                          <p className="truncate text-xs text-muted-foreground">{item.description}</p>
                        </div>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ))}
              </CommandList>
            </Command>
          </div>
        </div>
      ) : null}
    </main>
  );
}

function SectionHeader({ icon, title, count }: { icon: React.ReactNode; title: string; count: number }) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2 text-stone-900">
        {icon}
        <h2 className="text-lg font-semibold tracking-normal">{title}</h2>
      </div>
      <span className="text-xs text-muted-foreground">{count} 条</span>
    </div>
  );
}

function SidebarTabButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`rounded-md px-2 py-2 text-xs transition-colors ${active ? "bg-stone-900 text-stone-50" : "bg-stone-100 text-stone-700 hover:bg-stone-200"}`}
      onClick={onClick}
    >
      {label}
    </button>
  );
}

function SidebarStatusList({ abilities, summary, onSync }: { abilities: Capability[]; summary: string; onSync: () => void }) {
  return (
    <div className="space-y-3">
      <section className="rounded-lg border border-stone-200 bg-background p-3 shadow-sm">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold">工具状态</h3>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">{summary}</p>
          </div>
          <Button size="sm" variant="outline" onClick={onSync}>同步</Button>
        </div>
      </section>
      {abilities.map((ability) => (
        <section key={ability.id} className="rounded-lg border border-stone-200 bg-background p-3 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-600" />
                <h3 className="truncate text-sm font-semibold">{ability.name}</h3>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">{ability.role}</p>
            </div>
            <Badge variant={ability.status === "idle" ? "secondary" : "success"}>
              {capabilityStatusLabels[ability.status] || ability.status}
            </Badge>
          </div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {ability.routes.join(" / ")}
          </p>
          <p className="mt-3 rounded-md bg-stone-50 p-2 text-xs leading-5 text-stone-600">
            {ability.confirmationPolicy}
          </p>
        </section>
      ))}
    </div>
  );
}

function SidebarWorkList({
  items,
  onOpen,
  onPin,
  onPreview,
  onRemove
}: {
  items: CommandItemRecord[];
  onOpen: (item: CommandItemRecord) => void;
  onPin: (item: CommandItemRecord) => void;
  onPreview: (item: CommandItemRecord) => void;
  onRemove: (item: CommandItemRecord) => void;
}) {
  if (!items.length) return <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">暂无目标文档内容。</p>;
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <SidebarCard key={item.id} title={item.title} summary={item.summary || item.originalText || "目标文档事项。"} onOpen={() => onOpen(item)}>
          <Badge variant="outline">{sourceLabel(item)}</Badge>
          {item.priority ? <Badge variant="secondary">{item.priority}</Badge> : null}
          <Button size="sm" variant="secondary" onClick={(event) => {
            event.stopPropagation();
            onPin(item);
          }}>
            <Pin className="h-3.5 w-3.5" />
            主页显示
          </Button>
          <Button size="sm" variant="outline" onClick={(event) => {
            event.stopPropagation();
            onPreview(item);
          }}>原文</Button>
          <Button size="sm" variant="destructive" onClick={(event) => {
            event.stopPropagation();
            onRemove(item);
          }}>移除</Button>
        </SidebarCard>
      ))}
    </div>
  );
}

function SidebarRecentList({
  items,
  onOpen,
  onContinue,
  onPin,
  onDelete
}: {
  items: RecentAccess[];
  onOpen: (item: RecentAccess) => void;
  onContinue: (item: RecentAccess) => void;
  onPin: (item: RecentAccess) => void;
  onDelete: (item: RecentAccess) => void;
}) {
  if (!items.length) return <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">暂无最近调取。</p>;
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <SidebarCard key={item.id} title={item.title} summary={item.summary || item.path || item.query || "本地调取记录。"} onOpen={() => onOpen(item)}>
          <Badge variant={item.status === "failed" ? "warning" : "outline"}>{statusText(item.status)}</Badge>
          <Button size="sm" variant="secondary" onClick={() => onContinue(item)}>
            {item.status === "failed" ? "重新搜索" : item.candidates?.length ? "查看候选" : "继续"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onPin(item)}>主页显示</Button>
          <Button size="sm" variant="destructive" onClick={() => onDelete(item)}>删除</Button>
        </SidebarCard>
      ))}
    </div>
  );
}

function SidebarDraftList({
  items,
  onOpen,
  onCopy,
  onConfirm,
  onPin,
  onDelete
}: {
  items: CommandItemRecord[];
  onOpen: (item: CommandItemRecord) => void;
  onCopy: (item: CommandItemRecord) => void;
  onConfirm: (item: CommandItemRecord) => void;
  onPin: (item: CommandItemRecord) => void;
  onDelete: (item: CommandItemRecord) => void;
}) {
  if (!items.length) return <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">暂无工作草稿。</p>;
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <SidebarCard key={item.id} title={item.title} summary={item.summary || "AI 输出草稿。"} onOpen={() => onOpen(item)}>
          <Badge variant="outline">{sourceLabel(item)}</Badge>
          {item.draftKind === "待完善" ? <Button size="sm" variant="secondary" onClick={() => onConfirm(item)}>确认转工单</Button> : null}
          <Button size="sm" variant="secondary" onClick={() => void onCopy(item)}>复制</Button>
          <Button size="sm" variant="ghost" onClick={() => onPin(item)}>主页显示</Button>
          <Button size="sm" variant="destructive" onClick={() => onDelete(item)}>移除</Button>
        </SidebarCard>
      ))}
    </div>
  );
}

function TaskProgressRail({ progress }: { progress: MainlineProgress }) {
  const steps = ["发起", "调用", "回写", "结束"];
  const activeX = [8, 34, 62, 90][progress.stageIndex] || 8;
  return (
    <div className="mainline-wave" aria-label="任务运转实时进度">
      <svg className="progress-svg" viewBox="0 0 520 90" role="img" aria-hidden="true">
        <path className="progress-base" d="M0 48 C 90 78 150 72 230 42 S 350 15 520 54" />
        <path className="progress-track" d="M0 48 C 90 78 150 72 230 42 S 350 15 520 54" />
        {steps.map((step, index) => {
          const points = [
            { x: 58, y: 62 },
            { x: 182, y: 52 },
            { x: 322, y: 34 },
            { x: 468, y: 53 }
          ];
          const point = points[index];
          const active = index <= progress.stageIndex;
          const finalNode = index === steps.length - 1;
          const className = [
            "progress-dot",
            active ? "is-active" : "",
            finalNode && progress.isTerminal ? "is-terminal" : "",
            finalNode && progress.isFailed ? "is-failed" : ""
          ].filter(Boolean).join(" ");
          return <circle key={step} className={className} cx={point.x} cy={point.y} r={finalNode && progress.isTerminal ? 6 : 5} />;
        })}
      </svg>
      <div className="progress-reader" style={{ left: `${activeX}%` }}>
        <span>{statusText(progress.status)}</span>
      </div>
      <div className="progress-copy">
        <strong>{progress.title}</strong>
        <span>{progress.subtitle}</span>
      </div>
    </div>
  );
}

function SidebarLogList({
  items,
  onOpen,
  onPin,
  onDelete
}: {
  items: CommandItemRecord[];
  onOpen: (item: CommandItemRecord) => void;
  onPin: (item: CommandItemRecord) => void;
  onDelete: (item: CommandItemRecord) => void;
}) {
  if (!items.length) return <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">暂无工作日志。</p>;
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <SidebarCard key={item.id} title={item.title} summary={item.summary || "工作日志。"} onOpen={() => onOpen(item)}>
          <Badge variant="outline">{sourceLabel(item)}</Badge>
          <Badge>{statusText(item.status)}</Badge>
          <Button size="sm" variant="ghost" onClick={() => onPin(item)}>主页显示</Button>
          <Button size="sm" variant="destructive" onClick={() => onDelete(item)}>移除</Button>
        </SidebarCard>
      ))}
    </div>
  );
}

function SidebarApprovalList({
  items,
  onOpen,
  onApprove,
  onPostpone
}: {
  items: CommandItemRecord[];
  onOpen: (item: CommandItemRecord) => void;
  onApprove: (item: CommandItemRecord) => void;
  onPostpone: (item: CommandItemRecord) => void;
}) {
  if (!items.length) return <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">待确认 0。</p>;
  return (
    <div className="space-y-3">
      {items.map((item) => (
        <SidebarCard key={item.id} title={item.title} summary={item.note || "需要确认后继续。"} onOpen={() => onOpen(item)}>
          <Badge variant={riskVariant(item.riskLevel)}>风险 {riskLabels[item.riskLevel || "low"]}</Badge>
          <Button size="sm" variant="secondary" onClick={() => onApprove(item)}>
            <Check className="h-3.5 w-3.5" />
            批准
          </Button>
          <Button size="sm" variant="ghost" onClick={() => onPostpone(item)}>暂缓</Button>
        </SidebarCard>
      ))}
    </div>
  );
}

function SidebarCard({ title, summary, onOpen, children }: { title: string; summary: string; onOpen: () => void; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-stone-200 bg-background p-3 shadow-sm">
      <button className="w-full min-w-0 text-left" onClick={onOpen}>
        <span className="block truncate text-sm font-medium">{title}</span>
        <span className="mt-1 line-clamp-2 block text-xs leading-5 text-muted-foreground">{summary}</span>
      </button>
      <div className="mt-3 flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

function AuditBlock({ title, rows }: { title: string; rows: [string, string][] }) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <h3 className="mb-3 text-sm font-semibold">{title}</h3>
      <div className="space-y-2">
        {rows.map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4 text-sm">
            <span className="text-muted-foreground">{label}</span>
            <span className="text-right">{value}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function TextBlock({ title, text }: { title: string; text: string }) {
  return (
    <section className="rounded-lg border bg-card p-4">
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <p className="whitespace-pre-line text-sm leading-6 text-muted-foreground">{text}</p>
    </section>
  );
}

export default App;
