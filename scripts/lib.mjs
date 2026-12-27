// Pure, side-effect-free helpers for the profile generator.
// Kept separate from update-profile.mjs so they can be unit-tested without network.

export function computeLangShares(langBytes, limit = 3) {
  const entries = Object.entries(langBytes).sort((a, b) => b[1] - a[1]).slice(0, limit);
  const total = entries.reduce((s, [, v]) => s + v, 0);
  if (!total) return [];
  return entries.map(([name, v]) => ({ name, pct: Math.round((v / total) * 100) }));
}

// Resolve per-repo commit counts against a previous cache so a transient API
// failure (403/429) keeps the last known-good value instead of dropping to 0.
// results: [{ name, commits: number|null }]  cache: { [name]: number }
// Returns { effective: [{ name, commits }], cache: {...}, changed: boolean }.
export function applyCommitCache(results, cache = {}) {
  const next = { ...cache };
  let changed = false;
  const effective = results.map((r) => {
    const fresh = Number.isFinite(r.commits) ? r.commits : null;
    if (fresh !== null) {
      if (next[r.name] !== fresh) { next[r.name] = fresh; changed = true; }
      return { name: r.name, commits: fresh };
    }
    // fetch failed: reuse cached value if we have one, else 0
    return { name: r.name, commits: Number.isFinite(next[r.name]) ? next[r.name] : 0 };
  });
  return { effective, cache: next, changed };
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const PALETTE = {
  dark: { grad: ["#6366f1", "#22d3ee", "#d946ef"], card: `fill="#ffffff" fill-opacity=".045" stroke="#ffffff" stroke-opacity=".10"`, num: "#f5f5f7", cap: "#a1a1aa", lbl: "#d4d4d8", val: "#a1a1aa", track: `fill="#ffffff" fill-opacity=".06"`, head: "#f5f5f7" },
  light: { grad: ["#6366f1", "#0891b2", "#c026d3"], card: `fill="#ffffff" fill-opacity=".85" stroke="#000000" stroke-opacity=".07"`, num: "#1d1d1f", cap: "#6e6e73", lbl: "#3a3a3c", val: "#6e6e73", track: `fill="#000000" fill-opacity=".05"`, head: "#1d1d1f" },
};
const FONT = "-apple-system,'SF Pro Display',Inter,Helvetica,Arial,sans-serif";

// Animated stat rings (commits / repositories / stars).
export function statsSVG({ commits, repos, stars }, theme = "dark") {
  const t = PALETTE[theme] || PALETTE.dark;
  const R = 52, C = 2 * Math.PI * R;
  const ring = (cx, value, maxRef, label) => {
    const frac = Math.max(0.06, Math.min(value / maxRef, 1));
    const off = (C * (1 - frac)).toFixed(1);
    return `  <g transform="translate(${cx},120)">
    <circle r="${R}" fill="none" ${theme === "dark" ? `stroke="#ffffff" stroke-opacity=".10"` : `stroke="#000000" stroke-opacity=".08"`} stroke-width="10"/>
    <circle class="arc" r="${R}" fill="none" stroke="url(#g)" stroke-width="10" stroke-linecap="round"
      stroke-dasharray="${C.toFixed(1)}" style="--from:${C.toFixed(1)};--to:${off}" transform="rotate(-90)"/>
    <text y="10" text-anchor="middle" fill="${t.num}" font-size="34" font-weight="600">${value}</text>
    <text y="92" text-anchor="middle" fill="${t.cap}" font-size="14" letter-spacing="2">${label}</text>
  </g>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="250" viewBox="0 0 1000 250" role="img" aria-labelledby="t d">
  <title id="t">GitHub statistics</title>
  <desc id="d">${repos} public repositories, ${commits} commits, ${stars} stars.</desc>
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.grad[0]}"/><stop offset=".5" stop-color="${t.grad[1]}"/><stop offset="1" stop-color="${t.grad[2]}"/></linearGradient>
    <style>text{font-family:${FONT}}
      .arc{stroke-dashoffset:var(--to);animation:draw 1.6s cubic-bezier(.2,.7,.2,1) both}
      @keyframes draw{from{stroke-dashoffset:var(--from)}to{stroke-dashoffset:var(--to)}}
      @media (prefers-reduced-motion: reduce){.arc{animation:none}}</style>
  </defs>
${ring(200, commits, 100, "COMMITS")}
${ring(500, repos, 20, "REPOSITORIES")}
${ring(800, stars, 10, "STARS")}
</svg>
`;
}

// Animated commits-by-repository bar chart (top 8).
export function activitySVG(repoCommits, theme = "dark") {
  const t = PALETTE[theme] || PALETTE.dark;
  const top = [...repoCommits].sort((a, b) => b.commits - a.commits).slice(0, 8);
  const max = Math.max(1, ...top.map((r) => r.commits));
  const x0 = 170, maxW = 680, rowH = 30, gap = 14, top0 = 54;
  const H = top0 + top.length * (rowH + gap) + 16;
  let body = "";
  top.forEach((r, i) => {
    const y = top0 + i * (rowH + gap);
    const w = Math.max(6, Math.round((r.commits / max) * maxW));
    body += `  <text x="150" y="${y + 20}" text-anchor="end" fill="${t.lbl}" font-size="15">${esc(r.name)}</text>\n`
      + `  <rect x="${x0}" y="${y}" width="${maxW}" height="${rowH}" rx="8" ${t.track}/>\n`
      + `  <rect class="bar d${i}" x="${x0}" y="${y}" width="${w}" height="${rowH}" rx="8" fill="url(#g)"/>\n`
      + `  <text x="${x0 + w + 12}" y="${y + 20}" fill="${t.val}" font-size="14">${r.commits}</text>\n`;
  });
  const delays = top.map((_, i) => `.d${i}{animation-delay:${(i * 0.09).toFixed(2)}s}`).join("");
  const desc = top.map((r) => `${r.name} ${r.commits}`).join(", ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="${H}" viewBox="0 0 1000 ${H}" role="img" aria-labelledby="t d">
  <title id="t">Commits by repository</title>
  <desc id="d">Top repositories by commit count: ${desc}.</desc>
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${t.grad[0]}"/><stop offset=".5" stop-color="${t.grad[1]}"/><stop offset="1" stop-color="${t.grad[2]}"/></linearGradient>
    <style>text{font-family:${FONT}}
    .bar{transform-box:fill-box;transform-origin:left center;transform:scaleX(0);animation:grow 1.2s cubic-bezier(.2,.7,.2,1) both}
    ${delays}
    @keyframes grow{to{transform:scaleX(1)}}
    @media (prefers-reduced-motion: reduce){.bar{transform:scaleX(1);animation:none}}</style>
  </defs>
  <text x="150" y="30" text-anchor="end" fill="${t.head}" font-size="16" font-weight="600">Commits</text>
${body}</svg>
`;
}

// Markdown block for the "Latest activity" section.
export function activityBlock(recentRepos) {
  const lines = recentRepos.slice(0, 4).map((r) =>
    `- **[${r.name}](https://github.com/${r.full_name})** — ${r.language || "n/a"} · updated ${(r.pushed_at || "").slice(0, 10)}`);
  return `<!--ACTIVITY:START-->\n${lines.join("\n")}\n<!--ACTIVITY:END-->`;
}

// Self-hosted GitHub-style contribution calendar. days: [{ d:"YYYY-MM-DD", c:number }]
// ordered column-major (week by week, Sun..Sat). No third-party service.
export function contributionCalendarSVG(days, theme = "dark") {
  const ramp = theme === "dark"
    ? ["#16161d", "#312a55", "#4c3a8c", "#7c5cd6", "#c084fc"]
    : ["#eaeef2", "#d6c9f5", "#b794f0", "#8b5cf6", "#6d28d9"];
  const ink = theme === "dark" ? "#c7c7cc" : "#57606a";
  const lvl = (c) => c <= 0 ? 0 : c <= 3 ? 1 : c <= 6 ? 2 : c <= 9 ? 3 : 4;
  const pitch = 14, size = 11, left = 34, top = 30;
  const weeks = Math.ceil(days.length / 7);
  const W = left + weeks * pitch + 10;
  const H = top + 7 * pitch + 34;
  let cells = "";
  days.forEach((day, i) => {
    const col = Math.floor(i / 7), row = i % 7;
    const x = left + col * pitch, y = top + row * pitch;
    cells += `<rect class="cell w${col}" x="${x}" y="${y}" width="${size}" height="${size}" rx="2" fill="${ramp[lvl(day.c)]}"><title>${day.d}: ${day.c}</title></rect>`;
  });
  const delays = Array.from({ length: weeks }, (_, i) => `.w${i}{animation-delay:${(i * 0.012).toFixed(3)}s}`).join("");
  const total = days.reduce((s, d) => s + d.c, 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t d">
  <title id="t">Contribution calendar</title>
  <desc id="d">${total} contributions across the last year.</desc>
  <style>text{font-family:${FONT};font-size:11px;fill:${ink}}
    .cell{transform-box:fill-box;transform-origin:center;animation:pop .4s ease-out both}
    ${delays}
    @keyframes pop{from{opacity:0;transform:scale(.4)}to{opacity:1;transform:scale(1)}}
    @media (prefers-reduced-motion: reduce){.cell{animation:none}}</style>
  <text x="${left}" y="18">${total} contributions · last 12 months</text>
  <text x="0" y="${top + 1 * pitch + 9}">Mon</text>
  <text x="0" y="${top + 3 * pitch + 9}">Wed</text>
  <text x="0" y="${top + 5 * pitch + 9}">Fri</text>
  ${cells}
  <g>
    <text x="${left}" y="${top + 7 * pitch + 16}">Less</text>
    ${ramp.map((c, k) => `<rect x="${left + 40 + k * 15}" y="${top + 7 * pitch + 7}" width="${size}" height="${size}" rx="2" fill="${c}"/>`).join("")}
    <text x="${left + 40 + 5 * 15 + 4}" y="${top + 7 * pitch + 16}">More</text>
  </g>
</svg>
`;
}

