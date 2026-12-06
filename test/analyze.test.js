import test from "node:test";
import assert from "node:assert/strict";
import {
  analyzeGitHubData,
  classifyCommit,
  computeImpactScore,
  inferDomainFromFiles,
} from "../src/analyze.js";

test("classifyCommit handles conventional prefixes and file-pattern domains", () => {
  const rustFeat = classifyCommit({
    headline: "feat(engine): add zero-copy order book parser",
    files: [{ filename: "src/orderbook.rs" }],
  });
  assert.equal(rustFeat.type, "feat");
  assert.equal(rustFeat.cleanSubject, "add zero-copy order book parser");
  assert.equal(rustFeat.domain, "Rust systems");

  const uiFix = classifyCommit({
    headline: "Fix mobile header overflow on small viewports",
    files: [{ filename: "styles/main.css" }, { filename: "index.html" }],
  });
  assert.equal(uiFix.type, "fix");
  assert.equal(uiFix.domain, "UI/frontend");
});

test("inferDomainFromFiles falls back cleanly when extensions are unknown", () => {
  assert.equal(inferDomainFromFiles([{ filename: "Makefile" }]), "general engineering");
  assert.equal(inferDomainFromFiles([{ filename: "agent/train.py" }]), "Python/AI");
});

test("computeImpactScore follows commits * 3 + log2(additions + deletions + 1)", () => {
  const score = computeImpactScore({ commits: 2, additions: 10, deletions: 5 });
  assert.equal(score, 10);
});

test("analyzeGitHubData clusters commits, picks lead story, and filters generic noise", () => {
  const fixture = {
    username: "KhannaSparsh0001",
    days: 7,
    since: "2026-11-29T00:00:00.000Z",
    fetchedAt: "2026-12-06T00:00:00.000Z",
    publicRepos: 18,
    activeRepos: [
      {
        name: "yantradesk",
        fullName: "KhannaSparsh0001/yantradesk",
        url: "https://github.com/KhannaSparsh0001/yantradesk",
        language: "Rust",
        description: "Trading engine",
        pushedAt: "2026-12-05T12:00:00.000Z",
      },
      {
        name: "me",
        fullName: "KhannaSparsh0001/me",
        url: "https://github.com/KhannaSparsh0001/me",
        language: "HTML",
        description: "Portfolio",
        pushedAt: "2026-12-04T10:00:00.000Z",
      },
    ],
    exchangeRepos: [
      {
        name: "yantradesk",
        fullName: "KhannaSparsh0001/yantradesk",
        url: "https://github.com/KhannaSparsh0001/yantradesk",
        language: "Rust",
        stars: 4,
        pushedAt: "2026-12-05T12:00:00.000Z",
      },
      {
        name: "me",
        fullName: "KhannaSparsh0001/me",
        url: "https://github.com/KhannaSparsh0001/me",
        language: "HTML",
        stars: 2,
        pushedAt: "2026-12-04T10:00:00.000Z",
      },
    ],
    commits: [
      {
        sha: "aaaa111122223333",
        shortSha: "aaaa111",
        repo: "KhannaSparsh0001/yantradesk",
        repoUrl: "https://github.com/KhannaSparsh0001/yantradesk",
        url: "https://github.com/KhannaSparsh0001/yantradesk/commit/aaaa111",
        authorDate: "2026-12-05T11:00:00.000Z",
        headline: "feat: implement WebSocket tick batching",
        stats: { additions: 120, deletions: 20, total: 140 },
        files: [{ filename: "src/ws.rs" }, { filename: "src/batch.rs" }],
      },
      {
        sha: "bbbb111122223333",
        shortSha: "bbbb111",
        repo: "KhannaSparsh0001/yantradesk",
        repoUrl: "https://github.com/KhannaSparsh0001/yantradesk",
        url: "https://github.com/KhannaSparsh0001/yantradesk/commit/bbbb111",
        authorDate: "2026-12-05T09:00:00.000Z",
        headline: "Pushed updates to main",
        stats: { additions: 15, deletions: 5, total: 20 },
        files: [{ filename: "src/ws.rs" }],
      },
      {
        sha: "cccc111122223333",
        shortSha: "cccc111",
        repo: "KhannaSparsh0001/me",
        repoUrl: "https://github.com/KhannaSparsh0001/me",
        url: "https://github.com/KhannaSparsh0001/me/commit/cccc111",
        authorDate: "2026-12-04T10:00:00.000Z",
        headline: "fix: align broadsheet grid columns",
        stats: { additions: 30, deletions: 12, total: 42 },
        files: [{ filename: "newspaper.html" }, { filename: "styles.css" }],
      },
    ],
  };

  const factsheet = analyzeGitHubData(fixture);

  assert.equal(factsheet.telemetry.publicRepos, 18);
  assert.equal(factsheet.telemetry.commits, 3);
  assert.equal(factsheet.telemetry.additions, 165);
  assert.equal(factsheet.telemetry.deletions, 37);
  assert.equal(factsheet.telemetry.activeDays, 2);
  assert.equal(factsheet.telemetry.topLanguage, "Rust");

  assert.equal(factsheet.signals.netNewPct, 82);
  assert.equal(factsheet.signals.buildMode, "Net New Build");
  assert.equal(factsheet.signals.hotspotFile.filename, "src/ws.rs");
  assert.equal(factsheet.signals.hotspotFile.commits, 2);
  assert.equal(factsheet.signals.heavyLifter.sha, "aaaa111");
  assert.equal(factsheet.signals.heavyLifter.total, 140);
  assert.ok(factsheet.signals.peakHourUtc);
  assert.ok(factsheet.signals.cadenceLabel);

  assert.equal(factsheet.dailyActivity.length, 7);
  assert.equal(factsheet.domainBreakdown[0].domain, "Rust systems");
  assert.equal(factsheet.domainBreakdown[0].pct, 67);
  assert.equal(factsheet.directoryFootprint[0].dir, "src/");
  assert.equal(factsheet.pullQuote.sha, "aaaa111");
  assert.equal(factsheet.briefs.length, 1);
  assert.equal(factsheet.briefs[0].shortName, "me");

  assert.equal(factsheet.leadWorkstream.shortName, "yantradesk");
  assert.equal(factsheet.leadWorkstream.commitCount, 2);
  assert.equal(factsheet.leadWorkstream.filesChanged, 2);
  assert.deepEqual(factsheet.leadWorkstream.highlights, ["implement WebSocket tick batching"]);

  assert.match(factsheet.baseline.leadHeadline, /yantradesk/i);
  assert.equal(factsheet.baseline.leadParagraphs.length, 2);
  assert.equal(factsheet.wireItems.length, 2);
  assert.equal(factsheet.ledger.length, 3);
  assert.equal(factsheet.topRepos.length, 2);
});

test("analyzeGitHubData produces valid fallback copy when there are zero commits", () => {
  const factsheet = analyzeGitHubData({
    username: "KhannaSparsh0001",
    days: 7,
    publicRepos: 10,
    activeRepos: [],
    exchangeRepos: [],
    commits: [],
  });

  assert.equal(factsheet.telemetry.commits, 0);
  assert.equal(factsheet.leadWorkstream, null);
  assert.match(factsheet.baseline.leadHeadline, /Quiet 7-Day Window/i);
  assert.equal(factsheet.baseline.leadParagraphs.length, 2);
});
