// Repo integrity validator for the profile. Run: node scripts/validate.mjs
// Catches: malformed/truncated SVGs, README asset links that don't exist, and script syntax errors.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
const fail = (msg) => { console.error("  ✗ " + msg); failures++; };
const ok = (msg) => console.log("  ✓ " + msg);

// 1. SVG well-formedness (stack-based tag balance) + no leaked values.
function checkSvg(file) {
  const src = readFileSync(file, "utf8");
  if (!src.trim()) return fail(`${file}: empty`);
  if (!/^\s*(<\?xml[\s\S]*?\?>\s*)?<svg/.test(src)) return fail(`${file}: does not start with <svg>`);
  if (!src.trimEnd().endsWith("</svg>")) return fail(`${file}: does not end with </svg>`);
  if (/NaN|undefined|\[object Object\]/.test(src)) return fail(`${file}: contains leaked value`);
  const stack = [];
  const re = /<(\/?)([A-Za-z][\w:.-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g;
  let m;
  while ((m = re.exec(src))) {
    const [, closing, name, , selfClose] = m;
    if (selfClose) continue;
    if (closing) {
      if (stack.pop() !== name) return fail(`${file}: mismatched </${name}>`);
    } else stack.push(name);
  }
  if (stack.length) return fail(`${file}: unclosed <${stack[stack.length - 1]}>`);
}

const assets = join(root, "assets");
const svgs = readdirSync(assets).filter((f) => f.endsWith(".svg"));
for (const f of svgs) checkSvg(join(assets, f));
ok(`${svgs.length} SVGs well-formed`);

// 2. README relative asset references must exist.
const readme = readFileSync(join(root, "README.md"), "utf8");
const refs = new Set();
for (const m of readme.matchAll(/(?:src|srcset)="([^"]+)"/g)) {
  for (const part of m[1].split(",")) {
    const url = part.trim().split(/\s+/)[0];
    if (url && !/^https?:/.test(url) && !url.startsWith("#")) refs.add(url);
  }
}
let missing = 0;
for (const r of refs) if (!existsSync(join(root, r))) { fail(`README references missing asset: ${r}`); missing++; }
ok(`${refs.size} README asset refs resolve${missing ? "" : " (all present)"}`);

// 3. Scripts parse.
const scripts = readdirSync(join(root, "scripts")).filter((f) => f.endsWith(".mjs") && !f.endsWith(".test.mjs"));
for (const f of scripts) {
  try { execFileSync(process.execPath, ["--check", join(root, "scripts", f)], { stdio: "pipe" }); }
  catch (e) { fail(`scripts/${f}: syntax error`); }
}
ok(`${scripts.length} scripts pass node --check`);

console.log(failures ? `\nFAILED (${failures})` : "\nAll checks passed.");
process.exit(failures ? 1 : 0);
