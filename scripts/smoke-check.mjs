import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

const requiredFiles = [
  "README.md",
  "LICENSE",
  "SECURITY.md",
  ".env.example",
  "package.json",
  "server.mjs",
  "src/App.tsx",
  "src/main.tsx",
  "src/index.css",
  "examples/sample-data/command-center-state.json",
  "examples/sample-data/capabilities.json",
  "examples/sample-data/local-actions.json",
  "public/data/command-center-state.json",
  "public/data/capabilities.json",
  "public/data/local-actions.json"
];

const requiredDirs = [
  "examples/sample-data",
  "public/data",
  "docs",
  "screenshots"
];

const ignoredDirs = new Set(["node_modules", "dist", ".git"]);

const sensitiveKeywords = [
  "/Users/" + "a1234",
  "API" + "_KEY",
  "TO" + "KEN",
  "SEC" + "RET",
  "PASS" + "WORD",
  "PRIVATE" + "_KEY",
  ["工", "资"].join(""),
  ["星", "盘"].join(""),
  ["八", "字"].join(""),
  ["周", "易"].join(""),
  ["微", "信"].join(""),
  ["客", "户"].join(""),
  ["订", "单"].join(""),
  ["内", "部", "方", "案"].join(""),
  ["真", "实", "项", "目", "名"].join("")
];

function rel(filePath) {
  return path.relative(root, filePath) || ".";
}

function exists(relativePath) {
  return fs.existsSync(path.join(root, relativePath));
}

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoredDirs.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, files);
      continue;
    }
    if (entry.isFile()) files.push(fullPath);
  }
  return files;
}

function isProbablyText(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return [
    "",
    ".cjs",
    ".css",
    ".html",
    ".js",
    ".json",
    ".md",
    ".mjs",
    ".ts",
    ".tsx",
    ".txt",
    ".yml",
    ".yaml"
  ].includes(ext);
}

const missingFiles = requiredFiles.filter((file) => !exists(file));
const missingDirs = requiredDirs.filter((dir) => !exists(dir));

const findings = [];
for (const filePath of walk(root)) {
  if (!isProbablyText(filePath)) continue;
  const content = fs.readFileSync(filePath, "utf8");
  for (const keyword of sensitiveKeywords) {
    if (content.includes(keyword)) {
      findings.push({ file: rel(filePath), keyword });
    }
  }
}

if (missingFiles.length || missingDirs.length || findings.length) {
  console.error("Smoke check failed.");
  if (missingFiles.length) {
    console.error("Missing files:");
    for (const file of missingFiles) console.error(`- ${file}`);
  }
  if (missingDirs.length) {
    console.error("Missing directories:");
    for (const dir of missingDirs) console.error(`- ${dir}`);
  }
  if (findings.length) {
    console.error("Sensitive keyword matches:");
    for (const item of findings) console.error(`- ${item.file}: ${item.keyword}`);
  }
  process.exit(1);
}

console.log("Smoke check passed.");
console.log(`Checked ${requiredFiles.length} required files, ${requiredDirs.length} required directories, and ${walk(root).length} repository files.`);
