# Contributing

Thanks for taking an interest in my profile repository. This repo is intentionally
small: a README, self-hosted animated SVG assets, and GitHub Actions automation.

## Working locally

The automation and checks are dependency-free (Node 18+):

```bash
node --test scripts/lib.test.mjs   # unit tests for the SVG/markdown generators
node scripts/validate.mjs          # SVG integrity, README asset links, script syntax
```

Both must pass before a change is merged (they run in CI too).

## Conventions

- **Assets** live in `assets/` as `<name>-light.svg` / `<name>-dark.svg` pairs, rendered
  via `<picture>` in the README. Keep each under ~100 KB, include `<title>`/`<desc>`, and
  respect `prefers-reduced-motion`.
- **Scripts** live in `scripts/`. Pure, testable logic goes in `lib.mjs`.
- **Commits** follow [Conventional Commits](https://www.conventionalcommits.org/)
  (`feat:`, `fix:`, `docs:`, `test:`, `ci:`, `chore:`).
- Use only real, verifiable data — no invented metrics or projects.
