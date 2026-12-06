import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { loadEnv } from "./env.js";
import { collectGitHubData } from "./github.js";
import { analyzeGitHubData } from "./analyze.js";
import { polishFactsheet } from "./polish.js";
import { renderHtml } from "./renderHtml.js";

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
export function buildEdition(factsheet, polishResult) {
  const lead = factsheet.leadWorkstream;
  const copy = polishResult.copy;

  return {
    generatedAt: factsheet.generatedAt,
    windowDays: factsheet.windowDays || 7,
    mode: polishResult.mode,
    username: factsheet.username,
    telemetry: factsheet.telemetry,
    signals: factsheet.signals || {},
    dailyActivity: factsheet.dailyActivity || [],
    domainBreakdown: factsheet.domainBreakdown || [],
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

async function main() {
  loadEnv();
  const args = parseCliArgs(process.argv.slice(2));
  const outDir = resolve(process.cwd(), args.outDir);

  console.info(`[daily] Collecting GitHub activity for ${args.username} (last ${args.days} days)...`);
  const rawData = await collectGitHubData({
    username: args.username,
    days: args.days,
  });

  const factsheet = analyzeGitHubData(rawData);
  const polishResult = await polishFactsheet(factsheet, { noAi: args.noAi });
  const edition = buildEdition(factsheet, polishResult);
  const html = renderHtml(edition);

  mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(outDir, "factsheet.json"), JSON.stringify(factsheet, null, 2), "utf8");
  writeFileSync(resolve(outDir, "edition.json"), JSON.stringify(edition, null, 2), "utf8");
  writeFileSync(resolve(outDir, "index.html"), html, "utf8");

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
