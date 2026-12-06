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
GitHub REST API
   │
   ▼
src/github.js       ──► Fetches active repos, authored commits, & top 20 commit diffs
   │
   ▼
src/analyze.js      ──► Classifies commits, clusters workstreams, scores lead story
   │                    Produces 100% factual factsheet.json + baseline prose
   ▼
src/polish.js       ──► Optional OpenAI-compatible polish (strictly grounded, or --no-ai)
   │
   ▼
src/renderHtml.js   ──► Renders standalone broadsheet index.html + edition.json
```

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

Every run writes three files to `dist/` (or `--out=<dir>`):

- **`factsheet.json`** — Raw deterministic metrics, clustered workstreams, impact scores, and baseline copy for inspection/debugging.
- **`edition.json`** — Clean newspaper payload ready for portfolio consumption (`me/newspaper.html`):
  ```json
  {
    "generatedAt": "2026-12-05T19:37:44.001Z",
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
    "wireItems": [],
    "leadStory": { "repo": "", "repoUrl": "", "headline": "", "subhead": "", "paragraphs": [], "stats": {} },
    "editorNote": "",
    "ledger": [],
    "topRepos": []
  }
  ```
- **`index.html`** — Standalone, dependency-free broadsheet HTML preview.

---

## Project Structure

```text
daily/
├── src/
│   ├── env.js          # Zero-dependency .env loader
│   ├── github.js       # GitHub REST API collector (repos, commits, diff stats)
│   ├── analyze.js      # Deterministic classifier, workstream clusterer, & baseline copy
│   ├── polish.js       # Optional strictly-grounded AI prose polish + fallback
│   ├── renderHtml.js   # Standalone broadsheet HTML renderer
│   └── generate.js     # CLI entrypoint & pipeline orchestrator
├── test/
│   ├── analyze.test.js
│   ├── polish.test.js
│   └── renderHtml.test.js
├── .env.example
└── package.json
```
