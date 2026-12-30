"""Generate Rithikasri-style custom project card SVGs for the profile README.

Each card: 410x210, JetBrains Mono, dark frame with accent corner ticks,
project name + language chip, uppercase tagline, a bespoke mini-visualization,
two description lines, footer chips. Output: assets/cards/card-<repo>.svg
Run: python tools/make_cards.py
"""

from __future__ import annotations

from pathlib import Path
from xml.sax.saxutils import escape

BG = "#0d1117"
FRAME = "#30363d"
ACCENT = "#0A84FF"
TEXT = "#e6edf3"
MUTED = "#8b949e"
DIM = "#f5f5f7"

FONT = ".mono { font-family: 'JetBrains Mono','Fira Code',ui-monospace,Consolas,monospace; }"

PROJECTS = [
    {
        "name": "risklens",
        "lang": "Python",
        "tagline": "EXPLAINABLE REAL-TIME UPI FRAUD SCORING",
        "desc": ["<100ms p95 decisions with SHAP reasons and", "Merkle-tree tamper-evident audit log."],
        "chips": "XGBoost · SHAP · Redis · FastAPI",
        "viz": "risklens",
    },
    {
        "name": "fxguard",
        "lang": "Python",
        "tagline": "SECURE CURRENCY EXCHANGE · FRAUD & AML",
        "desc": ["Double-entry ledger, rate cross-validation,", "structuring/mule rules + anomaly model."],
        "chips": "FastAPI · Postgres · IsolationForest",
        "viz": "fxguard",
    },
    {
        "name": "croppilot",
        "lang": "Python",
        "tagline": "CROP RECOMMENDATION & YIELD FORECAST",
        "desc": ["22-crop classifier (99.5% macro-F1) chained", "to log-target yield regression + SHAP."],
        "chips": "sklearn · XGBoost · Streamlit",
        "viz": "croppilot",
    },
    {
        "name": "Nextraf",
        "lang": "Python",
        "tagline": "OFFLINE EDGE-AI CROWD & VEHICLE INTELLIGENCE",
        "desc": ["YOLO via ExecuTorch on Raspberry Pi 5 —", "counts and alerts only, never footage."],
        "chips": "Edge AI · Privacy-first · XNNPACK",
        "viz": "nextraf",
    },
    {
        "name": "dep-gate",
        "lang": "TypeScript",
        "tagline": "DEPENDENCY VULNERABILITY GATE",
        "desc": ["Lockfile parsing for 7 ecosystems, CVSS via", "OSV.dev, license risk, expiring allowlists."],
        "chips": "OSV · SARIF · zero runtime deps",
        "viz": "depgate",
    },
    {
        "name": "secretguard",
        "lang": "TypeScript",
        "tagline": "FORMAT-AWARE SECRET SCANNER",
        "desc": ["32 validated detectors, fingerprint", "baselining, Windows-native pre-commit hooks."],
        "chips": "SARIF · entropy · hooks",
        "viz": "secretguard",
    },
]


def _viz(kind: str) -> str:
    """Per-project mini visualization inside the panel (20,68)-(390,126)."""
    if kind == "risklens":  # decision gauge: approve/review/block bands + score needle
        return f"""
  <rect x="20" y="68" width="370" height="58" fill="#090c10" stroke="{FRAME}" stroke-width="1"/>
  <rect x="36" y="104" width="130" height="10" fill="{ACCENT}" opacity="0.25"/>
  <rect x="170" y="104" width="110" height="10" fill="{ACCENT}" opacity="0.55"/>
  <rect x="284" y="104" width="90" height="10" fill="{ACCENT}" opacity="0.95"/>
  <path d="M 262 116 L 262 84" stroke="{DIM}" stroke-width="2"/>
  <circle cx="262" cy="84" r="4" fill="{DIM}"/>
  <text x="36" y="82" fill="{MUTED}" class="mono" font-size="9">APPROVE</text>
  <text x="170" y="82" fill="{MUTED}" class="mono" font-size="9">REVIEW</text>
  <text x="292" y="82" fill="{MUTED}" class="mono" font-size="9">BLOCK</text>
  <path d="M 36 96 L 70 92 L 104 94 L 140 86 L 176 90 L 212 78 L 248 82" stroke="{ACCENT}" stroke-width="1.5" fill="none" stroke-dasharray="4 3"/>"""
    if kind == "fxguard":  # balanced double-entry bars
        return f"""
  <rect x="20" y="68" width="370" height="58" fill="#090c10" stroke="{FRAME}" stroke-width="1"/>
  <text x="36" y="82" fill="{MUTED}" class="mono" font-size="9">DEBIT</text>
  <text x="228" y="82" fill="{MUTED}" class="mono" font-size="9">CREDIT</text>
  <rect x="36" y="88" width="150" height="9" fill="{ACCENT}" opacity="0.9"/>
  <rect x="36" y="101" width="118" height="9" fill="{ACCENT}" opacity="0.55"/>
  <rect x="36" y="114" width="32" height="6" fill="{MUTED}"/>
  <rect x="228" y="88" width="150" height="9" fill="{DIM}" opacity="0.85"/>
  <rect x="228" y="101" width="118" height="9" fill="{DIM}" opacity="0.5"/>
  <rect x="228" y="114" width="32" height="6" fill="{MUTED}"/>
  <path d="M 205 88 L 205 118" stroke="{FRAME}" stroke-width="1" stroke-dasharray="3 3"/>"""
    if kind == "croppilot":  # probability bars for crops
        return f"""
  <rect x="20" y="68" width="370" height="58" fill="#090c10" stroke="{FRAME}" stroke-width="1"/>
  <text x="36" y="84" fill="{MUTED}" class="mono" font-size="9">rice</text>
  <rect x="90" y="76" width="252" height="9" fill="{ACCENT}" opacity="0.95"/>
  <text x="36" y="100" fill="{MUTED}" class="mono" font-size="9">jute</text>
  <rect x="90" y="92" width="66" height="9" fill="{ACCENT}" opacity="0.55"/>
  <text x="36" y="116" fill="{MUTED}" class="mono" font-size="9">coffee</text>
  <rect x="90" y="108" width="28" height="9" fill="{ACCENT}" opacity="0.3"/>
  <path d="M 350 76 L 350 117" stroke="{FRAME}" stroke-width="1"/>
  <text x="356" y="84" fill="{DIM}" class="mono" font-size="9">94%</text>"""
    if kind == "nextraf":  # detection boxes over a scene grid
        return f"""
  <rect x="20" y="68" width="370" height="58" fill="#090c10" stroke="{FRAME}" stroke-width="1"/>
  <rect x="40" y="78" width="26" height="34" fill="none" stroke="{ACCENT}" stroke-width="1.5"/>
  <rect x="76" y="82" width="24" height="30" fill="none" stroke="{ACCENT}" stroke-width="1.5"/>
  <rect x="110" y="78" width="26" height="34" fill="none" stroke="{ACCENT}" stroke-width="1.5"/>
  <text x="40" y="126" fill="{MUTED}" class="mono" font-size="8">p:0.91</text>
  <rect x="220" y="84" width="88" height="26" fill="none" stroke="{DIM}" stroke-width="1.5" stroke-dasharray="4 3"/>
  <text x="226" y="100" fill="{DIM}" class="mono" font-size="9">vehicle 0.88</text>
  <circle cx="356" cy="90" r="10" fill="none" stroke="{ACCENT}" stroke-width="1.5"/>
  <text x="356" y="94" text-anchor="middle" fill="{DIM}" class="mono" font-size="9">12</text>
  <text x="340" y="122" fill="{MUTED}" class="mono" font-size="8">ROI</text>"""
    if kind == "depgate":  # dependency tree with a flagged node
        return f"""
  <rect x="20" y="68" width="370" height="58" fill="#090c10" stroke="{FRAME}" stroke-width="1"/>
  <text x="36" y="84" fill="{DIM}" class="mono" font-size="9">package.json</text>
  <path d="M 44 88 L 44 96 L 70 96" stroke="{MUTED}" stroke-width="1" fill="none"/>
  <path d="M 44 88 L 44 110 L 70 110" stroke="{MUTED}" stroke-width="1" fill="none"/>
  <text x="74" y="99" fill="{MUTED}" class="mono" font-size="9">lodash 4.17.15</text>
  <rect x="196" y="90" width="52" height="12" fill="{ACCENT}" opacity="0.2" stroke="{ACCENT}" stroke-width="1"/>
  <text x="222" y="99" text-anchor="middle" fill="{DIM}" class="mono" font-size="8">CVSS 9.1</text>
  <text x="74" y="113" fill="{MUTED}" class="mono" font-size="9">express 4.18.2</text>
  <path d="M 290 99 L 320 99" stroke="{ACCENT}" stroke-width="1.5"/>
  <text x="326" y="102" fill="{ACCENT}" class="mono" font-size="10">GATE: FAIL</text>"""
    # secretguard: scanned line with masked match
    return f"""
  <rect x="20" y="68" width="370" height="58" fill="#090c10" stroke="{FRAME}" stroke-width="1"/>
  <text x="36" y="84" fill="{MUTED}" class="mono" font-size="9">config.ts:14</text>
  <text x="36" y="100" fill="{DIM}" class="mono" font-size="9">AWS_SECRET = </text>
  <rect x="140" y="90" width="120" height="13" fill="{ACCENT}" opacity="0.25" stroke="{ACCENT}" stroke-width="1"/>
  <text x="146" y="100" fill="{DIM}" class="mono" font-size="9">AKIA****REDACTED</text>
  <text x="280" y="100" fill="{ACCENT}" class="mono" font-size="9">detector:aws</text>
  <text x="36" y="118" fill="{MUTED}" class="mono" font-size="9">32 detectors · entropy · fingerprint baseline</text>"""


def card_svg(p: dict) -> str:
    return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 410 210" width="410" height="210">
  <style>{FONT}</style>
  <rect x="1" y="1" width="408" height="208" fill="{BG}" stroke="{FRAME}" stroke-width="1.5"/>
  <path d="M 1 13 L 1 1 L 13 1" fill="none" stroke="{ACCENT}" stroke-width="2"/>
  <path d="M 397 209 L 409 209 L 409 197" fill="none" stroke="{ACCENT}" stroke-width="2"/>
  <text x="20" y="34" fill="{TEXT}" class="mono" font-size="18" font-weight="700">{escape(p['name'])}</text>
  <rect x="330" y="18" width="60" height="20" fill="#161b22" stroke="{FRAME}" stroke-width="1"/>
  <text x="360" y="32" text-anchor="middle" fill="{ACCENT}" class="mono" font-size="10">{escape(p['lang'])}</text>
  <text x="20" y="54" fill="{MUTED}" class="mono" font-size="10" letter-spacing="1">{escape(p['tagline'])}</text>
  {_viz(p['viz'])}
  <text x="20" y="150" fill="{TEXT}" class="mono" font-size="11">{escape(p['desc'][0])}</text>
  <text x="20" y="168" fill="{TEXT}" class="mono" font-size="11">{escape(p['desc'][1])}</text>
  <text x="20" y="192" fill="{MUTED}" class="mono" font-size="9.5">{escape(p['chips'])}</text>
  <text x="390" y="192" text-anchor="end" fill="{ACCENT}" class="mono" font-size="10">repo -&gt;</text>
</svg>"""


def main() -> None:
    out = Path(__file__).resolve().parents[1] / "assets" / "cards"
    out.mkdir(parents=True, exist_ok=True)
    for p in PROJECTS:
        (out / f"card-{p['viz']}.svg").write_text(card_svg(p), encoding="utf-8")
        print("wrote", f"card-{p['viz']}.svg")


if __name__ == "__main__":
    main()
