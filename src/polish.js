const DEFAULT_AI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
const DEFAULT_AI_MODEL = "gemini-2.5-flash";

const SYSTEM_PROMPT = `You are the senior copy editor for a terse, high-signal engineering broadsheet (think The Economist meets Hacker News).
STYLE RULES:
- Crisp, active verbs, dry editorial wit, zero marketing fluff or AI buzzwords (never use "revolutionize", "leverage", "delve", "exciting", "seamless").
- Cite concrete repo names, file paths, commit counts, and line diffs naturally.
STRICT GROUNDING RULE:
- Use ONLY facts, repository names, file paths, commit subjects, signals, and numbers present in the provided JSON factsheet.
- NEVER invent features, benchmarks, metrics, repositories, or technical details not in the factsheet.
- Return ONLY valid JSON with these exact keys:
  {
    "leadHeadline": "punchy newspaper headline, max 12 words",
    "leadSubhead": "1-sentence deck summarizing scope and diff",
    "leadParagraphs": ["paragraph 1: lead repo workstream & key changes", "paragraph 2: broader workspace cadence, signals, & secondary repos"],
    "editorNote": "1 crisp editorial observation referencing actual signals (cadenceLabel, buildMode, or hotspotFile)"
  }`;

/**
 * Strip optional markdown code fences and parse JSON.
 * @param {string} text
 */
function parseJsonResponse(text) {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Validate that AI output contains all required fields with expected types.
 * @param {any} payload
 */
function isValidPolishedCopy(payload) {
  if (!payload || typeof payload !== "object") return false;
  if (typeof payload.leadHeadline !== "string" || !payload.leadHeadline.trim()) return false;
  if (typeof payload.leadSubhead !== "string" || !payload.leadSubhead.trim()) return false;
  if (typeof payload.editorNote !== "string" || !payload.editorNote.trim()) return false;
  if (
    !Array.isArray(payload.leadParagraphs) ||
    payload.leadParagraphs.length !== 2 ||
    payload.leadParagraphs.some((p) => typeof p !== "string" || !p.trim())
  ) {
    return false;
  }
  return true;
}

/**
 * Build a compact grounded payload from factsheet.json for the LLM.
 * @param {any} factsheet
 */
function buildPromptPayload(factsheet) {
  return {
    username: factsheet.username,
    windowDays: factsheet.windowDays,
    telemetry: factsheet.telemetry,
    signals: factsheet.signals,
    manualDispatches: factsheet.manualDispatches || [],
    leadWorkstream: factsheet.leadWorkstream,
    otherWorkstreams: (factsheet.workstreams || []).slice(1, 5).map((ws) => ({
      repo: ws.repo,
      commitCount: ws.commitCount,
      additions: ws.additions,
      deletions: ws.deletions,
      primaryDomain: ws.primaryDomain,
      highlights: ws.highlights,
    })),
    recentLedger: (factsheet.ledger || []).slice(0, 10),
  };
}

/**
 * Optionally polish broadsheet prose using an OpenAI-compatible chat completions API.
 * Falls back cleanly to deterministic baseline copy if --no-ai is set, AI_API_KEY is missing,
 * or the API call/response fails.
 *
 * @param {any} factsheet
 * @param {{
 *   noAi?: boolean,
 *   apiKey?: string,
 *   baseUrl?: string,
 *   model?: string,
 *   fetchImpl?: typeof fetch
 * }} [options]
 */
export async function polishFactsheet(factsheet, options = {}) {
  const baseline = factsheet.baseline;

  if (options.noAi) {
    return { mode: "deterministic", copy: baseline };
  }

  if (!factsheet.telemetry || factsheet.telemetry.commits === 0) {
    return { mode: "deterministic", copy: baseline };
  }

  const apiKey = (options.apiKey ?? process.env.AI_API_KEY ?? "").trim();
  if (!apiKey) {
    console.info("[polish] AI_API_KEY not set; using deterministic baseline copy.");
    return { mode: "deterministic", copy: baseline };
  }

  const baseUrl = (options.baseUrl ?? process.env.AI_BASE_URL ?? DEFAULT_AI_BASE_URL).replace(
    /\/+$/,
    ""
  );
  const model = options.model ?? process.env.AI_MODEL ?? DEFAULT_AI_MODEL;
  const fetchImpl = options.fetchImpl ?? fetch;

  try {
    const response = await fetchImpl(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: `Write the broadsheet copy strictly from this factsheet:\n${JSON.stringify(
              buildPromptPayload(factsheet)
            )}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("Empty completion content");
    }

    const parsed = parseJsonResponse(content);
    if (!isValidPolishedCopy(parsed)) {
      throw new Error("Invalid polished copy schema");
    }

    return {
      mode: "deterministic+ai",
      copy: {
        leadHeadline: parsed.leadHeadline.trim(),
        leadSubhead: parsed.leadSubhead.trim(),
        leadParagraphs: parsed.leadParagraphs.map((p) => p.trim()),
        editorNote: parsed.editorNote.trim(),
      },
    };
  } catch (error) {
    console.warn(`[polish] AI polish failed (${error.message}); falling back to deterministic baseline.`);
    return { mode: "deterministic", copy: baseline };
  }
}
