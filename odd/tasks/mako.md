# Mako — discovery and recorded playbook lab
Delivery: ask-on-risk · stacked-to-main (master) · local branches only until publication is authorized.
Proof: Node tests, web build, browser desktop/mobile; see docs/adr/0006-mako.md.

## Specs
S1 “tipo creamos un nombre mas unico algo como Mako me gusta” — Mako is the web product; firewall is a capability. Preserve the five Workbench tabs and existing machine interfaces.
S2 “me gusta los titulos grandes y la forma de los botones, añade alguna libreria pra iconos asi con estilo pixeleado” and “se muy AMBICIOSO con el diseño de la landing” — oversized editorial type, glass pills, pixel icon library, accessible desktop and mobile layouts.
S3 “animacion asi de pixeles para añadir a la web” and “mejora el hero quita los pixeles esos creo que no ayuda mucho” — replace the matrix with a fluid particle mako inspired by qSpsWXH5cBMfg4WG.mp4. A static illustration remains with motion reduced.
S4 “las playbooks deberian tener apartado fuera de la landing para probar que hagan testeos de los playbooks/tools y la q dependan mucho de la ia poner un ejemplo nomas” — separate searchable lab; run recorded inputs via existing API, label examples, never imply execution for prompts.
S5 “ahora mismo tenemos 10 playbooks necesitamos mas como 30 o mas” — accepted approach: 10 native entries and at least 20 distinct composed workflows. Show the actual steps and their evidence. Preserve R-IDENTITY, R-PRICE, R-LIQUIDITY and R-FREEZE-AUTHORITY.
S6 “haz unas specs/ADR bien completas asi no te pierdes aunque deja espacio para ser ambicioso” — document journeys, boundaries, tradeoffs and acceptance before code.

## Tasks
T1 S1–S6 inline: architecture and acceptance, structural readback complete; passive docs, no runnable RED.
T2 S1–S3 delegated: landing and motion; independent visual surface, visual check and web tsc passed.
T3 S4–S5 delegated: lab and recorded workflow tests; independent behavior, 3/3 offline tests passed.
T4 S1–S5 inline: route integration, branding, browser and suite checks passed; commit strategy pending.

## Log
L1 ok haz unas specs/ADR bien completas asi no te pierdes aunque deja espacio para ser ambicioso, se muy AMBICIOSO con el diseño de la landing, y empieza nomas las tengas
L2 Prior brief quoted in S1–S5. No remote publishing or signing. Engram mirror pending registration.
L3 Browser RED on 4173/#playbooks: section#playbooks present inside the original landing; no independent page. Route and title changes started.
L4 Browser GREEN: Mako hero and separate Playbooks page at 390×844 and 1440×900, no horizontal overflow. Mobile workflow 11 returned Replay complete. Five tabs, history, keyboard focus and still reduced-motion canvas verified. No console errors observed.
L5 npm test 222/222, npm run typecheck and npm run web:build passed. Nonblocking bigint JS fallback. No live proof claimed. Native assessment medium, under_budget after selecting intended paths and excluding pre-existing .atl/. No named high-risk item. Baseline 8190b1c. More than 400 changed lines; awaiting chain choice before commits.
L6 2026-12-14: PR encadenadas
L7 One branch per review unit, each based on the preceding branch. Revert in reverse order. No server changes or publishing.
1. feat/mako-experience: T1 + T3 recorded runner, definitions and tests. Offline HTTP proof: 3/3.
2. feat/mako-lab: T3 + T4 browser lab, routing and pixel glyphs. Browser proof: recorded workflow and navigation.
3. feat/mako-art: T2 shark renderer and scoped stylesheet. Visual proof in the assembled landing; not mounted alone.
4. feat/mako-landing: T2 + T4 switch landing, remove old matrix, update branding and README. Requires size:exception for replacement.
L8 Local stack: c5f8e42 (304 lines), 9dc8e2b (301), d8121fc (377); each medium/under_budget. Final T2/T4 integration is the commit containing this entry. No PR created. Full integration checks in L4–L5, not independent CI.
