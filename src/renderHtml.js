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
  const s = edition.signals || {};
  const lead = edition.leadStory || {};
  const wireItems = edition.wireItems || [];
  const ledger = edition.ledger || [];
  const topRepos = edition.topRepos || [];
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
          <tr>
            <td class="mono">${escapeHtml(formatDate(item.date))}</td>
            <td class="mono">${escapeHtml(item.repo)}</td>
            <td><span class="badge">${escapeHtml(item.type)}</span></td>
            <td><a href="${escapeHtml(item.url || "#")}" target="_blank" rel="noreferrer">${escapeHtml(
              item.headline
            )}</a></td>
            <td class="mono num">+${escapeHtml(item.additions)} / -${escapeHtml(item.deletions)}</td>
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
      text-align: center;
      border-bottom: 2px solid var(--ink);
      padding-bottom: 12px;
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
    </header>
    <div class="meta-bar">
      <span>EDITION: ${escapeHtml(formatDate(edition.generatedAt))}</span>
      <span>ENGINEER: @${escapeHtml(edition.username)}</span>
      <span>MODE: ${escapeHtml(edition.mode)}</span>
    </div>

    <section class="telemetry" aria-label="Engineering Telemetry">
      <div class="stat"><div class="stat-label">Public Repos</div><div class="stat-val">${escapeHtml(t.publicRepos ?? 0)}</div></div>
      <div class="stat"><div class="stat-label">Commits</div><div class="stat-val">${escapeHtml(t.commits ?? 0)}</div></div>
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

    <section class="main-grid">
      <article class="lead">
        <div class="kicker">Lead Story · ${escapeHtml(lead.repo || "Workspace")}</div>
        <h2>${escapeHtml(lead.headline || "Engineering Dispatch")}</h2>
        <p class="subhead">${escapeHtml(lead.subhead || "")}</p>
        ${paragraphs}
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

    <section class="ledger-section">
      <h3>Commit Ledger</h3>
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
        <tbody>
          ${ledgerRows}
        </tbody>
      </table>
    </section>
  </main>
</body>
</html>
`;
}
