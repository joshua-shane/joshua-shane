// Unit tests for the pure profile helpers. Run: node --test scripts/lib.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeLangShares, statsSVG, activitySVG, activityBlock, applyCommitCache, contributionCalendarSVG } from "./lib.mjs";

const looksLikeSvg = (s) => s.trimStart().startsWith("<svg") && s.trimEnd().endsWith("</svg>");

test("computeLangShares normalizes to percentages", () => {
  const r = computeLangShares({ TypeScript: 3, JavaScript: 1, Python: 1 });
  assert.equal(r[0].name, "TypeScript");
  assert.equal(r[0].pct, 60);
  assert.equal(r.length, 3);
});

test("computeLangShares respects limit and empty input", () => {
  assert.deepEqual(computeLangShares({}), []);
  assert.equal(computeLangShares({ A: 5, B: 3, C: 2 }, 2).length, 2);
});

test("statsSVG renders provided numbers in both themes", () => {
  for (const theme of ["dark", "light"]) {
    const svg = statsSVG({ commits: 71, repos: 13, stars: 1 }, theme);
    assert.ok(looksLikeSvg(svg), "valid svg wrapper");
    assert.match(svg, />71</);
    assert.match(svg, />13</);
    assert.match(svg, /prefers-reduced-motion/);
    assert.ok(!/NaN|undefined|\[object/.test(svg), "no leaked values");
  }
});

test("activitySVG sorts top repos and clamps to 8", () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ name: `r${i}`, commits: i + 1 }));
  const svg = activitySVG(rows, "dark");
  assert.ok(looksLikeSvg(svg));
  assert.equal((svg.match(/class="bar/g) || []).length, 8);
  assert.match(svg, />12</); // highest value present
});

test("activitySVG handles empty input without crashing", () => {
  const svg = activitySVG([], "light");
  assert.ok(looksLikeSvg(svg));
});

test("activityBlock wraps markdown in stable markers", () => {
  const md = activityBlock([
    { name: "risklens", full_name: "joshua-shane/risklens", language: "Python", pushed_at: "2026-12-19T00:00:00Z" },
  ]);
  assert.ok(md.startsWith("<!--ACTIVITY:START-->"));
  assert.ok(md.endsWith("<!--ACTIVITY:END-->"));
  assert.match(md, /\[risklens\]\(https:\/\/github\.com\/joshua-shane\/risklens\)/);
});

test("applyCommitCache keeps last-known-good values on failure", () => {
  const cache = { risklens: 16, "dep-gate": 6 };
  const { effective, cache: next } = applyCommitCache(
    [{ name: "risklens", commits: null }, { name: "dep-gate", commits: 7 }, { name: "new-repo", commits: 3 }],
    cache,
  );
  assert.deepEqual(effective, [
    { name: "risklens", commits: 16 }, // fallback to cache
    { name: "dep-gate", commits: 7 },   // fresh wins
    { name: "new-repo", commits: 3 },   // new value
  ]);
  assert.equal(next.risklens, 16);
  assert.equal(next["dep-gate"], 7);
  assert.equal(next["new-repo"], 3);
});

test("applyCommitCache yields 0 when neither fresh nor cached", () => {
  const { effective } = applyCommitCache([{ name: "ghost", commits: null }], {});
  assert.deepEqual(effective, [{ name: "ghost", commits: 0 }]);
});

test("contributionCalendarSVG renders one cell per day with totals", () => {
  const days = Array.from({ length: 21 }, (_, i) => ({ d: `2026-01-${String(i + 1).padStart(2, "0")}`, c: i % 12 }));
  const svg = contributionCalendarSVG(days, "dark");
  assert.ok(looksLikeSvg(svg));
  assert.equal((svg.match(/class="cell/g) || []).length, 21);
  assert.ok(!/NaN|undefined|\[object/.test(svg));
  const total = days.reduce((s, d) => s + d.c, 0);
  assert.ok(svg.includes(`${total} contributions`));
});


