/**
 * Escape HTML special characters for safe interpolation.
 * @param {unknown} value
 * @returns {string}
 */
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Format an ISO timestamp into a readable broadsheet date.
 * @param {string | null | undefined} iso
 * @returns {string}
 */
function formatDate(iso) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso);
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Render a standalone broadsheet HTML document from edition.json.
 * @param {any} edition
 * @returns {string}
 */
export function renderHtml(edition) {
  const t = edition.telemetry || {};
  const d = edition.deltas || null;
  const s = edition.signals || {};
  const dailyActivity = edition.dailyActivity || [];
  const domainBreakdown = edition.domainBreakdown || [];
  const directoryFootprint = edition.directoryFootprint || [];
  const pullQuote = edition.pullQuote || null;
  const briefs = edition.briefs || [];
  const manualDispatches = edition.manualDispatches || [];
  const lead = edition.leadStory || {};
  const deltaBadge =
    d && typeof d.commitDelta === "number"
      ? `<span class="delta">${d.commitDelta >= 0 ? `▲ +${d.commitDelta}` : `▼ ${d.commitDelta}`} vs ${escapeHtml(
          d.previousDate
        )}</span>`
      : "";
  const wireItems = edition.wireItems || [];
  const ledger = edition.ledger || [];
  const topRepos = edition.topRepos || [];
  const maxDailyCommits = Math.max(1, ...dailyActivity.map((d) => d.commits || 0));
  const domainPalette = ["#8b261d", "#2c4a52", "#5c6b45", "#8a6236", "#4b3f5c", "#5b554c"];
  const uniqueTypes = [...new Set(ledger.map((item) => item.type).filter(Boolean))];
  const uniqueRepos = [...new Set(ledger.map((item) => item.repo).filter(Boolean))];
  const paragraphs = (lead.paragraphs || [])
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join("\n          ");

  const wireHtml =
    wireItems.length > 0
      ? wireItems
          .map(
            (w) =>
              `<span class="wire-item"><strong>${escapeHtml(w.shortName)}</strong>: ${escapeHtml(
                w.summary
              )} <span class="mono">(+${escapeHtml(w.additions)}/-${escapeHtml(
                w.deletions
              )})</span></span>`
          )
          .join('<span class="wire-sep">•</span>')
      : '<span class="wire-item">No active repository wire items in this window.</span>';

  const ledgerRows =
    ledger.length > 0
      ? ledger
          .map(
            (item) => `
          <tr data-type="${escapeHtml(item.type)}" data-repo="${escapeHtml(item.repo)}">
            <td class="mono" data-label="Date">${escapeHtml(formatDate(item.date))}</td>
            <td class="mono" data-label="Repo">${escapeHtml(item.repo)}</td>
            <td data-label="Type"><span class="badge">${escapeHtml(item.type)}</span></td>
            <td data-label="Subject"><a href="${escapeHtml(item.url || "#")}" target="_blank" rel="noreferrer">${escapeHtml(
              item.headline
            )}</a></td>
            <td class="mono num" data-label="Diff">+${escapeHtml(item.additions)} / -${escapeHtml(item.deletions)}</td>
          </tr>`
          )
          .join("")
      : `<tr><td colspan="5" class="empty">No commits recorded in this window.</td></tr>`;

  const repoCards =
    topRepos.length > 0
      ? topRepos
          .map(
            (repo) => `
        <li class="repo-card">
          <div class="repo-top">
            <a href="${escapeHtml(repo.url)}" target="_blank" rel="noreferrer">${escapeHtml(
              repo.name
            )}</a>
            <span class="mono">${escapeHtml(repo.language || "—")}</span>
          </div>
          <p class="repo-desc">${escapeHtml(repo.description || "No description provided.")}</p>
          <div class="repo-meta mono">★ ${escapeHtml(repo.stars)} · pushed ${escapeHtml(
              formatDate(repo.pushedAt)
            )}</div>
        </li>`
          )
          .join("")
      : `<li class="repo-card empty">No public repositories found.</li>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>The Daily Commit — ${escapeHtml(edition.username)}</title>
  <style>
    :root {
      --paper: #f7f3e9;
      --ink: #1a1815;
      --muted: #5b554c;
      --rule: #c9bfa9;
      --accent: #8b261d;
    }
    html[data-theme="night"] {
      --paper: #141311;
      --ink: #ece6d9;
      --muted: #a69d8d;
      --rule: #34302a;
      --accent: #d96b52;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 48px;
      background: var(--paper);
      color: var(--ink);
      font-family: Georgia, "Times New Roman", serif;
      line-height: 1.55;
    }
    .sheet {
      max-width: 1040px;
      margin: 0 auto;
      border-top: 4px solid var(--ink);
      border-bottom: 4px solid var(--ink);
      padding: 18px 0;
    }
    .masthead {
      position: relative;
      text-align: center;
      border-bottom: 2px solid var(--ink);
      padding-bottom: 12px;
    }
    .theme-toggle {
      position: absolute;
      right: 0;
      top: 4px;
      background: transparent;
      border: 1px solid var(--ink);
      color: var(--ink);
      font-family: ui-monospace, monospace;
      font-size: 0.72rem;
      padding: 4px 9px;
      cursor: pointer;
      text-transform: uppercase;
    }
    .delta {
      display: block;
      font-size: 0.72rem;
      color: var(--accent);
      font-family: ui-monospace, monospace;
      font-weight: normal;
    }
    .masthead h1 {
      margin: 0;
      font-size: clamp(2rem, 5vw, 3.3rem);
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .meta-bar {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      font-size: 0.82rem;
      color: var(--muted);
      border-bottom: 1px solid var(--rule);
      padding: 8px 0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .telemetry {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
      gap: 10px;
      padding: 12px 0;
      border-bottom: 2px solid var(--ink);
    }
    .stat {
      border-right: 1px solid var(--rule);
      padding-right: 10px;
    }
    .stat:last-child { border-right: none; }
    .stat-label {
      font-size: 0.72rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      font-family: ui-monospace, monospace;
    }
    .stat-val {
      font-size: 1.25rem;
      font-weight: bold;
    }
    .wire {
      padding: 9px 0;
      border-bottom: 1px solid var(--rule);
      font-size: 0.88rem;
      color: var(--ink);
    }
    .signals-bar {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 10px;
      padding: 10px 0;
      border-bottom: 1px solid var(--rule);
      font-size: 0.84rem;
    }
    .signal-item {
      border-right: 1px solid var(--rule);
      padding-right: 10px;
    }
    .signal-item:last-child { border-right: none; }
    .charts-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
      padding: 14px 0;
      border-bottom: 2px solid var(--ink);
    }
    @media (max-width: 780px) {
      .charts-row { grid-template-columns: 1fr; }
    }
    .chart-box h3 {
      margin: 0 0 10px;
      font-size: 0.85rem;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      font-family: ui-monospace, monospace;
      color: var(--muted);
    }
    .spark-bars {
      display: flex;
      align-items: flex-end;
      gap: 6px;
      height: 76px;
      padding-top: 8px;
    }
    .spark-col {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      height: 100%;
      justify-content: flex-end;
    }
    .spark-bar {
      width: 100%;
      min-height: 3px;
      background: var(--ink);
      transition: opacity 0.15s;
    }
    .spark-bar.zero { background: var(--rule); }
    .spark-label {
      font-size: 0.68rem;
      color: var(--muted);
      font-family: ui-monospace, monospace;
    }
    .domain-bar {
      display: flex;
      height: 14px;
      width: 100%;
      overflow: hidden;
      border: 1px solid var(--ink);
      margin-bottom: 8px;
    }
    .domain-legend {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      font-size: 0.78rem;
      font-family: ui-monospace, monospace;
    }
    .legend-dot {
      display: inline-block;
      width: 8px;
      height: 8px;
      margin-right: 4px;
    }
    .ledger-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      border-bottom: 1px solid var(--ink);
      padding-bottom: 6px;
      margin-bottom: 10px;
    }
    .ledger-section .ledger-header h3 {
      border-bottom: none;
      margin: 0;
      padding: 0;
    }
    .ledger-filters {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }
    .filter-btn, .filter-select {
      background: transparent;
      border: 1px solid var(--ink);
      color: var(--ink);
      font-family: ui-monospace, monospace;
      font-size: 0.74rem;
      padding: 3px 8px;
      cursor: pointer;
      text-transform: uppercase;
    }
    .filter-btn.active {
      background: var(--ink);
      color: var(--paper);
    }
    .dir-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-top: 10px;
    }
    .dir-pill {
      font-family: ui-monospace, monospace;
      font-size: 0.74rem;
      padding: 2px 7px;
      border: 1px solid var(--rule);
    }
    .pull-quote {
      margin: 14px 0;
      padding: 10px 14px;
      border-top: 2px solid var(--ink);
      border-bottom: 2px solid var(--ink);
      font-style: italic;
      font-size: 1rem;
    }
    .pull-quote footer {
      margin-top: 4px;
      font-style: normal;
      font-size: 0.75rem;
      color: var(--muted);
      font-family: ui-monospace, monospace;
    }
    .briefs-section {
      padding: 16px 0;
      border-bottom: 2px solid var(--ink);
    }
    .briefs-section h3 {
      margin: 0 0 12px;
      font-size: 0.95rem;
      text-transform: uppercase;
      letter-spacing: 0.07em;
    }
    .briefs-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 18px;
    }
    .brief-card {
      border-left: 2px solid var(--rule);
      padding-left: 12px;
      break-inside: avoid;
    }
    .brief-card h4 { margin: 0 0 4px; font-size: 1.05rem; }
    .brief-card p { margin: 4px 0 0; font-size: 0.9rem; color: var(--muted); }
    @media print {
      body { background: #fff; color: #000; padding: 0; }
      .theme-toggle, .ledger-filters { display: none !important; }
      .sheet { border-color: #000; }
      a { text-decoration: none; }
    }
    @media (max-width: 640px) {
      body { padding: 14px 12px 36px; }
      .sheet { padding: 12px 0; }
      .theme-toggle {
        position: static;
        display: inline-block;
        margin-top: 10px;
        min-height: 36px;
        padding: 6px 12px;
      }
      .telemetry {
        grid-template-columns: repeat(2, 1fr);
        gap: 12px;
      }
      .signals-bar {
        grid-template-columns: 1fr;
        gap: 10px;
      }
      .stat, .signal-item {
        border-right: none;
        padding-right: 0;
        border-bottom: 1px solid var(--rule);
        padding-bottom: 8px;
        overflow-wrap: anywhere;
      }
      .stat:last-child, .signal-item:last-child { border-bottom: none; padding-bottom: 0; }
      .filter-btn, .filter-select {
        min-height: 36px;
        padding: 6px 10px;
      }
      .filter-select { width: 100%; }
      .table-wrap table, .table-wrap tbody, .table-wrap tr, .table-wrap td {
        display: block;
        width: 100%;
      }
      .table-wrap thead { display: none; }
      .table-wrap tr {
        border-bottom: 2px solid var(--rule);
        padding: 10px 0;
      }
      .table-wrap td {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 12px;
        border-bottom: none;
        padding: 3px 0;
        text-align: right;
        overflow-wrap: anywhere;
      }
      .table-wrap td::before {
        content: attr(data-label);
        font-family: ui-monospace, monospace;
        font-size: 0.72rem;
        text-transform: uppercase;
        color: var(--muted);
        flex-shrink: 0;
        text-align: left;
      }
      .table-wrap td.empty {
        display: block;
        text-align: left;
      }
      .table-wrap td.empty::before { content: none; }
    }
    .wire-sep { margin: 0 10px; color: var(--accent); }
    .main-grid {
      display: grid;
      grid-template-columns: 2fr 1fr;
      gap: 24px;
      padding: 20px 0;
      border-bottom: 2px solid var(--ink);
    }
    @media (max-width: 780px) {
      .main-grid { grid-template-columns: 1fr; }
    }
    .kicker {
      font-family: ui-monospace, monospace;
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--accent);
      margin-bottom: 6px;
    }
    .lead h2 {
      margin: 0 0 8px;
      font-size: clamp(1.5rem, 3vw, 2.2rem);
      line-height: 1.15;
    }
    .subhead {
      font-style: italic;
      color: var(--muted);
      margin: 0 0 14px;
      font-size: 1.05rem;
    }
    .editor-note {
      margin-top: 14px;
      padding: 10px 12px;
      border-left: 3px solid var(--accent);
      background: rgba(0, 0, 0, 0.03);
      font-size: 0.92rem;
    }
    .sidebar h3, .ledger-section h3 {
      margin: 0 0 10px;
      font-size: 0.95rem;
      text-transform: uppercase;
      letter-spacing: 0.07em;
      border-bottom: 1px solid var(--ink);
      padding-bottom: 4px;
    }
    .repo-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .repo-card {
      border-bottom: 1px solid var(--rule);
      padding-bottom: 8px;
    }
    .repo-top {
      display: flex;
      justify-content: space-between;
      font-weight: bold;
    }
    .repo-desc {
      margin: 4px 0;
      font-size: 0.86rem;
      color: var(--muted);
    }
    .repo-meta { font-size: 0.76rem; color: var(--muted); }
    .ledger-section { padding-top: 18px; }
    .table-wrap {
      width: 100%;
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.88rem;
    }
    th, td {
      text-align: left;
      padding: 7px 8px;
      border-bottom: 1px solid var(--rule);
      vertical-align: top;
    }
    th {
      font-family: ui-monospace, monospace;
      font-size: 0.75rem;
      text-transform: uppercase;
      color: var(--muted);
    }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    .num { white-space: nowrap; }
    .badge {
      display: inline-block;
      padding: 1px 6px;
      border: 1px solid var(--ink);
      font-family: ui-monospace, monospace;
      font-size: 0.74rem;
      text-transform: uppercase;
    }
    a { color: inherit; }
    .empty { color: var(--muted); font-style: italic; }
  </style>
</head>
<body>
  <main class="sheet">
    <header class="masthead">
      <h1>The Daily Commit</h1>
      <button type="button" class="theme-toggle" id="themeToggle">Night Ink</button>
    </header>
    <div class="meta-bar">
      <span>VOL. I · ISSUE: ${escapeHtml(formatDate(edition.generatedAt))}</span>
      <span>WINDOW: ${escapeHtml(edition.windowDays || 7)}D · @${escapeHtml(edition.username)}</span>
      <span>MODE: ${escapeHtml(edition.mode)}</span>
    </div>

    <section class="telemetry" aria-label="Engineering Telemetry">
      <div class="stat"><div class="stat-label">Public Repos</div><div class="stat-val">${escapeHtml(t.publicRepos ?? 0)}</div></div>
      <div class="stat"><div class="stat-label">Commits</div><div class="stat-val">${escapeHtml(t.commits ?? 0)}${deltaBadge}</div></div>
      <div class="stat"><div class="stat-label">Lines Added</div><div class="stat-val">+${escapeHtml(t.additions ?? 0)}</div></div>
      <div class="stat"><div class="stat-label">Lines Removed</div><div class="stat-val">-${escapeHtml(t.deletions ?? 0)}</div></div>
      <div class="stat"><div class="stat-label">Active Days</div><div class="stat-val">${escapeHtml(t.activeDays ?? 0)}</div></div>
      <div class="stat"><div class="stat-label">Top Language</div><div class="stat-val">${escapeHtml(t.topLanguage || "N/A")}</div></div>
    </section>

    <section class="wire" aria-label="Wire Ticker">
      <strong>WIRE:</strong> ${wireHtml}
    </section>

    <section class="signals-bar" aria-label="Engineering Signals">
      <div class="signal-item">
        <div class="stat-label">Cadence</div>
        <div><strong>${escapeHtml(s.cadenceLabel || "Quiet")}</strong>${
          s.peakHourUtc ? ` <span class="mono">(${escapeHtml(s.peakHourUtc)})</span>` : ""
        }</div>
      </div>
      <div class="signal-item">
        <div class="stat-label">Build Mode</div>
        <div><strong>${escapeHtml(s.buildMode || "Quiet")}</strong>${
          s.netNewPct ? ` <span class="mono">(${escapeHtml(s.netNewPct)}% new)</span>` : ""
        }</div>
      </div>
      <div class="signal-item">
        <div class="stat-label">File Hotspot</div>
        <div class="mono">${
          s.hotspotFile
            ? `${escapeHtml(s.hotspotFile.filename)} (${escapeHtml(s.hotspotFile.commits)}x)`
            : "—"
        }</div>
      </div>
      <div class="signal-item">
        <div class="stat-label">Heavy Lifter</div>
        <div>${
          s.heavyLifter
            ? `<span class="mono">${escapeHtml(s.heavyLifter.sha)}</span> ${escapeHtml(
                s.heavyLifter.headline
              )} <span class="mono">(+${escapeHtml(s.heavyLifter.additions)}/-${escapeHtml(
                s.heavyLifter.deletions
              )})</span>`
            : "—"
        }</div>
      </div>
    </section>

    <section class="charts-row" aria-label="Activity and Domain Charts">
      <div class="chart-box">
        <h3>Daily Commit Cadence</h3>
        <div class="spark-bars">
          ${
            dailyActivity.length > 0
              ? dailyActivity
                  .map((d) => {
                    const pct = d.commits > 0 ? Math.max(12, Math.round((d.commits / maxDailyCommits) * 100)) : 4;
                    return `<div class="spark-col" title="${escapeHtml(d.date)}: ${escapeHtml(
                      d.commits
                    )} commits (+${escapeHtml(d.additions)}/-${escapeHtml(d.deletions)})">
                      <div class="spark-bar ${d.commits === 0 ? "zero" : ""}" style="height: ${pct}%"></div>
                      <span class="spark-label">${escapeHtml(d.label)}</span>
                    </div>`;
                  })
                  .join("")
              : '<span class="empty">No daily activity data.</span>'
          }
        </div>
      </div>

      <div class="chart-box">
        <h3>Domain Breakdown</h3>
        ${
          domainBreakdown.length > 0
            ? `<div class="domain-bar">${domainBreakdown
                .map(
                  (item, idx) =>
                    `<div style="width: ${escapeHtml(item.pct)}%; background: ${
                      domainPalette[idx % domainPalette.length]
                    };" title="${escapeHtml(item.domain)}: ${escapeHtml(item.pct)}%"></div>`
                )
                .join("")}</div>
               <div class="domain-legend">${domainBreakdown
                 .map(
                   (item, idx) =>
                     `<span><span class="legend-dot" style="background: ${
                       domainPalette[idx % domainPalette.length]
                     };"></span>${escapeHtml(item.domain)} (${escapeHtml(item.pct)}%)</span>`
                 )
                 .join("")}</div>`
            : '<span class="empty">No domain data in this window.</span>'
        }
        ${
          directoryFootprint.length > 0
            ? `<div class="dir-pills" aria-label="Directory Footprint">${directoryFootprint
                .map(
                  (d) =>
                    `<span class="dir-pill">${escapeHtml(d.dir)} ${escapeHtml(d.pct)}%</span>`
                )
                .join("")}</div>`
            : ""
        }
      </div>
    </section>

    <section class="main-grid">
      <article class="lead">
        <div class="kicker">Lead Story · ${escapeHtml(lead.repo || "Workspace")}</div>
        <h2>${escapeHtml(lead.headline || "Engineering Dispatch")}</h2>
        <p class="subhead">${escapeHtml(lead.subhead || "")}</p>
        ${paragraphs}
        ${
          pullQuote
            ? `<blockquote class="pull-quote">“${escapeHtml(
                pullQuote.text
              )}”<footer>— <span class="mono">${escapeHtml(pullQuote.sha)}</span> · ${escapeHtml(
                pullQuote.repo
              )}</footer></blockquote>`
            : ""
        }
        ${
          edition.editorNote
            ? `<div class="editor-note"><strong>Editor's Note:</strong> ${escapeHtml(
                edition.editorNote
              )}</div>`
            : ""
        }
      </article>

      <aside class="sidebar">
        <h3>Repo Exchange</h3>
        <ul class="repo-list">
          ${repoCards}
        </ul>
      </aside>
    </section>

    ${
      briefs.length > 0
        ? `<section class="briefs-section" aria-label="Engineering Briefs">
      <h3>Engineering Briefs</h3>
      <div class="briefs-grid">
        ${briefs
          .map(
            (b) => `<article class="brief-card">
          <h4><a href="${escapeHtml(b.repoUrl)}" target="_blank" rel="noreferrer">${escapeHtml(
              b.shortName
            )}</a> <span class="mono">(${escapeHtml(b.commits)}c · +${escapeHtml(
              b.additions
            )}/-${escapeHtml(b.deletions)})</span></h4>
          <p>${escapeHtml(b.summary)}</p>
        </article>`
          )
          .join("")}
      </div>
    </section>`
        : ""
    }

    ${
      manualDispatches.length > 0
        ? `<section class="briefs-section" aria-label="Desk Notes">
      <h3>Desk Notes</h3>
      <div class="briefs-grid">
        ${manualDispatches
          .map(
            (item) => `<article class="brief-card">
          <h4><span class="badge">${escapeHtml(item.tag || "NOTE")}</span> ${escapeHtml(
              item.title
            )}</h4>
          <p>${escapeHtml(item.summary || "")} <span class="mono">(${escapeHtml(
              item.date || ""
            )})</span></p>
        </article>`
          )
          .join("")}
      </div>
    </section>`
        : ""
    }

    <section class="ledger-section">
      <div class="ledger-header">
        <h3>Commit Ledger</h3>
        <div class="ledger-filters" aria-label="Filter commits">
          <button type="button" class="filter-btn active" data-filter-type="all">All</button>
          ${uniqueTypes
            .map(
              (type) =>
                `<button type="button" class="filter-btn" data-filter-type="${escapeHtml(
                  type
                )}">${escapeHtml(type)}</button>`
            )
            .join("")}
          <select class="filter-select" id="repoFilter" aria-label="Filter by repository">
            <option value="all">All Repos</option>
            ${uniqueRepos
              .map(
                (repo) => `<option value="${escapeHtml(repo)}">${escapeHtml(repo)}</option>`
              )
              .join("")}
          </select>
        </div>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Repository</th>
              <th>Type</th>
              <th>Subject</th>
              <th>Diff</th>
            </tr>
          </thead>
          <tbody id="ledgerBody">
            ${ledgerRows}
          </tbody>
        </table>
      </div>
    </section>
  </main>
  <script>
    (function () {
      const buttons = document.querySelectorAll(".filter-btn");
      const repoSelect = document.getElementById("repoFilter");
      const rows = document.querySelectorAll("#ledgerBody tr[data-type]");
      let activeType = "all";
      let activeRepo = "all";

      function applyFilters() {
        rows.forEach((row) => {
          const matchType = activeType === "all" || row.dataset.type === activeType;
          const matchRepo = activeRepo === "all" || row.dataset.repo === activeRepo;
          row.style.display = matchType && matchRepo ? "" : "none";
        });
      }

      buttons.forEach((btn) => {
        btn.addEventListener("click", () => {
          buttons.forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          activeType = btn.dataset.filterType || "all";
          applyFilters();
        });
      });

      if (repoSelect) {
        repoSelect.addEventListener("change", () => {
          activeRepo = repoSelect.value;
          applyFilters();
        });
      }

      const themeBtn = document.getElementById("themeToggle");
      const root = document.documentElement;
      const savedTheme = localStorage.getItem("daily-theme");
      if (savedTheme === "night") {
        root.setAttribute("data-theme", "night");
        if (themeBtn) themeBtn.textContent = "Paper";
      }
      if (themeBtn) {
        themeBtn.addEventListener("click", () => {
          const isNight = root.getAttribute("data-theme") === "night";
          if (isNight) {
            root.removeAttribute("data-theme");
            localStorage.setItem("daily-theme", "paper");
            themeBtn.textContent = "Night Ink";
          } else {
            root.setAttribute("data-theme", "night");
            localStorage.setItem("daily-theme", "night");
            themeBtn.textContent = "Paper";
          }
        });
      }
    })();
  </script>
</body>
</html>
`;
}
