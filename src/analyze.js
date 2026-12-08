const CONVENTIONAL_PREFIX_RE = /^(feat|fix|perf|refactor|chore|docs|test|build|ci)(?:\([^)]+\))?!?:\s*(.+)$/i;

const GENERIC_HEADLINE_RE = /^(pushed updates to .+|update readme\.md|wip|initial commit|minor fixes?|cleanup|misc)$/i;

const EXTENSION_DOMAIN_MAP = [
  { exts: [".rs"], domain: "Rust systems" },
  { exts: [".css", ".scss", ".html", ".svg", ".jsx", ".tsx", ".vue", ".svelte"], domain: "UI/frontend" },
  { exts: [".py", ".ipynb"], domain: "Python/AI" },
  { exts: [".js", ".mjs", ".cjs", ".ts"], domain: "JavaScript/TypeScript" },
  { exts: [".sql", ".prisma"], domain: "database/schema" },
  { exts: [".md", ".mdx"], domain: "documentation" },
  { exts: [".json", ".yml", ".yaml", ".toml"], domain: "config/tooling" },
];

const VERB_TYPE_RULES = [
  { re: /^(add|implement|create|build|introduce|support|enable)\b/i, type: "feat" },
  { re: /^(fix|resolve|patch|correct|repair|handle|prevent)\b/i, type: "fix" },
  { re: /^(optimi[sz]e|speed up|cache|reduce|improve perf)\b/i, type: "perf" },
  { re: /^(refactor|clean ?up|extract|simplify|restructure|rename)\b/i, type: "refactor" },
  { re: /^(doc|document|readme|comment)\b/i, type: "docs" },
];

/**
 * Infer primary domain label from changed file paths.
 * @param {Array<{ filename: string }>} files
 * @returns {string}
 */
export function inferDomainFromFiles(files = []) {
  const counts = new Map();

  for (const file of files) {
    const lower = (file.filename || "").toLowerCase();
    const dotIdx = lower.lastIndexOf(".");
    if (dotIdx === -1) continue;
    const ext = lower.slice(dotIdx);

    for (const entry of EXTENSION_DOMAIN_MAP) {
      if (entry.exts.includes(ext)) {
        counts.set(entry.domain, (counts.get(entry.domain) || 0) + 1);
        break;
      }
    }
  }

  let bestDomain = "general engineering";
  let bestCount = 0;
  for (const [domain, count] of counts.entries()) {
    if (count > bestCount) {
      bestDomain = domain;
      bestCount = count;
    }
  }
  return bestDomain;
}

/**
 * Classify a single commit by conventional prefix, verb heuristic, and file extensions.
 * @param {{ headline?: string, files?: Array<{ filename: string }> }} commit
 */
export function classifyCommit(commit) {
  const headline = (commit.headline || "").trim();
  const domain = inferDomainFromFiles(commit.files);

  const convMatch = headline.match(CONVENTIONAL_PREFIX_RE);
  if (convMatch) {
    return {
      type: convMatch[1].toLowerCase(),
      cleanSubject: convMatch[2].trim(),
      domain,
    };
  }

  for (const rule of VERB_TYPE_RULES) {
    if (rule.re.test(headline)) {
      return {
        type: rule.type,
        cleanSubject: headline,
        domain,
      };
    }
  }

  return {
    type: "chore",
    cleanSubject: headline || "Repository maintenance",
    domain,
  };
}

/**
 * Deterministic impact score for selecting the lead workstream.
 * Formula: commits * 3 + log2(additions + deletions + 1)
 * @param {{ commits: number, additions: number, deletions: number }} stats
 * @returns {number}
 */
export function computeImpactScore(stats) {
  const totalLines = (stats.additions || 0) + (stats.deletions || 0);
  return Number((stats.commits * 3 + Math.log2(totalLines + 1)).toFixed(3));
}

/**
 * Group commits by repository into cohesive workstreams.
 * @param {Array<any>} commits
 * @param {Array<any>} activeRepos
 */
function buildWorkstreams(commits, activeRepos = []) {
  const repoMetaMap = new Map(activeRepos.map((repo) => [repo.fullName, repo]));
  const groups = new Map();

  for (const commit of commits) {
    const key = commit.repo;
    if (!groups.has(key)) {
      const meta = repoMetaMap.get(key) || {};
      groups.set(key, {
        repo: key,
        shortName: key.includes("/") ? key.split("/")[1] : key,
        repoUrl: commit.repoUrl || meta.url || `https://github.com/${key}`,
        language: meta.language || null,
        description: meta.description || "",
        commits: [],
        additions: 0,
        deletions: 0,
        fileSet: new Set(),
        typeCounts: {},
        domainCounts: {},
      });
    }

    const group = groups.get(key);
    const classified = classifyCommit(commit);
    const additions = commit.stats?.additions ?? 0;
    const deletions = commit.stats?.deletions ?? 0;

    group.commits.push({
      ...commit,
      type: classified.type,
      cleanSubject: classified.cleanSubject,
      domain: classified.domain,
    });
    group.additions += additions;
    group.deletions += deletions;
    group.typeCounts[classified.type] = (group.typeCounts[classified.type] || 0) + 1;
    group.domainCounts[classified.domain] = (group.domainCounts[classified.domain] || 0) + 1;

    for (const file of commit.files || []) {
      if (file.filename) {
        group.fileSet.add(file.filename);
      }
    }
  }

  const workstreams = Array.from(groups.values()).map((group) => {
    const commitCount = group.commits.length;
    const impactScore = computeImpactScore({
      commits: commitCount,
      additions: group.additions,
      deletions: group.deletions,
    });

    const primaryDomain =
      Object.entries(group.domainCounts).sort((a, b) => b[1] - a[1])[0]?.[0] ||
      "general engineering";

    const primaryType =
      Object.entries(group.typeCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || "chore";

    const nonGenericHighlights = group.commits
      .filter((c) => !GENERIC_HEADLINE_RE.test(c.cleanSubject))
      .map((c) => c.cleanSubject);

    const highlights = [...new Set(nonGenericHighlights)].slice(0, 5);
    const topFiles = Array.from(group.fileSet).slice(0, 6);

    return {
      repo: group.repo,
      shortName: group.shortName,
      repoUrl: group.repoUrl,
      language: group.language,
      description: group.description,
      commitCount,
      additions: group.additions,
      deletions: group.deletions,
      filesChanged: group.fileSet.size,
      topFiles,
      primaryDomain,
      primaryType,
      typeCounts: group.typeCounts,
      impactScore,
      highlights,
      latestDate: group.commits[0]?.authorDate || null,
    };
  });

  workstreams.sort((a, b) => b.impactScore - a.impactScore);
  return workstreams;
}

/**
 * Determine the most frequent language across active/exchange repos.
 * @param {Array<any>} workstreams
 * @param {Array<any>} exchangeRepos
 * @returns {string}
 */
function pickTopLanguage(workstreams, exchangeRepos) {
  const counts = new Map();

  for (const ws of workstreams) {
    if (ws.language) {
      counts.set(ws.language, (counts.get(ws.language) || 0) + ws.commitCount);
    }
  }

  if (counts.size === 0) {
    for (const repo of exchangeRepos) {
      if (repo.language) {
        counts.set(repo.language, (counts.get(repo.language) || 0) + 1);
      }
    }
  }

  let topLang = "N/A";
  let maxCount = 0;
  for (const [lang, count] of counts.entries()) {
    if (count > maxCount) {
      topLang = lang;
      maxCount = count;
    }
  }
  return topLang;
}

/**
 * Generate deterministic baseline broadsheet copy directly from factual metrics.
 * @param {{
 *   days: number,
 *   telemetry: any,
 *   workstreams: Array<any>,
 *   leadWorkstream: any | null
 * }} context
 */
function buildDeterministicCopy({ days, telemetry, workstreams, leadWorkstream }) {
  if (!leadWorkstream) {
    return {
      leadHeadline: `Quiet ${days}-Day Window Across Repositories`,
      leadSubhead: `No authored commits were recorded for KhannaSparsh0001 in the past ${days} days.`,
      leadParagraphs: [
        `The automated ledger scanned recent repository activity over the last ${days} days and found zero authored commits.`,
        `Tracked public repositories remain listed in the exchange below for reference.`,
      ],
      editorNote: `Zero commits in the ${days}-day window; ready for the next sprint.`,
    };
  }

  const actionVerb =
    leadWorkstream.primaryType === "feat"
      ? "Ships"
      : leadWorkstream.primaryType === "fix"
        ? "Stabilizes"
        : leadWorkstream.primaryType === "perf"
          ? "Accelerates"
          : leadWorkstream.primaryType === "refactor"
            ? "Refactors"
            : "Advances";

  const leadHeadline = `${leadWorkstream.shortName} ${actionVerb} ${leadWorkstream.primaryDomain} Across ${leadWorkstream.commitCount} Commit${leadWorkstream.commitCount === 1 ? "" : "s"}`;

  const leadSubhead = `${leadWorkstream.commitCount} commits modified ${leadWorkstream.filesChanged} files (+${leadWorkstream.additions}/-${leadWorkstream.deletions} lines) in ${leadWorkstream.repo}.`;

  const highlightText =
    leadWorkstream.highlights.length > 0
      ? `Key changes include ${leadWorkstream.highlights.slice(0, 3).join("; ")}.`
      : `Work focused on ${leadWorkstream.topFiles.slice(0, 3).join(", ") || leadWorkstream.primaryDomain}.`;

  const paragraph1 = `${leadWorkstream.shortName} led engineering activity over the past ${days} days with ${leadWorkstream.commitCount} commit${leadWorkstream.commitCount === 1 ? "" : "s"} touching ${leadWorkstream.filesChanged} file${leadWorkstream.filesChanged === 1 ? "" : "s"} (+${leadWorkstream.additions} additions, -${leadWorkstream.deletions} deletions). ${highlightText}`;

  const otherRepos = workstreams.slice(1, 4).map((w) => `${w.shortName} (${w.commitCount})`);
  const paragraph2 =
    otherRepos.length > 0
      ? `Across the broader workspace, ${telemetry.commits} total commits spanned ${telemetry.activeDays} active day${telemetry.activeDays === 1 ? "" : "s"} (+${telemetry.additions}/-${telemetry.deletions} lines), with parallel updates in ${otherRepos.join(", ")}.`
      : `Across the workspace, ${telemetry.commits} total commit${telemetry.commits === 1 ? "" : "s"} spanned ${telemetry.activeDays} active day${telemetry.activeDays === 1 ? "" : "s"} (+${telemetry.additions}/-${telemetry.deletions} lines), primarily in ${telemetry.topLanguage}.`;

  const editorNote = `Primary focus centered on ${leadWorkstream.shortName} (${leadWorkstream.primaryDomain}), accounting for ${Math.round((leadWorkstream.commitCount / Math.max(telemetry.commits, 1)) * 100)}% of tracked commits.`;

  return {
    leadHeadline,
    leadSubhead,
    leadParagraphs: [paragraph1, paragraph2],
    editorNote,
  };
}

/**
 * Derive deterministic engineering signals from commits and telemetry.
 * @param {Array<any>} commits
 * @param {{ additions: number, deletions: number }} telemetry
 */
export function computeSignals(commits = [], telemetry = { additions: 0, deletions: 0 }) {
  const totalLines = (telemetry.additions || 0) + (telemetry.deletions || 0);
  const netNewPct = totalLines > 0 ? Math.round((telemetry.additions / totalLines) * 100) : 0;

  let buildMode = "Quiet";
  if (totalLines > 0) {
    if (netNewPct >= 75) buildMode = "Net New Build";
    else if (netNewPct >= 40) buildMode = "Balanced Iteration";
    else buildMode = "Refactor & Cleanup";
  }

  const hourCounts = new Map();
  const fileCounts = new Map();
  let heavyCommit = null;
  let heavyTotal = -1;

  for (const commit of commits) {
    if (commit.authorDate) {
      const date = new Date(commit.authorDate);
      if (!Number.isNaN(date.getTime())) {
        const hour = date.getUTCHours();
        hourCounts.set(hour, (hourCounts.get(hour) || 0) + 1);
      }
    }

    for (const file of commit.files || []) {
      if (file.filename) {
        fileCounts.set(file.filename, (fileCounts.get(file.filename) || 0) + 1);
      }
    }

    const add = commit.stats?.additions ?? 0;
    const del = commit.stats?.deletions ?? 0;
    const commitTotal = add + del;
    if (commitTotal > heavyTotal) {
      heavyTotal = commitTotal;
      heavyCommit = commit;
    }
  }

  let peakHour = null;
  let peakHourCount = 0;
  for (const [hour, count] of hourCounts.entries()) {
    if (count > peakHourCount) {
      peakHour = hour;
      peakHourCount = count;
    }
  }

  let cadenceLabel = "Quiet";
  if (peakHour !== null) {
    if (peakHour >= 22 || peakHour <= 4) cadenceLabel = "Night Owl";
    else if (peakHour <= 9) cadenceLabel = "Early Bird";
    else if (peakHour <= 17) cadenceLabel = "Daytime Builder";
    else cadenceLabel = "Evening Shipper";
  }

  let hotspotFile = null;
  let hotspotCount = 0;
  for (const [filename, count] of fileCounts.entries()) {
    if (count > hotspotCount) {
      hotspotFile = { filename, commits: count };
      hotspotCount = count;
    }
  }

  const heavyLifter = heavyCommit
    ? {
        sha: heavyCommit.shortSha || heavyCommit.sha.slice(0, 7),
        repo: heavyCommit.repo,
        headline: classifyCommit(heavyCommit).cleanSubject,
        additions: heavyCommit.stats?.additions ?? 0,
        deletions: heavyCommit.stats?.deletions ?? 0,
        total: heavyTotal,
        topFiles: (heavyCommit.files || []).slice(0, 3).map((f) => f.filename),
      }
    : null;

  return {
    peakHourUtc: peakHour !== null ? `${String(peakHour).padStart(2, "0")}:00 UTC` : null,
    cadenceLabel,
    netNewPct,
    buildMode,
    hotspotFile,
    heavyLifter,
  };
}

/**
 * Build a day-by-day commit & diff activity series across the lookback window.
 * @param {Array<any>} commits
 * @param {number} days
 * @param {string} endIso
 */
export function computeDailyActivity(commits = [], days = 7, endIso = new Date().toISOString()) {
  const endDate = new Date(endIso);
  const safeEnd = Number.isNaN(endDate.getTime()) ? new Date() : endDate;
  const buckets = new Map();

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const d = new Date(safeEnd.getTime() - offset * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
    buckets.set(key, { date: key, label, commits: 0, additions: 0, deletions: 0 });
  }

  for (const c of commits) {
    if (!c.authorDate) continue;
    const key = c.authorDate.slice(0, 10);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.commits += 1;
      bucket.additions += c.stats?.additions ?? 0;
      bucket.deletions += c.stats?.deletions ?? 0;
    }
  }

  return Array.from(buckets.values());
}

/**
 * Compute percentage breakdown of commits by inferred engineering domain.
 * @param {Array<{ domain: string }>} ledger
 */
export function computeDomainBreakdown(ledger = []) {
  if (ledger.length === 0) return [];
  const counts = new Map();
  for (const item of ledger) {
    counts.set(item.domain, (counts.get(item.domain) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([domain, commits]) => ({
      domain,
      commits,
      pct: Math.round((commits / ledger.length) * 100),
    }))
    .sort((a, b) => b.commits - a.commits);
}

/**
 * Group touched files by top-level directory to show architectural footprint.
 * @param {Array<any>} commits
 */
export function computeDirectoryFootprint(commits = []) {
  const fileSet = new Set();
  for (const commit of commits) {
    for (const file of commit.files || []) {
      if (file.filename) fileSet.add(file.filename);
    }
  }
  if (fileSet.size === 0) return [];

  const counts = new Map();
  for (const filename of fileSet) {
    const slashIdx = filename.indexOf("/");
    const dir = slashIdx > 0 ? `${filename.slice(0, slashIdx)}/` : "(root)";
    counts.set(dir, (counts.get(dir) || 0) + 1);
  }

  return Array.from(counts.entries())
    .map(([dir, files]) => ({
      dir,
      files,
      pct: Math.round((files / fileSet.size) * 100),
    }))
    .sort((a, b) => b.files - a.files)
    .slice(0, 6);
}

/**
 * Extract the most descriptive commit body (or longest non-generic headline) as a pull-quote.
 * @param {Array<any>} commits
 */
export function extractPullQuote(commits = []) {
  let best = null;
  let bestScore = 0;

  for (const commit of commits) {
    const body = (commit.body || "").trim();
    const headline = (commit.headline || "").trim();
    const isGeneric = GENERIC_HEADLINE_RE.test(headline);

    const candidateText = body || (!isGeneric ? headline : "");
    if (!candidateText) continue;

    // Prefer commits with an explicit multi-line body, then longer descriptive messages.
    const score = (body ? 1000 : 0) + candidateText.length;
    if (score > bestScore) {
      bestScore = score;
      best = {
        sha: commit.shortSha || commit.sha.slice(0, 7),
        repo: commit.repo,
        text: candidateText.split(/\r?\n/)[0].slice(0, 220),
        date: commit.authorDate || null,
      };
    }
  }

  return best;
}

/**
 * Build secondary dispatches ("Engineering Briefs") for runner-up workstreams.
 * @param {Array<any>} workstreams
 */
function buildBriefs(workstreams = []) {
  return workstreams.slice(1, 3).map((ws) => ({
    repo: ws.repo,
    shortName: ws.shortName,
    repoUrl: ws.repoUrl,
    domain: ws.primaryDomain,
    commits: ws.commitCount,
    additions: ws.additions,
    deletions: ws.deletions,
    filesChanged: ws.filesChanged,
    summary:
      ws.highlights[0] ||
      `Updated ${ws.filesChanged} file${ws.filesChanged === 1 ? "" : "s"} in ${ws.primaryDomain}.`,
    highlights: ws.highlights.slice(0, 3),
  }));
}

/**
 * Transform raw GitHub data into a 100% factual factsheet with baseline prose.
 * @param {any} rawData
 * @param {{ dispatches?: Array<any>, excludedRepos?: Array<string>, excludedShas?: Array<string> }} [newsroomState]
 */
export function analyzeGitHubData(rawData, newsroomState = {}) {
  const excludedRepos = new Set(
    (newsroomState.excludedRepos || []).map((r) => String(r).toLowerCase())
  );
  const excludedShas = (newsroomState.excludedShas || []).map((s) => String(s).toLowerCase());
  const days = rawData.days || 7;
  const generatedAt = rawData.fetchedAt || new Date().toISOString();
  const windowStartMs = new Date(generatedAt).getTime() - days * 24 * 60 * 60 * 1000;

  const isExcludedRepo = (fullName = "") => {
    const lower = fullName.toLowerCase();
    const shortName = lower.includes("/") ? lower.split("/")[1] : lower;
    return excludedRepos.has(lower) || excludedRepos.has(shortName);
  };

  const isExcludedSha = (commit) => {
    const sha = (commit.sha || "").toLowerCase();
    const shortSha = (commit.shortSha || "").toLowerCase();
    return excludedShas.some(
      (ex) => (sha && sha.startsWith(ex)) || (shortSha && shortSha.startsWith(ex))
    );
  };

  const commits = (rawData.commits || []).filter(
    (c) => !isExcludedRepo(c.repo) && !isExcludedSha(c)
  );
  const activeRepos = (rawData.activeRepos || []).filter((r) => !isExcludedRepo(r.fullName));
  const exchangeRepos = (rawData.exchangeRepos || []).filter((r) => !isExcludedRepo(r.fullName));

  const manualDispatches = (newsroomState.dispatches || [])
    .filter((d) => {
      if (!d || !d.date) return true;
      const ms = new Date(`${d.date}T23:59:59.999Z`).getTime();
      return Number.isNaN(ms) || ms >= windowStartMs;
    })
    .slice(0, 10);

  const workstreams = buildWorkstreams(commits, activeRepos);
  const leadWorkstream = workstreams[0] || null;

  const totalAdditions = commits.reduce((sum, c) => sum + (c.stats?.additions ?? 0), 0);
  const totalDeletions = commits.reduce((sum, c) => sum + (c.stats?.deletions ?? 0), 0);
  const activeDaySet = new Set(
    commits
      .map((c) => (c.authorDate ? c.authorDate.slice(0, 10) : null))
      .filter(Boolean)
  );

  const telemetry = {
    publicRepos: rawData.publicRepos ?? exchangeRepos.length,
    commits: commits.length,
    additions: totalAdditions,
    deletions: totalDeletions,
    activeDays: activeDaySet.size,
    topLanguage: pickTopLanguage(workstreams, exchangeRepos),
  };

  const baseline = buildDeterministicCopy({
    days,
    telemetry,
    workstreams,
    leadWorkstream,
  });

  const wireItems = workstreams.map((ws) => ({
    repo: ws.repo,
    shortName: ws.shortName,
    domain: ws.primaryDomain,
    commits: ws.commitCount,
    additions: ws.additions,
    deletions: ws.deletions,
    summary:
      ws.highlights[0] ||
      `Updated ${ws.filesChanged} file${ws.filesChanged === 1 ? "" : "s"} in ${ws.primaryDomain}`,
  }));

  const ledger = commits.map((c) => {
    const classified = classifyCommit(c);
    return {
      sha: c.shortSha || c.sha.slice(0, 7),
      repo: c.repo,
      type: classified.type,
      domain: classified.domain,
      headline: classified.cleanSubject,
      additions: c.stats?.additions ?? 0,
      deletions: c.stats?.deletions ?? 0,
      filesChanged: (c.files || []).length,
      date: c.authorDate,
      url: c.url,
    };
  });

  const topRepos = exchangeRepos.slice(0, 6).map((repo) => ({
    name: repo.name,
    fullName: repo.fullName,
    url: repo.url,
    language: repo.language,
    stars: repo.stars ?? 0,
    pushedAt: repo.pushedAt,
    description: repo.description || "",
  }));

  const signals = computeSignals(commits, telemetry);
  const dailyActivity = computeDailyActivity(commits, days, generatedAt);
  const domainBreakdown = computeDomainBreakdown(ledger);
  const directoryFootprint = computeDirectoryFootprint(commits);
  const pullQuote = extractPullQuote(commits);
  const briefs = buildBriefs(workstreams);

  return {
    generatedAt,
    username: rawData.username || "KhannaSparsh0001",
    windowDays: days,
    since: rawData.since || null,
    telemetry,
    signals,
    dailyActivity,
    domainBreakdown,
    directoryFootprint,
    pullQuote,
    briefs,
    manualDispatches,
    leadWorkstream,
    workstreams,
    wireItems,
    ledger,
    topRepos,
    baseline,
  };
}
