import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { analyzeGitHubData } from "../src/analyze.js";
import { buildEdition, computeArchiveDeltas, parseCliArgs, writeArchive } from "../src/generate.js";
import { renderHtml } from "../src/renderHtml.js";
import { renderFeed } from "../src/renderFeed.js";

test("parseCliArgs parses --no-ai, --days, --out, and --username", () => {
  const parsed = parseCliArgs(["--no-ai", "--days=14", "--out=output", "--username=octocat"]);
  assert.deepEqual(parsed, {
    noAi: true,
    days: 14,
    outDir: "output",
    username: "octocat",
  });
});

test("buildEdition and renderHtml produce valid standalone broadsheet HTML", () => {
  const factsheet = analyzeGitHubData({
    username: "KhannaSparsh0001",
    days: 7,
    publicRepos: 5,
    activeRepos: [],
    exchangeRepos: [],
    commits: [
      {
        sha: "1234567890abcdef",
        shortSha: "1234567",
        repo: "KhannaSparsh0001/daily",
        repoUrl: "https://github.com/KhannaSparsh0001/daily",
        url: "https://github.com/KhannaSparsh0001/daily/commit/1234567",
        authorDate: "2026-12-05T10:00:00.000Z",
        headline: "feat: render <script> safely",
        stats: { additions: 40, deletions: 5, total: 45 },
        files: [{ filename: "src/renderHtml.js" }],
      },
    ],
  });

  const edition = buildEdition(factsheet, {
    mode: "deterministic",
    copy: factsheet.baseline,
  });

  assert.equal(edition.mode, "deterministic");
  assert.equal(edition.leadStory.repo, "KhannaSparsh0001/daily");
  assert.equal(edition.telemetry.commits, 1);

  const html = renderHtml(edition);
  assert.match(html, /<!DOCTYPE html>/);
  assert.match(html, /The Daily Commit/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /render <script> safely/);
  assert.match(html, /Daily Commit Cadence/);
  assert.match(html, /Domain Breakdown/);
  assert.match(html, /data-filter-type="all"/);
  assert.match(html, /id="themeToggle"/);
  assert.match(html, /@media print/);
  assert.match(html, /@media \(max-width: 640px\)/);
  assert.match(html, /data-label="Subject"/);
  assert.match(html, /pull-quote/);

  const withNotes = renderHtml({
    ...edition,
    manualDispatches: [{ date: "2026-12-08", tag: "PRIVATE", title: "Desk Note", summary: "Local run." }],
  });
  assert.match(withNotes, /Desk Notes/);
  assert.match(withNotes, /Desk Note/);

  const xml = renderFeed(edition);
  assert.match(xml, /<rss version="2\.0">/);
  assert.match(xml, /<title>The Daily Commit/);
});

test("writeArchive saves dated snapshot and maintains sorted index.json", () => {
  const tempDir = mkdtempSync(join(tmpdir(), "daily-archive-"));
  try {
    const first = {
      generatedAt: "2026-12-01T10:00:00.000Z",
      mode: "deterministic",
      telemetry: { commits: 3 },
      leadStory: { headline: "Older Issue" },
    };
    const second = {
      generatedAt: "2026-12-06T10:00:00.000Z",
      mode: "deterministic+ai",
      telemetry: { commits: 8 },
      leadStory: { headline: "Latest Issue" },
    };

    writeArchive(tempDir, first);
    const index = writeArchive(tempDir, second);

    assert.equal(index.length, 2);
    assert.equal(index[0].date, "2026-12-06");
    assert.equal(index[1].date, "2026-12-01");

    const saved = JSON.parse(readFileSync(join(tempDir, "archive", "2026-12-06.json"), "utf8"));
    assert.equal(saved.leadStory.headline, "Latest Issue");

    const deltas = computeArchiveDeltas(tempDir, {
      generatedAt: "2026-12-07T10:00:00.000Z",
      telemetry: { commits: 12 },
    });
    assert.equal(deltas.previousDate, "2026-12-06");
    assert.equal(deltas.commitDelta, 4);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
