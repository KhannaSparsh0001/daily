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

test("analyzeGitHubData applies newsroom exclusions and includes recent manual dispatches", () => {
  const factsheet = analyzeGitHubData(
    {
      username: "KhannaSparsh0001",
      days: 7,
      fetchedAt: "2026-12-08T12:00:00.000Z",
      publicRepos: 5,
      activeRepos: [],
      exchangeRepos: [
        { name: "scratch", fullName: "KhannaSparsh0001/scratch", url: "#", pushedAt: "2026-12-08" },
        { name: "daily", fullName: "KhannaSparsh0001/daily", url: "#", pushedAt: "2026-12-08" },
      ],
      commits: [
        {
          sha: "1111aaaa2222bbbb",
          shortSha: "1111aaa",
          repo: "KhannaSparsh0001/scratch",
          authorDate: "2026-12-08T10:00:00.000Z",
          headline: "wip: noisy commit",
          stats: { additions: 5, deletions: 1, total: 6 },
          files: [],
        },
        {
          sha: "2222cccc3333dddd",
          shortSha: "2222ccc",
          repo: "KhannaSparsh0001/daily",
          authorDate: "2026-12-08T11:00:00.000Z",
          headline: "feat: hide this sha",
          stats: { additions: 10, deletions: 2, total: 12 },
          files: [],
        },
        {
          sha: "3333eeee4444ffff",
          shortSha: "3333eee",
          repo: "KhannaSparsh0001/daily",
          authorDate: "2026-12-08T12:00:00.000Z",
          headline: "feat: keep this commit",
          stats: { additions: 25, deletions: 3, total: 28 },
          files: [{ filename: "src/newsroom.js" }],
        },
      ],
    },
    {
      excludedRepos: ["KhannaSparsh0001/scratch"],
      excludedShas: ["2222ccc"],
      dispatches: [
        { date: "2026-12-08", tag: "PRIVATE", title: "Local benchmark", summary: "Ran 10k ticks." },
        { date: "2026-11-01", tag: "OLD", title: "Stale item", summary: "Outside 7d window." },
      ],
    }
  );

  assert.equal(factsheet.telemetry.commits, 1);
  assert.equal(factsheet.ledger[0].sha, "3333eee");
  assert.equal(factsheet.topRepos.length, 1);
  assert.equal(factsheet.topRepos[0].name, "daily");
  assert.equal(factsheet.manualDispatches.length, 1);
  assert.equal(factsheet.manualDispatches[0].title, "Local benchmark");
});
