import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const VALID_ACTIONS = new Set(["add-news", "exclude-repo", "exclude-commit", "remove-news"]);
const VALID_TAGS = new Set(["OFFLINE", "PRIVATE", "MILESTONE", "NOTE"]);

/**
 * Parse a GitHub Issue Form markdown body into normalized fields.
 * @param {string} body
 */
export function parseIssueFormBody(body = "") {
  const sections = new Map();
  let currentKey = null;
  let buffer = [];

  for (const line of String(body).split(/\r?\n/)) {
    const headingMatch = line.match(/^###\s+(.+?)\s*$/);
    if (headingMatch) {
      if (currentKey) {
        sections.set(currentKey, buffer.join("\n").trim());
      }
      currentKey = headingMatch[1].toLowerCase();
      buffer = [];
    } else if (currentKey) {
      buffer.push(line);
    }
  }

  if (currentKey) {
    sections.set(currentKey, buffer.join("\n").trim());
  }

  const cleanValue = (val) => {
    if (!val || /^_no response_$/i.test(val.trim())) return "";
    return val.trim();
  };

  const rawAction = cleanValue(sections.get("action")).toLowerCase();
  const rawTag = cleanValue(sections.get("tag")).toUpperCase();

  return {
    action: rawAction,
    tag: VALID_TAGS.has(rawTag) ? rawTag : "NOTE",
    target: cleanValue(sections.get("title or target")),
    date: cleanValue(sections.get("date")),
    summary: cleanValue(sections.get("summary")),
  };
}

/**
 * Load newsroom.json state safely.
 * @param {string} [filePath]
 */
export function loadNewsroomState(filePath = resolve(process.cwd(), "newsroom.json")) {
  if (!existsSync(filePath)) {
    return { dispatches: [], excludedRepos: [], excludedShas: [] };
  }

  const parsed = JSON.parse(readFileSync(filePath, "utf8"));
  return {
    dispatches: Array.isArray(parsed.dispatches) ? parsed.dispatches : [],
    excludedRepos: Array.isArray(parsed.excludedRepos) ? parsed.excludedRepos : [],
    excludedShas: Array.isArray(parsed.excludedShas) ? parsed.excludedShas : [],
  };
}

/**
 * Save newsroom.json state.
 * @param {string} filePath
 * @param {any} state
 */
export function saveNewsroomState(filePath, state) {
  writeFileSync(filePath, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

/**
 * Apply a parsed newsroom command to the current state.
 * @param {any} state
 * @param {{ action: string, tag?: string, target: string, date?: string, summary?: string }} command
 * @param {{ fallbackDate?: string, issueNumber?: number }} [options]
 */
export function applyNewsroomAction(state, command, options = {}) {
  if (!VALID_ACTIONS.has(command.action)) {
    throw new Error(`Unsupported newsroom action: "${command.action || "(empty)"}"`);
  }
  if (!command.target) {
    throw new Error("Missing required field: Title or Target");
  }

  const next = {
    dispatches: [...(state.dispatches || [])],
    excludedRepos: [...(state.excludedRepos || [])],
    excludedShas: [...(state.excludedShas || [])],
  };

  const target = command.target.trim();
  const date =
    command.date && /^\d{4}-\d{2}-\d{2}$/.test(command.date)
      ? command.date
      : (options.fallbackDate || new Date().toISOString()).slice(0, 10);

  if (command.action === "add-news") {
    const entry = {
      id: options.issueNumber ? `issue-${options.issueNumber}` : `manual-${date}`,
      date,
      tag: VALID_TAGS.has(command.tag) ? command.tag : "NOTE",
      title: target,
      summary: command.summary || target,
    };

    next.dispatches = [
      entry,
      ...next.dispatches.filter(
        (d) =>
          d.id !== entry.id &&
          d.title.toLowerCase() !== entry.title.toLowerCase()
      ),
    ].sort((a, b) => b.date.localeCompare(a.date));

    return { state: next, message: `Added dispatch "${entry.title}" (${entry.tag}, ${entry.date})` };
  }

  if (command.action === "remove-news") {
    const before = next.dispatches.length;
    next.dispatches = next.dispatches.filter(
      (d) => d.title.toLowerCase() !== target.toLowerCase() && d.id !== target
    );
    const removed = before - next.dispatches.length;
    return {
      state: next,
      message:
        removed > 0
          ? `Removed ${removed} dispatch matching "${target}"`
          : `No dispatch matched "${target}"`,
    };
  }

  if (command.action === "exclude-repo") {
    const normalized = target.toLowerCase();
    if (!next.excludedRepos.some((r) => r.toLowerCase() === normalized)) {
      next.excludedRepos.push(target);
    }
    return { state: next, message: `Excluded repository "${target}"` };
  }

  // exclude-commit
  const shortOrFull = target.toLowerCase();
  if (!next.excludedShas.some((s) => s.toLowerCase() === shortOrFull)) {
    next.excludedShas.push(shortOrFull);
  }
  return { state: next, message: `Excluded commit "${shortOrFull}"` };
}

function main() {
  const fileArg = process.argv.find((a) => a.startsWith("--file="));
  const filePath = resolve(
    process.cwd(),
    fileArg ? fileArg.slice("--file=".length) : "newsroom.json"
  );

  const issueBody = process.env.ISSUE_BODY || "";
  const issueNumber = process.env.ISSUE_NUMBER ? Number(process.env.ISSUE_NUMBER) : undefined;
  const fallbackDate = process.env.ISSUE_CREATED_AT || new Date().toISOString();

  const command = parseIssueFormBody(issueBody);
  const current = loadNewsroomState(filePath);
  const { state, message } = applyNewsroomAction(current, command, {
    fallbackDate,
    issueNumber,
  });

  saveNewsroomState(filePath, state);
  console.info(`[newsroom] ${message}`);
}

const isDirectRun =
  process.argv[1] &&
  resolve(process.argv[1]) ===
    resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

if (isDirectRun) {
  try {
    main();
  } catch (error) {
    console.error(`[newsroom] Error: ${error.message}`);
    process.exitCode = 1;
  }
}
