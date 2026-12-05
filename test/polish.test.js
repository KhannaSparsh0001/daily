import test from "node:test";
import assert from "node:assert/strict";
import { polishFactsheet } from "../src/polish.js";

const SAMPLE_FACTSHEET = {
  username: "KhannaSparsh0001",
  windowDays: 7,
  telemetry: { commits: 2, additions: 50, deletions: 10, activeDays: 1, topLanguage: "Rust" },
  leadWorkstream: { repo: "KhannaSparsh0001/yantradesk", commitCount: 2 },
  workstreams: [],
  ledger: [],
  baseline: {
    leadHeadline: "Baseline Headline",
    leadSubhead: "Baseline subhead.",
    leadParagraphs: ["Para one.", "Para two."],
    editorNote: "Baseline note.",
  },
};

test("polishFactsheet returns deterministic baseline when noAi is true", async () => {
  const result = await polishFactsheet(SAMPLE_FACTSHEET, {
    noAi: true,
    apiKey: "dummy-key",
  });
  assert.equal(result.mode, "deterministic");
  assert.deepEqual(result.copy, SAMPLE_FACTSHEET.baseline);
});

test("polishFactsheet falls back cleanly when AI_API_KEY is missing", async () => {
  const result = await polishFactsheet(SAMPLE_FACTSHEET, { apiKey: "" });
  assert.equal(result.mode, "deterministic");
  assert.deepEqual(result.copy, SAMPLE_FACTSHEET.baseline);
});

test("polishFactsheet parses fenced JSON from OpenAI-compatible response", async () => {
  const mockFetch = async () => ({
    ok: true,
    json: async () => ({
      choices: [
        {
          message: {
            content:
              '```json\n{"leadHeadline":"Yantradesk Ships Core Engine","leadSubhead":"Two commits updated 50 lines.","leadParagraphs":["First grounded para.","Second grounded para."],"editorNote":"Focused on Rust."}\n```',
          },
        },
      ],
    }),
  });

  const result = await polishFactsheet(SAMPLE_FACTSHEET, {
    apiKey: "test-key",
    fetchImpl: mockFetch,
  });

  assert.equal(result.mode, "deterministic+ai");
  assert.equal(result.copy.leadHeadline, "Yantradesk Ships Core Engine");
  assert.equal(result.copy.leadParagraphs.length, 2);
});

test("polishFactsheet falls back to baseline on invalid AI JSON", async () => {
  const mockFetch = async () => ({
    ok: true,
    json: async () => ({
      choices: [{ message: { content: '{"leadHeadline":"Incomplete"}' } }],
    }),
  });

  const result = await polishFactsheet(SAMPLE_FACTSHEET, {
    apiKey: "test-key",
    fetchImpl: mockFetch,
  });

  assert.equal(result.mode, "deterministic");
  assert.deepEqual(result.copy, SAMPLE_FACTSHEET.baseline);
});
