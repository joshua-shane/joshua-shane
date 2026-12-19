// Regenerate profile stats SVGs + latest-activity block from the GitHub API.
// Dependency-free (Node 18+ global fetch). Uses only api.github.com.
// GITHUB_TOKEN is optional (raises rate limits); all data shown is public.
const USER = process.env.PROFILE_USER || "joshua-shane";
const API = process.env.GITHUB_API_URL || "https://api.github.com";
// Public data only. The ephemeral Actions GITHUB_TOKEN is repo-scoped and 404s on
// sibling repos, so it is intentionally NOT used here. Optionally set PROFILE_TOKEN
// (a PAT) to raise rate limits; unauthenticated (~60 req/hr) is enough for one run.
const TOKEN = process.env.PROFILE_TOKEN || "";
const H = {
  "User-Agent": "profile-updater",
  "Accept": "application/vnd.github+json",
  ...(TOKEN ? { "Authorization": `Bearer ${TOKEN}` } : {}),
};
const get = async (path) => {
  const res = await fetch(`${API}${path}`, { headers: H });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return res;
};

// public repos (profile repo excluded)
const repos = (await (await get(`/users/${USER}/repos?per_page=100&type=public&sort=pushed`)).json())
  .filter((r) => r.name !== USER && !r.fork);

let stars = 0, forks = 0, commits = 0;
const langBytes = {};
for (const r of repos) {
  stars += r.stargazers_count;
  forks += r.forks_count;
  // commit count via Link header last page; tolerate per-repo API hiccups
  try {
    const c = await get(`/repos/${r.full_name}/commits?per_page=1`);
    const link = c.headers.get("link") || "";
    const last = link.match(/page=(\d+)>; rel="last"/);
    commits += last ? Number(last[1]) : 0;
    const langs = await (await get(`/repos/${r.full_name}/languages`)).json();
    for (const [k, v] of Object.entries(langs)) langBytes[k] = (langBytes[k] || 0) + v;
  } catch (err) {
    console.error(`warn: skipped ${r.name}: ${err.message}`);
  }
}

const top = Object.entries(langBytes).sort((a, b) => b[1] - a[1]).slice(0, 3);
const total = top.reduce((s, [, v]) => s + v, 0) || 1;
const bars = top.map(([name, v]) => ({ name, pct: Math.round((v / total) * 100) }));

const svg = (theme) => {
  const c = theme === "dark"
    ? { card: `fill="#ffffff" fill-opacity=".04" stroke="#ffffff" stroke-opacity=".10"`, big: "#f5f5f7", cap: "#a1a1aa", lbl: "#d4d4d8", pct: "#a1a1aa", track: `fill="#ffffff" fill-opacity=".08"`, g: "#6366f1|#22d3ee|#d946ef" }
    : { card: `fill="#ffffff" fill-opacity=".7" stroke="#000000" stroke-opacity=".06"`, big: "#1d1d1f", cap: "#6e6e73", lbl: "#3a3a3c", pct: "#6e6e73", track: `fill="#000000" fill-opacity=".06"`, g: "#6366f1|#0891b2|#c026d3" };
  const [g0, g1, g2] = c.g.split("|");
  const maxW = 560;
  const rows = bars.map((b, i) => {
    const y = 200 + i * 44;
    const w = Math.max(8, Math.round((b.pct / 100) * maxW));
    return `    <text class="lbl" x="120" y="${y + 12}">${b.name}</text>
    <rect x="260" y="${y}" width="${maxW}" height="14" rx="7" ${c.track}/>
    <rect class="bar b${i + 1}" x="260" y="${y}" width="${w}" height="14" rx="7" fill="url(#bar)"/>
    <text class="pct" x="900" y="${y + 12}" text-anchor="end">${b.pct}%</text>`;
  }).join("\n");
  const langNames = bars.map((b) => b.name).join(", ");
  const desc = `${repos.length} public repositories, ${commits} commits, ${bars.length} core languages. Language share: ${bars.map((b) => `${b.name} ${b.pct}%`).join(", ")}.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="340" viewBox="0 0 1000 340" role="img" aria-labelledby="t d">
  <title id="t">GitHub statistics</title>
  <desc id="d">${desc}</desc>
  <defs>
    <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${g0}"/><stop offset=".5" stop-color="${g1}"/><stop offset="1" stop-color="${g2}"/></linearGradient>
    <style>
      .n{font-family:-apple-system,'SF Pro Display',Inter,Helvetica,Arial,sans-serif}
      .big{fill:${c.big};font-size:46px;font-weight:600}
      .cap{fill:${c.cap};font-size:15px;letter-spacing:2px}
      .lbl{fill:${c.lbl};font-size:17px}
      .pct{fill:${c.pct};font-size:15px}
      .bar{transform-box:fill-box;transform-origin:left center;transform:scaleX(0);animation:grow 1.6s cubic-bezier(.2,.7,.2,1) forwards}
      .b2{animation-delay:.25s}.b3{animation-delay:.5s}
      @keyframes grow{to{transform:scaleX(1)}}
      @media (prefers-reduced-motion: reduce){.bar{transform:scaleX(1);animation:none}}
    </style>
  </defs>
  <rect x="8" y="8" width="984" height="324" rx="28" ${c.card}/>
  <g class="n" text-anchor="middle">
    <text class="big" x="200" y="100">${repos.length}</text><text class="cap" x="200" y="132">REPOSITORIES</text>
    <text class="big" x="500" y="100">${commits}</text><text class="cap" x="500" y="132">COMMITS</text>
    <text class="big" x="800" y="100">${bars.length}</text><text class="cap" x="800" y="132">CORE LANGUAGES</text>
  </g>
  <g class="n">
${rows}
  </g>
</svg>
`;
};

const { writeFileSync, readFileSync } = await import("node:fs");
writeFileSync("assets/stats-dark.svg", svg("dark"));
writeFileSync("assets/stats-light.svg", svg("light"));

// latest activity: 4 most recently pushed repos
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

console.log(`stats: ${repos.length} repos, ${commits} commits, ${stars} stars, ${forks} forks, langs=${bars.map((b) => `${b.name} ${b.pct}%`).join(", ")}`);
