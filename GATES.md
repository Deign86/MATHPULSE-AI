# Gates: Indigo Day design system in DESIGN.md

Scope: record the chosen palette D (Indigo Day), typography, icon, depth and motion rules in `DESIGN.md`. No app screens or tokens change. Checks use `$SP` (session scratchpad) and `@google/design.md`.

- [x] G1: DESIGN.md has no lint errors
  CHECK: npx --yes @google/design.md lint DESIGN.md 2>/dev/null | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log('errors='+JSON.parse(s).summary.errors))"
  EXPECT: errors=0
  EVIDENCE: 2026-12-28, output `errors=0`

- [x] G2: The Tailwind v4 export emits colors (light and dark), fonts, text sizes and radii
  CHECK: npx --yes @google/design.md export --format css-tailwind DESIGN.md > $SP/export.css && node -e "const s=require('fs').readFileSync(process.env.SP+'/export.css','utf8');console.log(['--color-primary:','--color-dark-primary:','--font-','--text-','--radius-'].filter(k=>s.includes(k)).length+' of 5')"
  EXPECT: 5 of 5
  EVIDENCE: 2026-12-28, output `5 of 5`

- [x] G3: Every text and background pair in both themes reaches 4.5:1
  CHECK: node $SP/check-design.mjs contrast
  EXPECT: failures=0
  EVIDENCE: 2026-12-28, output `pairs=61 min=5.06 failures=0`

- [x] G4: Every color in DESIGN.md appears on the mood board, or is a listed derived shade
  CHECK: node $SP/check-design.mjs board
  EXPECT: unmatched=0
  EVIDENCE: 2026-12-28, output `colors=35 unmatched=0`

- [x] G5: Rules from the previous DESIGN.md that still apply are kept
  CHECK: node $SP/check-design.mjs kept
  EXPECT: missing=0
  EVIDENCE: 2026-12-28, output `checked=20 missing=0`

- [x] G6: No app source changed
  CHECK: git status --porcelain | grep -vE " (DESIGN|GATES).md$" | wc -l | tr -d " "
  EXPECT: 0
  EVIDENCE: 2026-12-28, output `0`
