<div align="center">
   
# `Daily`

![Node.js 20+](https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![JavaScript ESM](https://img.shields.io/badge/JavaScript-ESM-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![GitHub REST API](https://img.shields.io/badge/GitHub-REST%20API-181717?style=flat-square&logo=github&logoColor=white)
![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-0ea5e9?style=flat-square)
![node:test](https://img.shields.io/badge/Tests-node%3Atest-22c55e?style=flat-square)
![AI Polish Optional](https://img.shields.io/badge/AI%20Polish-Optional-8b5cf6?style=flat-square)
</div>
</br>
<br>

**A deterministic GitHub broadsheet generator.**  
Real commits and diff stats in — a zero-bloat engineering newspaper (`edition.json` + standalone `index.html`) out.

Built for **[@KhannaSparsh0001](https://github.com/KhannaSparsh0001)** with **Node.js 20+** and **zero external runtime dependencies**.

---

## Why `daily` Exists

Most "GitHub activity summaries" either scrape `/events/public` (which silently drops `payload.commits` on merged or multi-commit pushes) or hand raw repo names to an LLM and let it hallucinate what you built.

`daily` flips that: **85% deterministic facts, 15% optional editorial polish.**

1. **No `/events/public` guesswork** — Queries your recently pushed repositories, pulls authored commits within your lookback window, and inspects individual commit diffs (`+additions`, `-deletions`, changed file paths).
2. **Workstream clustering** — Groups commits by repository, filters generic noise like `"Pushed updates to main"`, and ranks your lead story deterministically:
   $$\text{impact} = \text{commits} \times 3 + \log_2(\text{additions} + \text{deletions} + 1)$$
3. **Strictly grounded AI (optional)** — If `AI_API_KEY` is configured, a final pass polishes the headline, subhead, two-paragraph lead, and editor's note using **only** the facts in `factsheet.json`. If the key is missing, `--no-ai` is passed, or the API fails, it falls back cleanly to the deterministic baseline.

---

## Pipeline

```text
GitHub REST API + newsroom.json
   │
   ▼
src/github.js       ──► Fetches active repos, authored commits, & top 20 commit diffs
   │
   ▼
src/analyze.js      ──► Applies newsroom exclusions, classifies commits, computes signals,
   │                    charts, pull-quote, briefs, & Desk Notes → factsheet.json
   ▼
src/polish.js       ──► Optional OpenAI-compatible polish (strictly grounded, or --no-ai)
   │
   ▼
src/renderHtml.js   ──► Standalone mobile-ready broadsheet index.html + Night Ink + Print CSS
src/renderFeed.js   ──► RSS 2.0 feed (dist/feed.xml) & dated issue archive (dist/archive/)
```

---

## Features

- **Engineering Signals:** Peak coding hour (`UTC`), cadence label (`Night Owl`, `Early Bird`, etc.), `buildMode` (`Net New Build` vs `Refactor & Cleanup`), file hotspot, and heavy-lifter commit.
- **Visual Broadsheet:** 7-day commit cadence bar chart, domain breakdown bar, directory footprint pills, pull-quote callout, runner-up **Engineering Briefs**, and interactive type/repo ledger filters.
- **Mobile, Night Ink & Print Ready:** Responsive stacked ledger cards below `640px`, persisted **Night Ink / Paper** theme toggle, and `@media print` PDF layout.
- **Issue Archive & RSS:** Dated snapshots (`dist/archive/YYYY-MM-DD.json`), week-over-week commit deltas, and `dist/feed.xml`.
- **Issue-Driven Newsroom CMS:** Open a GitHub Issue using `.github/ISSUE_TEMPLATE/newsroom.yml` (`add-news`, `remove-news`, `exclude-repo`, `exclude-commit`) and the bot updates `newsroom.json`, rebuilds `dist/`, deploys to Pages, and closes the issue.

---

## Quick Start

Requires **Node.js `>=20.0.0`** (uses native `fetch`, `node:fs`, and `node:test`).

```bash
# 1. Pure deterministic run (inspect factual output & baseline copy)
npm run generate -- --no-ai

# 2. Deterministic + optional AI polish (falls back cleanly if AI_API_KEY is unset)
npm run generate

# 3. Run the unit test suite
npm test
```

Open `dist/index.html` in any browser to inspect the rendered broadsheet locally.

---

## CLI Flags

Pass flags after `--` when invoking via `npm run generate`:

| Flag | Default | Description |
| :--- | :--- | :--- |
| `--no-ai` | `false` | Skip AI polish and output pure deterministic baseline prose |
| `--days=<n>` | `7` | Lookback window in days for pushed repos and commits |
| `--out=<dir>` | `dist` | Output directory for `factsheet.json`, `edition.json`, and `index.html` |
| `--username=<user>` | `KhannaSparsh0001` | GitHub username to analyze |

Example:

```bash
npm run generate -- --days=14 --no-ai --out=output
```

---

## Environment Variables

Copy `.env.example` to `.env` (loaded automatically by `src/env.js` without overriding existing shell variables):

```bash
cp .env.example .env
```

| Variable | Required | Default | Purpose |
| :--- | :--- | :--- | :--- |
| `GITHUB_TOKEN` | No | — | Raises GitHub REST API rate limit from `60` to `5,000` req/hr |
| `AI_API_KEY` | No | — | Enables bounded AI prose polish |
| `AI_BASE_URL` | No | `https://generativelanguage.googleapis.com/v1beta/openai` | Any OpenAI-compatible `/chat/completions` base URL |
| `AI_MODEL` | No | `gemini-2.5-flash` | Model ID sent to the completions endpoint |

---

## Output Artifacts

Every run writes to `dist/` (or `--out=<dir>`):

- **`factsheet.json`** — Raw deterministic metrics, clustered workstreams, signals, and baseline copy.
- **`edition.json`** — Final newspaper payload ready for portfolio consumption (`me/newspaper.html`):
  ```json
  {
    "generatedAt": "2026-12-05T19:37:44.001Z",
    "windowDays": 7,
    "mode": "deterministic",
    "username": "KhannaSparsh0001",
    "telemetry": {
      "publicRepos": 90,
      "commits": 20,
      "additions": 10751,
      "deletions": 284,
      "activeDays": 2,
      "topLanguage": "Rust"
    },
    "deltas": { "previousDate": "2026-12-04", "commitDelta": 4 },
    "signals": {},
    "dailyActivity": [],
    "domainBreakdown": [],
    "directoryFootprint": [],
    "pullQuote": null,
    "briefs": [],
    "manualDispatches": [],
    "wireItems": [],
    "leadStory": { "repo": "", "repoUrl": "", "headline": "", "subhead": "", "paragraphs": [], "stats": {} },
    "editorNote": "",
    "ledger": [],
    "topRepos": []
  }
  ```
- **`index.html`** — Standalone, mobile-responsive broadsheet HTML preview.
- **`feed.xml`** — RSS 2.0 feed of the latest and archived dispatches.
- **`archive/`** — Dated snapshots (`YYYY-MM-DD.json`) and `index.json` (up to 52 issues).

---

## Adding Custom News (Newsroom Issue Template)

To publish off-GitHub/private updates (**Desk Notes**) or suppress noisy repos/commits, open a GitHub Issue using the **Newsroom Dispatch / Edit** form (`.github/ISSUE_TEMPLATE/newsroom.yml` — auto-labeled `newsroom`), or paste this exact template:

```markdown
### Action

add-news

### Tag

PRIVATE

### Title or Target

Built local backtester v2

### Date

2026-12-18

### Summary

Benchmarked 10k ticks locally before public release.
```

| Action | `Title or Target` value | Effect |
| :--- | :--- | :--- |
| `add-news` | Headline for **Desk Notes** | Adds entry to `newsroom.json` & renders in `Desk Notes` |
| `remove-news` | Existing headline or `issue-<n>` | Removes matching dispatch from `newsroom.json` |
| `exclude-repo` | Repo name (`KhannaSparsh0001/repo`) | Hides repo from telemetry, lead story, ledger, & exchange |
| `exclude-commit` | Commit SHA (short or full) | Hides specific commit from analysis & ledger |

> Ready-to-paste examples for every action are in [`newsroom_issues_samples/`](./newsroom_issues_samples/).

---

## GitHub Actions Automation

Two workflows are included under `.github/workflows/`:

1. **`daily.yml`** — Runs `npm test` + `npm run generate` daily at `01:00 IST` (`19:30 UTC`), on manual `workflow_dispatch`, or on pushes to `src/**` / `newsroom.json`, then commits `dist/` to `main`.
2. **`newsroom.yml`** — Triggers on `newsroom`-labeled issues authored by `KhannaSparsh0001`, updates `newsroom.json` via `src/newsroom.js`, rebuilds `dist/`, commits & pushes to `main`, and closes the issue.

Optionally add `AI_API_KEY` in **Settings → Secrets and variables → Actions** for AI polish. Live JSON feed:
`https://raw.githubusercontent.com/KhannaSparsh0001/daily/main/dist/edition.json`

---

## Project Structure

```text
daily/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   └── newsroom.yml   # Structured Newsroom Issue Form
│   └── workflows/
│       ├── daily.yml      # Scheduled build & dist/ commit to main
│       └── newsroom.yml   # Issue-driven CMS bot
├── src/
│   ├── env.js             # Zero-dependency .env loader
│   ├── github.js          # GitHub REST API collector (repos, commits, diff stats)
│   ├── analyze.js         # Deterministic classifier, signals, charts, & baseline copy
│   ├── newsroom.js        # Issue Form parser & newsroom.json state updater
│   ├── polish.js          # Optional strictly-grounded AI prose polish + fallback
│   ├── renderHtml.js      # Mobile-ready broadsheet HTML renderer (Night Ink + Print)
│   ├── renderFeed.js      # RSS 2.0 feed generator
│   └── generate.js        # CLI entrypoint, archive writer, & pipeline orchestrator
├── test/
│   ├── analyze.test.js
│   ├── newsroom.test.js
│   ├── polish.test.js
│   └── renderHtml.test.js
├── newsroom_issues_samples/ # Ready-to-paste sample issue templates
├── newsroom.json
├── .env.example
└── package.json
```
