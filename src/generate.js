import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnv } from "./env.js";
import { collectGitHubData } from "./github.js";
import { analyzeGitHubData } from "./analyze.js";
import { polishFactsheet } from "./polish.js";
import { renderHtml } from "./renderHtml.js";
import { renderFeed } from "./renderFeed.js";
import { loadNewsroomState } from "./newsroom.js";

/**
 * Parse CLI flags (--no-ai, --days=7, --out=dist, --username=KhannaSparsh0001).
 * @param {string[]} argv
 */
export function parseCliArgs(argv) {
  const args = {
    noAi: false,
    days: 7,
    outDir: "dist",
    username: "KhannaSparsh0001",
  };

  for (const token of argv) {
    if (token === "--no-ai") {
      args.noAi = true;
    } else if (token.startsWith("--days=")) {
      const parsed = Number(token.slice("--days=".length));
      if (Number.isFinite(parsed) && parsed > 0) {
        args.days = parsed;
      }
    } else if (token.startsWith("--out=")) {
      const dir = token.slice("--out=".length).trim();
      if (dir) args.outDir = dir;
    } else if (token.startsWith("--username=")) {
      const user = token.slice("--username=".length).trim();
      if (user) args.username = user;
    }
  }

  return args;
}

/**
 * Assemble the final edition.json payload from factsheet + polished copy.
 * @param {any} factsheet
 * @param {{ mode: string, copy: any }} polishResult
 */
export function buildEdition(factsheet, polishResult, deltas = null) {
  const lead = factsheet.leadWorkstream;
  const copy = polishResult.copy;

  return {
    generatedAt: factsheet.generatedAt,
    windowDays: factsheet.windowDays || 7,
    mode: polishResult.mode,
    username: factsheet.username,
    telemetry: factsheet.telemetry,
    deltas,
    signals: factsheet.signals || {},
    dailyActivity: factsheet.dailyActivity || [],
    domainBreakdown: factsheet.domainBreakdown || [],
    directoryFootprint: factsheet.directoryFootprint || [],
    pullQuote: factsheet.pullQuote || null,
    briefs: factsheet.briefs || [],
    manualDispatches: factsheet.manualDispatches || [],
    wireItems: factsheet.wireItems,
    leadStory: {
      repo: lead ? lead.repo : "",
      repoUrl: lead ? lead.repoUrl : "",
      headline: copy.leadHeadline,
      subhead: copy.leadSubhead,
      paragraphs: copy.leadParagraphs,
      stats: lead
        ? {
            commits: lead.commitCount,
            additions: lead.additions,
            deletions: lead.deletions,
            filesChanged: lead.filesChanged,
            impactScore: lead.impactScore,
          }
        : {},
    },
    editorNote: copy.editorNote,
    ledger: factsheet.ledger,
    topRepos: factsheet.topRepos,
  };
}

/**
 * Save a dated edition snapshot to <outDir>/archive/YYYY-MM-DD.json
 * and update <outDir>/archive/index.json (up to 52 most recent issues).
 * @param {string} outDir
 * @param {any} edition
 */
export function writeArchive(outDir, edition) {
  const archiveDir = resolve(outDir, "archive");
  mkdirSync(archiveDir, { recursive: true });

  const dateKey = (edition.generatedAt || new Date().toISOString()).slice(0, 10);
  const snapshotName = `${dateKey}.json`;
  writeFileSync(resolve(archiveDir, snapshotName), JSON.stringify(edition, null, 2), "utf8");

  const indexPath = resolve(archiveDir, "index.json");
  let existing = [];
  if (existsSync(indexPath)) {
    try {
      const parsed = JSON.parse(readFileSync(indexPath, "utf8"));
      if (Array.isArray(parsed)) existing = parsed;
    } catch {
      existing = [];
    }
  }

  const entry = {
    date: dateKey,
    path: `archive/${snapshotName}`,
    headline: edition.leadStory?.headline || "",
    commits: edition.telemetry?.commits ?? 0,
    mode: edition.mode,
  };

  const merged = [entry, ...existing.filter((item) => item.date !== dateKey)]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 52);

  writeFileSync(indexPath, JSON.stringify(merged, null, 2), "utf8");
  return merged;
}

/**
 * Compute week-over-week commit delta against the most recent prior archived issue.
 * @param {string} outDir
 * @param {any} factsheet
 */
export function computeArchiveDeltas(outDir, factsheet) {
  const indexPath = resolve(outDir, "archive", "index.json");
  if (!existsSync(indexPath)) return null;

  try {
    const entries = JSON.parse(readFileSync(indexPath, "utf8"));
    if (!Array.isArray(entries)) return null;
    const todayKey = (factsheet.generatedAt || new Date().toISOString()).slice(0, 10);
    const prev = entries.find((item) => item && item.date && item.date !== todayKey);
    if (!prev) return null;

    return {
      previousDate: prev.date,
      commitDelta: (factsheet.telemetry?.commits ?? 0) - (prev.commits ?? 0),
    };
  } catch {
    return null;
  }
}

async function main() {
  loadEnv();
  const args = parseCliArgs(process.argv.slice(2));
  const outDir = resolve(process.cwd(), args.outDir);

  console.info(`[daily] Collecting GitHub activity for ${args.username} (last ${args.days} days)...`);
  const rawData = await collectGitHubData({
    username: args.username,
    days: args.days,
  });

  const newsroomState = loadNewsroomState();
  const factsheet = analyzeGitHubData(rawData, newsroomState);
  const polishResult = await polishFactsheet(factsheet, { noAi: args.noAi });
  const deltas = computeArchiveDeltas(outDir, factsheet);
  const edition = buildEdition(factsheet, polishResult, deltas);

  mkdirSync(outDir, { recursive: true });
  const archiveIndex = writeArchive(outDir, edition);
  const html = renderHtml(edition);
  const feedXml = renderFeed(edition, archiveIndex);

  writeFileSync(resolve(outDir, "factsheet.json"), JSON.stringify(factsheet, null, 2), "utf8");
  writeFileSync(resolve(outDir, "edition.json"), JSON.stringify(edition, null, 2), "utf8");
  writeFileSync(resolve(outDir, "index.html"), html, "utf8");
  writeFileSync(resolve(outDir, "feed.xml"), feedXml, "utf8");

  console.info(
    `[daily] Generated ${edition.mode} edition (${edition.telemetry.commits} commits) in ${outDir}`
  );
}

const isDirectRun =
  process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));

if (isDirectRun) {
  main().catch((error) => {
    console.error(`[daily] Error: ${error.message}`);
    process.exitCode = 1;
  });
}
