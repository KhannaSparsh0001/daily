import test from "node:test";
import assert from "node:assert/strict";
import { applyNewsroomAction, parseIssueFormBody } from "../src/newsroom.js";

test("parseIssueFormBody parses GitHub Issue Form markdown and ignores _No response_", () => {
  const body = `### Action

add-news

### Tag

PRIVATE

### Title or Target

Built local backtester v2

### Date

_No response_

### Summary

Benchmarked 10k ticks locally before release.`;

  const parsed = parseIssueFormBody(body);
  assert.deepEqual(parsed, {
    action: "add-news",
    tag: "PRIVATE",
    target: "Built local backtester v2",
    date: "",
    summary: "Benchmarked 10k ticks locally before release.",
  });
});

test("applyNewsroomAction handles add-news, remove-news, exclude-repo, and exclude-commit", () => {
  let state = { dispatches: [], excludedRepos: [], excludedShas: [] };

  const added = applyNewsroomAction(
    state,
    {
      action: "add-news",
      tag: "MILESTONE",
      target: "Shipped v1",
      date: "2026-12-08",
      summary: "First milestone.",
    },
    { issueNumber: 42 }
  );
  state = added.state;
  assert.equal(state.dispatches.length, 1);
  assert.equal(state.dispatches[0].id, "issue-42");

  const exRepo = applyNewsroomAction(state, {
    action: "exclude-repo",
    target: "KhannaSparsh0001/scratch",
  });
  state = exRepo.state;
  assert.deepEqual(state.excludedRepos, ["KhannaSparsh0001/scratch"]);

  const exSha = applyNewsroomAction(state, {
    action: "exclude-commit",
    target: "ABC1234",
  });
  state = exSha.state;
  assert.deepEqual(state.excludedShas, ["abc1234"]);

  const removed = applyNewsroomAction(state, {
    action: "remove-news",
    target: "Shipped v1",
  });
  assert.equal(removed.state.dispatches.length, 0);
});

test("applyNewsroomAction throws on invalid action or missing target", () => {
  assert.throws(
    () => applyNewsroomAction({}, { action: "unknown", target: "x" }),
    /Unsupported newsroom action/
  );
  assert.throws(
    () => applyNewsroomAction({}, { action: "add-news", target: "" }),
    /Missing required field/
  );
});
