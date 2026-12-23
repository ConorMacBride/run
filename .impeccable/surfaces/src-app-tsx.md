---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/components/Chart.tsx","src/components/Settings.tsx"]
---

# Pace chart

- **Mode:** Operate. **Scope:** the whole app: chart, opened row, settings page.
- **Audience and job:** the owner, a runner with a phone in one hand, finding the pace a goal finish time needs without typing.
- **Proof:** exact arithmetic. One row per 1 sec of pace, or 0.1 of speed; exact figures to two decimals in an opened row.
- **States:** closed, opened (one at a time), jumped to a round time, first visit, returning visit, opened from a shared link, only one distance on, storage unavailable.
- **Remembers:** distance, unit, enabled distances, and the open row and scroll position per distance.
- **Constraints:** plain ground with a little colour; light and dark follow the device, no switch in the app; no long scrolling to find a time; phone first, centred column on desktop; WCAG AA.
- **Rounding:** list pace is exact; finish times round up to the next second; needed and estimated paces round down to a tenth, speeds up to the next 0.01, and treadmill settings up to the next 0.1.
- **PB estimate:** Riegel, T2 = T1 x (D2 / D1)^1.06, always labelled an estimate, with the marathon caveat.
- **Distances:** 5K, 10K, half and marathon on; 1 mile, 3K, 15K, 10 miles and 50K off. At least one stays on.
- **Out:** splits, custom distances, accounts, track distances, theme switch.
- **Approved sketches:** `.impeccable/mocks/decision/{list,open,settings}-{light,dark}.html`

## Direction contract

- **THESIS:** A pace table read like a running track: every second of pace is a lane, and round goal times are lines painted across it. It refuses the calculator form and the plain settings-style list.
- **OWN-WORLD:** Plain white or near-black ground, wide lane lines, Archivo set slightly expanded with tabular figures. Track red belongs only to the goal: the opened lane, the painted goal lines and the current jump time. Everything else is neutral ink.
- **STORY:** The runner jumps to a round time, sees which lane gets in under it, and opens that lane for exact figures and what it is worth at other distances.
- **FIRST VIEWPORT:** Distance name, unit switch and settings on top; two column labels that state the rounding; full-width lanes with finish time left and pace right, pace largest; the jump strip and distance tabs under the thumb.
- **FORM:** Track lanes, position 3 on the ordered list, adapted by the owner to a plain ground. seed:1539bee095654268
- **FINISH:** "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
