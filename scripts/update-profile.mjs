// Regenerate profile stats/activity SVGs + the latest-activity block from the GitHub API.
// Dependency-free (Node 18+ global fetch). Only api.github.com is used.
// Public data: the repo-scoped Actions GITHUB_TOKEN 404s on sibling repos, so sibling
// reads go unauthenticated (or via an optional PROFILE_TOKEN PAT). Failures are graceful.
import { statsSVG, activitySVG, activityBlock, applyCommitCache, contributionCalendarSVG } from "./lib.mjs";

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

const { writeFileSync, readFileSync, existsSync } = await import("node:fs");

let cache = {};
try { if (existsSync("assets/.cache.json")) cache = JSON.parse(readFileSync("assets/.cache.json", "utf8")).commits || {}; }
catch (e) { console.error("warn: unreadable cache, starting fresh:", e.message); }

let stars = 0;
const results = [];
for (const r of repos) {
  stars += r.stargazers_count;
  try {
    const c = await getPub(`/repos/${r.full_name}/commits?per_page=1`);
    const last = (c.headers.get("link") || "").match(/page=(\d+)>; rel="last"/);
    results.push({ name: r.name, commits: last ? Number(last[1]) : 0 });
  } catch (err) {
    console.error(`warn: commits unavailable for ${r.name} (${err.message}); using cache`);
    results.push({ name: r.name, commits: null });
  }
}

const { effective, cache: nextCache } = applyCommitCache(results, cache);
const commits = effective.reduce((s, r) => s + r.commits, 0);
const repoCommits = effective.filter((r) => r.commits > 0);

writeFileSync("assets/stats-dark.svg", statsSVG({ commits, repos: repos.length, stars }, "dark"));
writeFileSync("assets/stats-light.svg", statsSVG({ commits, repos: repos.length, stars }, "light"));
writeFileSync("assets/activity-dark.svg", activitySVG(repoCommits, "dark"));
writeFileSync("assets/activity-light.svg", activitySVG(repoCommits, "light"));
writeFileSync("assets/.cache.json", JSON.stringify({ commits: nextCache, updatedAt: new Date().toISOString() }, null, 2) + "\n");

// Contribution calendar needs the user's GraphQL scope; only refresh when a PAT is provided.
if (PAT) {
  try {
    const res = await fetch(`${API}/graphql`, {
      method: "POST",
      headers: { ...hdr(PAT), "Content-Type": "application/json" },
      body: JSON.stringify({ query: `query{user(login:"${USER}"){contributionsCollection{contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}` }),
    });
    const j = await res.json();
    const weeks = j?.data?.user?.contributionsCollection?.contributionCalendar?.weeks;
    if (weeks) {
      const days = weeks.flatMap((w) => w.contributionDays.map((d) => ({ d: d.date, c: d.contributionCount })));
      writeFileSync("assets/contributions-dark.svg", contributionCalendarSVG(days, "dark"));
      writeFileSync("assets/contributions-light.svg", contributionCalendarSVG(days, "light"));
    } else { console.error("warn: calendar response had no weeks; leaving committed calendar"); }
  } catch (e) { console.error("warn: contribution calendar skipped:", e.message); }
} else {
  console.log("no PROFILE_TOKEN: keeping committed contribution calendar");
}

try {
  const md = readFileSync("README.md", "utf8");
  const next = md.replace(/<!--ACTIVITY:START-->[\s\S]*?<!--ACTIVITY:END-->/, activityBlock(repos));
  if (next !== md) writeFileSync("README.md", next);
} catch (e) { console.error("README update skipped:", e.message); }

console.log(`stats: ${repos.length} repos, ${commits} commits, ${stars} stars`);
