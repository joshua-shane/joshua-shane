// Unit tests for the pure profile helpers. Run: node --test scripts/lib.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeLangShares, statsSVG, activitySVG, activityBlock } from "./lib.mjs";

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
