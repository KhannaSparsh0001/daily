# daily

Zero-bloat, deterministic GitHub engineering newspaper generator for **KhannaSparsh0001**.

Analyzes real GitHub commits and diff stats to produce:
- `dist/factsheet.json` — 100% factual metrics, clustered workstreams, and diff stats
- `dist/edition.json` — structured newspaper payload for `me/newspaper.html`
- `dist/index.html` — standalone broadsheet HTML preview

## Requirements

- Node.js `>=20.0.0` (uses native `fetch`, `fs`, and `node:test` with zero runtime dependencies)

## Setup

Copy `.env.example` to `.env` if you want to configure optional tokens:

```bash
cp .env.example .env
```

- `GITHUB_TOKEN` *(optional)*: Raises GitHub REST API rate limit from 60 to 5,000 req/hr.
- `AI_API_KEY` *(optional)*: Enables bounded AI prose polish grounded in `factsheet.json`.

## Usage

```bash
# Pure deterministic run (inspect raw factsheet & baseline prose)
npm run generate -- --no-ai

# Deterministic + optional AI polish (falls back cleanly if AI_API_KEY is unset)
npm run generate

# Custom lookback window (default: 7 days)
npm run generate -- --days=14 --no-ai

# Run unit tests
npm test
```
