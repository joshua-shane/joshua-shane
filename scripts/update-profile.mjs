// Regenerate profile stats/activity SVGs + the latest-activity block from the GitHub API.
// Dependency-free (Node 18+ global fetch). Only api.github.com is used.
// Public data: the repo-scoped Actions GITHUB_TOKEN 404s on sibling repos, so sibling
// reads go unauthenticated (or via an optional PROFILE_TOKEN PAT). Failures are graceful.
import { statsSVG, activitySVG, activityBlock } from "./lib.mjs";

const USER = process.env.PROFILE_USER || "joshua-shane";
const API = process.env.GITHUB_API_URL || "https://api.github.com";
const PAT = process.env.PROFILE_TOKEN || "";
const ACTIONS = process.env.GITHUB_TOKEN || "";
const base = { "User-Agent": "profile-updater", "Accept": "application/vnd.github+json" };
const hdr = (tok) => ({ ...base, ...(tok ? { "Authorization": `Bearer ${tok}` } : {}) });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function fetchWithRetry(path, tok, tries = 3) {
  for (let i = 0; i < tries; i++) {
    const res = await fetch(`${API}${path}`, { headers: hdr(tok) });
    if (res.status === 403 || res.status === 429) {
      const reset = Number(res.headers.get("x-ratelimit-reset") || 0);
      const wait = reset ? Math.min((reset * 1000 - Date.now()) + 1000, 30_000) : 1500 * (i + 1);
      if (i < tries - 1) { await sleep(Math.max(500, wait)); continue; }
    }
    if (!res.ok) throw new Error(`${res.status} ${path}`);
    return res;
  }
  throw new Error(`exhausted ${path}`);
}
const getList = (p) => fetchWithRetry(p, PAT || ACTIONS); // listing works with any token
const getPub = (p) => fetchWithRetry(p, PAT);             // sibling repos: PAT or unauth

const repos = (await (await getList(`/users/${USER}/repos?per_page=100&type=public&sort=pushed`)).json())
  .filter((r) => r.name !== USER && !r.fork);

if (!Array.isArray(repos) || repos.length === 0) {
  console.error("error: no repositories returned; aborting without overwriting assets");
  process.exit(1);
}

let stars = 0, commits = 0;
const repoCommits = [];
for (const r of repos) {
  stars += r.stargazers_count;
  try {
    const c = await getPub(`/repos/${r.full_name}/commits?per_page=1`);
    const last = (c.headers.get("link") || "").match(/page=(\d+)>; rel="last"/);
    const rc = last ? Number(last[1]) : 0;
    commits += rc;
    if (rc > 0) repoCommits.push({ name: r.name, commits: rc });
  } catch (err) {
    console.error(`warn: commits skipped for ${r.name}: ${err.message}`);
  }
}

const { writeFileSync, readFileSync } = await import("node:fs");
writeFileSync("assets/stats-dark.svg", statsSVG({ commits, repos: repos.length, stars }, "dark"));
writeFileSync("assets/stats-light.svg", statsSVG({ commits, repos: repos.length, stars }, "light"));
writeFileSync("assets/activity-dark.svg", activitySVG(repoCommits, "dark"));
writeFileSync("assets/activity-light.svg", activitySVG(repoCommits, "light"));

try {
  const md = readFileSync("README.md", "utf8");
  const next = md.replace(/<!--ACTIVITY:START-->[\s\S]*?<!--ACTIVITY:END-->/, activityBlock(repos));
  if (next !== md) writeFileSync("README.md", next);
} catch (e) { console.error("README update skipped:", e.message); }

console.log(`stats: ${repos.length} repos, ${commits} commits, ${stars} stars`);
