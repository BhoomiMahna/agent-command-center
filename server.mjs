import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 5179);
const demoDataDir = path.join(root, "examples", "sample-data");
const runtimeDir = path.join(root, "data");
const runtimeStatePath = path.join(runtimeDir, "demo-state.json");
const distDir = path.join(root, "dist");
const publicDir = path.join(root, "public");

const flags = {
  ENABLE_REAL_EXECUTION: false,
  ENABLE_OPENCLAW: false,
  ENABLE_QCLAW: false,
  ENABLE_CODEX: false,
  ENABLE_FILE_UPLOAD: false,
  ENABLE_DAILY_SCAN: false
};

function readJson(filePath, fallback) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function loadSeedState() {
  return readJson(path.join(demoDataDir, "command-center-state.json"), {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    strategyReminder: "Demo mode is ready.",
    abilityStatus: "Demo mode",
    today: [],
    workspaceItems: [],
    approvals: [],
    receipts: [],
    plans: [],
    executionLogs: [],
    validations: [],
    executionQueue: [],
    recentAccess: [],
    workDrafts: [],
    workLogs: []
  });
}

function loadState() {
  if (!fs.existsSync(runtimeStatePath)) {
    writeJson(runtimeStatePath, loadSeedState());
  }
  return readJson(runtimeStatePath, loadSeedState());
}

function saveState(state) {
  const nextState = { ...state, updatedAt: new Date().toISOString() };
  writeJson(runtimeStatePath, nextState);
  return nextState;
}

function sendJson(res, statusCode, value) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(value, null, 2));
}

function sendText(res, statusCode, value) {
  res.writeHead(statusCode, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(value);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) {
        req.destroy();
        reject(new Error("Request body is too large."));
      }
    });
    req.on("end", () => resolve(body));
    req.on("error", reject);
  });
}

async function readJsonBody(req) {
  const body = await readBody(req);
  if (!body) return {};
  return JSON.parse(body);
}

function safeId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function demoTaskCard(queueItem) {
  return [
    `# ${queueItem.title}`,
    "",
    "Demo mode task card. No real agent will be called.",
    "",
    `- Status: ${queueItem.status}`,
    `- Target ability: ${queueItem.targetAbility}`,
    `- Summary: ${queueItem.summary}`,
    "",
    "Manual next step:",
    "1. Review the plan.",
    "2. Run your own tool outside this demo if needed.",
    "3. Paste a short result summary back into the queue."
  ].join("\n");
}

function createPlanForTask(taskId, title, sourceAbility = "Manual") {
  return {
    id: safeId("plan"),
    taskId,
    sourceAbility,
    userRequest: title,
    understanding: "Demo mode captured the request and converted it into a reviewable plan.",
    objective: `Finish a safe demo review for: ${title}`,
    scope: "Only demo data and local in-repo state.",
    outOfScope: "No real execution, no private file access, no external agent calls.",
    steps: ["Clarify the goal", "Review the suggested steps", "Approve manually", "Record a receipt"],
    targetFiles: [],
    requiredTools: ["Manual review"],
    risks: ["Demo data only; no production side effects."],
    confirmationQuestions: ["Should this demo task enter the local queue?"],
    expectedDeliverables: ["A local queue item", "A reviewable receipt"],
    rollbackPlan: "Remove the demo task from the local runtime state.",
    riskLevel: "low",
    createdAt: new Date().toISOString()
  };
}

function createTask(title) {
  const state = loadState();
  const taskId = safeId("task");
  const plan = createPlanForTask(taskId, title);
  const approval = {
    id: safeId("approval"),
    title: `Confirm demo plan: ${title}`,
    source: "Demo",
    sourceAbility: "Manual",
    status: "plan_pending",
    riskLevel: "low",
    summary: "This task is waiting for manual approval. Demo mode will not execute anything automatically.",
    taskId,
    planId: plan.id,
    note: "Approve to create a local demo queue item."
  };
  const today = {
    id: safeId("today"),
    title,
    source: "Manual",
    status: "plan_pending",
    riskLevel: "low",
    summary: "Demo task created from the command bar.",
    taskId,
    planId: plan.id,
    priority: "Normal",
    workLane: "manual"
  };
  const log = {
    id: safeId("log"),
    taskId,
    ability: "Demo",
    stepName: "Task registration",
    action: "Created a demo task and approval.",
    status: "done",
    startedAt: new Date().toISOString(),
    endedAt: new Date().toISOString(),
    summary: "The request was recorded locally in demo state.",
    filesTouched: []
  };
  const nextState = saveState({
    ...state,
    today: [today, ...(state.today || [])].slice(0, 8),
    approvals: [approval, ...(state.approvals || [])],
    plans: [plan, ...(state.plans || [])],
    executionLogs: [log, ...(state.executionLogs || [])]
  });
  return { state: nextState, approval };
}

function updateApproval(id, status) {
  const state = loadState();
  let queueItem;
  const approvals = (state.approvals || []).map((approval) => {
    if (approval.id !== id) return approval;
    const nextApproval = { ...approval, status };
    if (status === "approved") {
      queueItem = {
        id: safeId("queue"),
        taskId: approval.taskId,
        planId: approval.planId,
        approvalId: approval.id,
        title: approval.title.replace(/^Confirm demo plan: /, ""),
        targetAbility: "Demo",
        cardType: "codex_execution",
        status: "queued",
        executionMode: "manual_demo",
        riskLevel: "low",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        cardPath: "examples/sample-data/task-cards/demo-generated-task.md",
        ledgerCardPath: "data/demo-task-card.md",
        summary: "Approved in demo mode. The task is queued for manual review only."
      };
    }
    return nextApproval;
  });
  const nextState = saveState({
    ...state,
    approvals,
    executionQueue: queueItem ? [queueItem, ...(state.executionQueue || [])] : state.executionQueue || []
  });
  return { state: nextState, queueItem };
}

function updateQueue(payload) {
  const state = loadState();
  let receipt;
  const executionQueue = (state.executionQueue || []).map((item) => {
    if (item.id !== payload.id) return item;
    const nextItem = {
      ...item,
      status: payload.status || item.status,
      resultSummary: payload.resultSummary || item.resultSummary,
      validationResult: payload.validationResult || item.validationResult,
      updatedAt: new Date().toISOString()
    };
    if (["done", "blocked", "failed"].includes(nextItem.status)) {
      receipt = {
        id: safeId("receipt"),
        taskId: item.taskId,
        title: `Demo receipt: ${item.title}`,
        source: "Demo",
        type: "receipt",
        status: nextItem.status,
        createdAt: new Date().toISOString(),
        summary: nextItem.resultSummary || "Manual demo result recorded.",
        whatChanged: ["Updated the local demo queue state."],
        changedFiles: ["data/demo-state.json"],
        validationSummary: nextItem.validationResult || "Manual validation note was not provided.",
        nextAction: "Review the recorded demo receipt."
      };
    }
    return nextItem;
  });
  const nextState = saveState({
    ...state,
    executionQueue,
    receipts: receipt ? [receipt, ...(state.receipts || [])].slice(0, 8) : state.receipts || []
  });
  return { state: nextState };
}

function pinHomeItem(item) {
  const state = loadState();
  const nextItem = {
    id: item.id || safeId("pin"),
    title: item.title || "Untitled demo item",
    source: item.source || item.sourceAbility || "Demo",
    status: item.status || "draft",
    riskLevel: item.riskLevel || "low",
    summary: item.summary || "Pinned from demo sidebar.",
    taskId: item.taskId,
    planId: item.planId,
    priority: item.priority || "Normal",
    workLane: "manual"
  };
  const today = [nextItem, ...(state.today || []).filter((entry) => entry.id !== nextItem.id)].slice(0, 8);
  return { state: saveState({ ...state, today }) };
}

function unpinHomeItem(id) {
  const state = loadState();
  return { state: saveState({ ...state, today: (state.today || []).filter((item) => item.id !== id) }) };
}

function removeCollectionItem(collection, id) {
  const state = loadState();
  return { state: saveState({ ...state, [collection]: (state[collection] || []).filter((item) => item.id !== id) }) };
}

function previewSource(pathValue) {
  if (!pathValue || String(pathValue).includes("..") || path.isAbsolute(String(pathValue))) {
    throw new Error("Demo mode only allows relative sample-data paths.");
  }
  const resolved = path.resolve(root, pathValue);
  const allowed = path.resolve(root, "examples", "sample-data");
  if (!resolved.startsWith(allowed)) {
    throw new Error("Path is outside examples/sample-data.");
  }
  return {
    title: path.basename(resolved),
    path: path.relative(root, resolved),
    content: fs.existsSync(resolved) ? fs.readFileSync(resolved, "utf8") : "Sample file not found."
  };
}

function searchLocalFiles(query) {
  const candidates = [
    {
      path: "examples/sample-data/drafts/sample-draft-001.md",
      title: "Sample product brief draft",
      folder: "examples/sample-data/drafts",
      extension: "MD",
      score: 92
    },
    {
      path: "examples/sample-data/logs/sample-log-001.md",
      title: "Sample execution log",
      folder: "examples/sample-data/logs",
      extension: "MD",
      score: 84
    }
  ];
  return { query, terms: String(query || "").toLowerCase().split(/\s+/).filter(Boolean), candidates };
}

function workflowDispatch(item, mode) {
  const title = item?.title || "Untitled demo workflow";
  const state = loadState();
  const taskId = item?.taskId || safeId("task");
  const plan = createPlanForTask(taskId, title, mode === "gpt" ? "GPT Link Demo" : "Demo");
  const approval = {
    id: safeId("approval"),
    title: `Review demo workflow: ${title}`,
    source: "Demo",
    sourceAbility: mode,
    status: "plan_pending",
    riskLevel: "low",
    summary: "Demo workflow recorded. No external agent was called.",
    taskId,
    planId: plan.id,
    note: "This is a demo-only workflow record."
  };
  const nextState = saveState({
    ...state,
    approvals: [approval, ...(state.approvals || [])],
    plans: [plan, ...(state.plans || [])]
  });
  const prompt = mode === "gpt"
    ? `Please improve this demo task plan without using private data:\n\nTitle: ${title}\nSummary: ${item?.summary || "Demo task"}`
    : undefined;
  return { state: nextState, mode, approval, prompt };
}

function serveStatic(req, res) {
  const url = new URL(req.url || "/", `http://${host}:${port}`);
  const pathname = decodeURIComponent(url.pathname);
  const requested = pathname === "/" ? "/index.html" : pathname;
  const bases = [distDir, publicDir];
  for (const base of bases) {
    const resolved = path.resolve(base, `.${requested}`);
    if (!resolved.startsWith(path.resolve(base))) continue;
    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      const ext = path.extname(resolved);
      const types = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".png": "image/png"
      };
      res.writeHead(200, { "Content-Type": types[ext] || "application/octet-stream" });
      fs.createReadStream(resolved).pipe(res);
      return true;
    }
  }
  if (fs.existsSync(path.join(distDir, "index.html"))) {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    fs.createReadStream(path.join(distDir, "index.html")).pipe(res);
    return true;
  }
  return false;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", `http://${host}:${port}`);
    if (url.pathname === "/api/health") return sendJson(res, 200, { ok: true, appVersion: "agent-command-center-demo", flags });
    if (url.pathname === "/api/state" && req.method === "GET") return sendJson(res, 200, loadState());
    if (url.pathname === "/api/capabilities" && req.method === "GET") return sendJson(res, 200, readJson(path.join(demoDataDir, "capabilities.json"), { capabilities: [] }));
    if (url.pathname === "/api/local-actions" && req.method === "GET") return sendJson(res, 200, readJson(path.join(demoDataDir, "local-actions.json"), { actions: [] }));
    if (url.pathname === "/api/execution-queue" && req.method === "GET") return sendJson(res, 200, { queue: loadState().executionQueue || [] });
    if (url.pathname === "/api/sync" && req.method === "POST") return sendJson(res, 200, { state: saveState(loadState()), scan: { refreshed: false, reason: "Demo mode does not run scans." } });
    if (url.pathname === "/api/tasks" && req.method === "POST") {
      const body = await readJsonBody(req);
      return sendJson(res, 200, createTask(String(body.title || "Untitled demo task")));
    }
    if (url.pathname === "/api/approvals" && req.method === "POST") {
      const body = await readJsonBody(req);
      return sendJson(res, 200, updateApproval(body.id, body.status));
    }
    if (url.pathname === "/api/execution-queue/update" && req.method === "POST") return sendJson(res, 200, updateQueue(await readJsonBody(req)));
    if (url.pathname === "/api/task-card" && req.method === "POST") {
      const body = await readJsonBody(req);
      const item = (loadState().executionQueue || []).find((entry) => entry.id === body.id);
      return sendJson(res, 200, { title: item?.title || "Demo task card", cardPath: item?.cardPath || "demo", content: demoTaskCard(item || { title: "Demo task", status: "queued", targetAbility: "Demo", summary: "Demo card" }) });
    }
    if (url.pathname === "/api/source-document" && req.method === "POST") return sendJson(res, 200, previewSource((await readJsonBody(req)).path));
    if (url.pathname === "/api/local-file" && req.method === "POST") return sendJson(res, 200, previewSource((await readJsonBody(req)).path));
    if (url.pathname === "/api/local-file-search" && req.method === "POST") return sendJson(res, 200, searchLocalFiles((await readJsonBody(req)).query));
    if (url.pathname === "/api/open-local-file" && req.method === "POST") {
      const body = await readJsonBody(req);
      return sendJson(res, 200, { ok: true, title: path.basename(body.path || "sample"), path: body.path, demoOnly: true });
    }
    if (url.pathname === "/api/local-file-upload" && req.method === "POST") return sendJson(res, 403, { ok: false, error: "File upload is disabled in demo mode." });
    if (url.pathname === "/api/home-pin" && req.method === "POST") return sendJson(res, 200, pinHomeItem((await readJsonBody(req)).item || {}));
    if (url.pathname === "/api/home-unpin" && req.method === "POST") return sendJson(res, 200, unpinHomeItem((await readJsonBody(req)).id));
    if (url.pathname === "/api/recent-access/delete" && req.method === "POST") return sendJson(res, 200, removeCollectionItem("recentAccess", (await readJsonBody(req)).id));
    if (url.pathname === "/api/work-draft/hide" && req.method === "POST") return sendJson(res, 200, removeCollectionItem("workDrafts", (await readJsonBody(req)).id));
    if (url.pathname === "/api/work-log/hide" && req.method === "POST") return sendJson(res, 200, removeCollectionItem("workLogs", (await readJsonBody(req)).id));
    if (url.pathname === "/api/today-item/hide" && req.method === "POST") return sendJson(res, 200, unpinHomeItem((await readJsonBody(req)).id));
    if (url.pathname === "/api/scan-item/hide" && req.method === "POST") return sendJson(res, 200, removeCollectionItem("workspaceItems", (await readJsonBody(req)).id));
    if (url.pathname === "/api/today-item/update" && req.method === "POST") {
      const body = await readJsonBody(req);
      const state = loadState();
      const today = (state.today || []).map((item) => item.id === body.id ? { ...item, ...(body.patch || {}) } : item);
      return sendJson(res, 200, { state: saveState({ ...state, today }) });
    }
    if (url.pathname === "/api/work-draft/confirm" && req.method === "POST") {
      const body = await readJsonBody(req);
      const state = loadState();
      const draft = (state.workDrafts || []).find((item) => item.id === body.id);
      const result = createTask(draft?.title || "Confirm demo draft");
      return sendJson(res, 200, result);
    }
    if (url.pathname === "/api/workflow-dispatch" && req.method === "POST") {
      const body = await readJsonBody(req);
      return sendJson(res, 200, workflowDispatch(body.item, body.mode));
    }
    if (req.method === "GET" && serveStatic(req, res)) return;
    return sendText(res, 404, "Not found");
  } catch (error) {
    return sendJson(res, 500, { ok: false, error: error instanceof Error ? error.message : "Unknown error" });
  }
});

server.listen(port, host, () => {
  console.log(`Agent Command Center demo server running at http://${host}:${port}`);
});
