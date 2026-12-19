// Regenerate profile stats SVGs + latest-activity block from the GitHub API.
// Dependency-free (Node 18+ global fetch). Uses only api.github.com.
// Public data only: the ephemeral Actions GITHUB_TOKEN is repo-scoped and 404s on
// sibling repos, so it is intentionally NOT used. Optionally set PROFILE_TOKEN (a PAT)
// to raise rate limits; unauthenticated (~60 req/hr) is enough for one run.
const USER = process.env.PROFILE_USER || "joshua-shane";
const API = process.env.GITHUB_API_URL || "https://api.github.com";
const PAT = process.env.PROFILE_TOKEN || "";        // optional PAT: unlocks sibling-repo reads at higher limits
const ACTIONS = process.env.GITHUB_TOKEN || "";     // repo-scoped; fine for public user listing, NOT for sibling repos
const base = { "User-Agent": "profile-updater", "Accept": "application/vnd.github+json" };
const hdr = (tok) => ({ ...base, ...(tok ? { "Authorization": `Bearer ${tok}` } : {}) });
// Listing (public user repos) works with any token and avoids the shared-IP 403.
const getList = async (path) => {
  const res = await fetch(`${API}${path}`, { headers: hdr(PAT || ACTIONS) });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res;
};
// Sibling-repo commit/language reads: use a PAT if present, else unauthenticated
// (the repo-scoped Actions token 404s on other repos). Failures are skipped gracefully.
const getPub = async (path) => {
  const res = await fetch(`${API}${path}`, { headers: hdr(PAT) });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res;
};

const repos = (await (await getList(`/users/${USER}/repos?per_page=100&type=public&sort=pushed`)).json())
  .filter((r) => r.name !== USER && !r.fork);

let stars = 0, forks = 0, commits = 0;
const langBytes = {};
const repoCommits = [];
for (const r of repos) {
  stars += r.stargazers_count;
  forks += r.forks_count;
  try {
    const c = await getPub(`/repos/${r.full_name}/commits?per_page=1`);
    const last = (c.headers.get("link") || "").match(/page=(\d+)>; rel="last"/);
    const rc = last ? Number(last[1]) : 0;
    commits += rc;
    if (rc > 0) repoCommits.push({ name: r.name, commits: rc });
    const langs = await (await getPub(`/repos/${r.full_name}/languages`)).json();
    for (const [k, v] of Object.entries(langs)) langBytes[k] = (langBytes[k] || 0) + v;
  } catch (err) {
    console.error(`warn: skipped ${r.name}: ${err.message}`);
  }
}

const R = 52, C = 2 * Math.PI * R;
const ring = (cx, value, maxRef, label, theme) => {
  const frac = Math.max(0.06, Math.min(value / maxRef, 1));
  const off = (C * (1 - frac)).toFixed(1);
  const track = theme === "dark" ? `stroke="#ffffff" stroke-opacity=".10"` : `stroke="#000000" stroke-opacity=".08"`;
  const numFill = theme === "dark" ? "#f5f5f7" : "#1d1d1f";
  const labFill = theme === "dark" ? "#a1a1aa" : "#6e6e73";
  return `  <g transform="translate(${cx},120)">
    <circle r="${R}" fill="none" ${track} stroke-width="10"/>
    <circle class="arc" r="${R}" fill="none" stroke="url(#g)" stroke-width="10" stroke-linecap="round"
      stroke-dasharray="${C.toFixed(1)}" style="--from:${C.toFixed(1)};--to:${off}" transform="rotate(-90)"/>
    <text y="10" text-anchor="middle" fill="${numFill}" font-size="34" font-weight="600">${value}</text>
    <text y="92" text-anchor="middle" fill="${labFill}" font-size="14" letter-spacing="2">${label}</text>
  </g>`;
};

const svg = (theme) => {
  const [g0, g1, g2] = theme === "dark" ? ["#6366f1", "#22d3ee", "#d946ef"] : ["#6366f1", "#0891b2", "#c026d3"];
  const desc = `${repos.length} public repositories, ${commits} commits, ${stars} stars.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="250" viewBox="0 0 1000 250" role="img" aria-labelledby="t d">
  <title id="t">GitHub statistics</title>
  <desc id="d">${desc}</desc>
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${g0}"/><stop offset=".5" stop-color="${g1}"/><stop offset="1" stop-color="${g2}"/></linearGradient>
    <style>
      text{font-family:-apple-system,'SF Pro Display',Inter,Helvetica,Arial,sans-serif}
      .arc{stroke-dashoffset:var(--to);animation:draw 1.6s cubic-bezier(.2,.7,.2,1) both}
      @keyframes draw{from{stroke-dashoffset:var(--from)}to{stroke-dashoffset:var(--to)}}
      @media (prefers-reduced-motion: reduce){.arc{animation:none}}
    </style>
  </defs>
${ring(200, commits, 100, "COMMITS", theme)}
${ring(500, repos.length, 20, "REPOSITORIES", theme)}
${ring(800, stars, 10, "STARS", theme)}
</svg>
`;
};

const { writeFileSync, readFileSync } = await import("node:fs");
writeFileSync("assets/stats-dark.svg", svg("dark"));
writeFileSync("assets/stats-light.svg", svg("light"));

// commits-by-repository activity chart (top 8), same real data
const esc = (s) => s.replace(/&/g, "&amp;");
const topRepos = repoCommits.sort((a, b) => b.commits - a.commits).slice(0, 8);
const activity = (theme) => {
  const t = theme === "dark"
    ? { lbl: "#d4d4d8", val: "#a1a1aa", track: `fill="#ffffff" fill-opacity=".06"`, head: "#f5f5f7", g: ["#6366f1", "#22d3ee", "#d946ef"] }
    : { lbl: "#3a3a3c", val: "#6e6e73", track: `fill="#000000" fill-opacity=".05"`, head: "#1d1d1f", g: ["#6366f1", "#0891b2", "#c026d3"] };
  const max = Math.max(1, ...topRepos.map((r) => r.commits));
  const x0 = 170, maxW = 680, rowH = 30, gap = 14, top = 54;
  const H = top + topRepos.length * (rowH + gap) + 16;
  let body = "";
  topRepos.forEach((r, i) => {
    const y = top + i * (rowH + gap);
    const w = Math.max(6, Math.round((r.commits / max) * maxW));
    body += `  <text x="150" y="${y + 20}" text-anchor="end" fill="${t.lbl}" font-size="15">${esc(r.name)}</text>\n`
      + `  <rect x="${x0}" y="${y}" width="${maxW}" height="${rowH}" rx="8" ${t.track}/>\n`
      + `  <rect class="bar d${i}" x="${x0}" y="${y}" width="${w}" height="${rowH}" rx="8" fill="url(#g)"/>\n`
      + `  <text x="${x0 + w + 12}" y="${y + 20}" fill="${t.val}" font-size="14">${r.commits}</text>\n`;
  });
  const delays = topRepos.map((_, i) => `.d${i}{animation-delay:${(i * 0.09).toFixed(2)}s}`).join("");
  const desc = topRepos.map((r) => `${r.name} ${r.commits}`).join(", ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${H}" viewBox="0 0 1000 ${H}" role="img" aria-labelledby="t d">
  <title id="t">Commits by repository</title>
  <desc id="d">Top repositories by commit count: ${desc}.</desc>
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${t.g[0]}"/><stop offset=".5" stop-color="${t.g[1]}"/><stop offset="1" stop-color="${t.g[2]}"/></linearGradient>
    <style>text{font-family:-apple-system,'SF Pro Display',Inter,Helvetica,Arial,sans-serif}
    .bar{transform-box:fill-box;transform-origin:left center;transform:scaleX(0);animation:grow 1.2s cubic-bezier(.2,.7,.2,1) both}
    ${delays}
    @keyframes grow{to{transform:scaleX(1)}}
    @media (prefers-reduced-motion: reduce){.bar{transform:scaleX(1);animation:none}}</style>
  </defs>
  <text x="150" y="30" text-anchor="end" fill="${t.head}" font-size="16" font-weight="600">Commits</text>
${body}</svg>
`;
};
writeFileSync("assets/activity-dark.svg", activity("dark"));
writeFileSync("assets/activity-light.svg", activity("light"));

const recent = repos.slice(0, 4).map((r) => {
  const d = (r.pushed_at || "").slice(0, 10);
  return `- **[${r.name}](https://github.com/${r.full_name})** — ${r.language || "n/a"} · updated ${d}`;
}).join("\n");
const block = `<!--ACTIVITY:START-->\n${recent}\n<!--ACTIVITY:END-->`;
try {
  const md = readFileSync("README.md", "utf8");
  const next = md.replace(/<!--ACTIVITY:START-->[\s\S]*?<!--ACTIVITY:END-->/, block);
  if (next !== md) writeFileSync("README.md", next);
} catch (e) { console.error("README update skipped:", e.message); }

console.log(`stats: ${repos.length} repos, ${commits} commits, ${stars} stars, ${forks} forks`);
