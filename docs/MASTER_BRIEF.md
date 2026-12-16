# Master brief — presentation upgrade (December 2026)

Four phases from the "React and Capacitor iOS" master brief, done in order on the current
checkout. Decisions taken with the user before starting:

- The assistant button moves from floating into the header (supersedes the earlier
  "don't touch the floating assistant button" instruction).
- The brief's palette is applied (dark `#0A0A0A`/`#161616`, warm light `#F6F4EF`/`#FFFEFA`).
- Each phase is committed locally once its checks pass; nothing is pushed or deployed.

Evidence lives in `marketing/master-brief/` (git-ignored): `before/` is the baseline sweep at
375 × 812 (EN/AR × dark/light, 13 screens each, from the pre-change build), `after1/` the
same sweep after Phase 1, `wip/` working captures.

## Phase 1 — Visual system, Home and daily workflows

**Active chain confirmed.** `main.jsx` renders `EditorialHome` (`editorial.jsx`) for `today`;
`client/Today.jsx` is not mounted. Bottom navigation has one `MovingIndicator`;
`GlassTabSelector.jsx` is used for in-page tabs only. Coach pages are lazy with idle prefetch.

**Tokens (`tokens.css`).** The brief's palette for both themes (`--bg`, `--card`,
`--surface-inset`, `--surface-raised`, `--text`/`--primary`, `--on-primary`, `--muted`,
`--line`, `--green`, `--accent-name`). Radii: controls 12, cards 16, dialogs 22, new
`--radius-hero` 20. Body 16 px, `--press-scale` .985, new `--font-numeric`
(`ui-rounded` where the system has it). Variable names, the theme switch, `editorial-v1`
migration and the four macro colours are unchanged. `theme-color` and the boot screen use the
new canvas colours.

**Cascade.** The square corners came from `editorial.css` (`.primary/.secondary`, inputs,
cards, modal, notices, calendar) and `product-refinements.css` (Home hero). Those owning rules
now read the tokens; no new global stylesheet, no `!important`. The 11 px monospace captions
(eyebrows, section labels, streak pill) use the sans face at 12 px.

**Screens.**

| Surface | Before | After |
| --- | --- | --- |
| Assistant | Floating 54 px button, hid itself when it would cover something | An `Ask Avalen` button in the header (`AvalenAssistant` renders its trigger into a header slot through a portal; the dialog stays mounted outside the header, which becomes inert under full-screen chat). Escape returns focus to it. |
| Home | Generic line “Your coach. Your plan. Your pace.”; bordered Customize pill; hero button 48 px | Tagline removed; Customize is a quiet text action; Start Workout 52 px and fully above the tab bar at 375 × 812 and at 320 × 640 |
| Nutrition | Subtitle “Your coach’s plan. Your daily progress.”; empty diary showed Log food, Add food and Log your first meal | Subtitle removed; an empty diary has one Log food (plus Photo meal) and an explanatory empty state; Add food returns once the diary has entries |
| Train calendar | Selected day filled; completed and scheduled days both a dot | Today outlined (`aria-current="date"`), selected filled, completed shows a check; descriptions translated |
| Coach Home | Start review plus a second filled “Review check-in” in the queue | When the to-do list is shown, the queue’s actions are secondary: one filled Start review |
| Assign program | A native `<select>` of names | A searchable radio list keyed by client id, with email (or programme · joined date) as the second line; the chosen recipient is repeated above Confirm assignment. Payload unchanged (`applyProgramTemplate(d, clientId, …)`). |
| Business | — | Already stacks amount, status and date on phones; unchanged |

**Moved actions.** Assistant: bottom-right floating → header, before Search/Notifications.
Nothing else moved; Add food is hidden only while the diary is empty (Log food above does the
same thing).

**Gate 1 — taps** (`tests/master-brief.spec.js`, all measured):

| Start | Result | Taps |
| --- | --- | --- |
| Home, session assigned today | Logger open | 1 |
| Home, paused draft | Workout resumed | 1 |
| Logger, valid unchanged set | Set saved, “Log set 2” shown | 1 |
| Nutrition, empty diary | Add food sheet | 1 |
| Client, tab bar visible | Coach chat | 1 |
| Coach Home, queue visible | Review mode | 1 |

Same-name recipients: two “Jordan Williams” with different ids; the second is chosen; only
its programme changes and both ids remain.

**Checks run (Phase 1).** `pnpm build` ok. `pnpm test`: 238 passed, 0 failed, 13 skipped
(Postgres-only). Browser (Chrome): 115 of 115 across `master-brief`, `design-system`,
`home-layout`, `nutrition-home`, `branding`, `programme-builder`, `functional-review`,
`essential-flows`, `november-audit`, `signature-flows`, `motion-language`, `wearables`,
`wearables-off`, `editorial-flow`, `reference-design`, `glass-navigation`, `visual-polish`,
`premium-polish`, `flows`. Sweep at 375 × 812 (EN/AR × dark/light, 52 screens): 0 errors,
0 horizontal overflow, 0 assistant overlaps; the remaining Latin text in Arabic is EGP,
InstaPay, Paymob, an email address, "English", JSON, RPE/RIR (as before).

**Not verified in Phase 1.** WebKit and a real iPhone; text zoom (Phase 4).
**Undo.** `git revert` the Phase 1 commit.

## Phase 2 — Interactive sample and a direct coach connection

**Entry chain traced.** Connected: `AccountGate` → `AuthWelcome` (first screen for anyone
not signed in) → role / client details / code → `App` with `avalen.intake.open` →
`IntakeFlow`. Device preview: `App` → `Welcome` (until `data.onboarded`) → join modal (code
00000) → `IntakeFlow`. `?preview=welcome` only re-shows the preview welcome; the sample is not
tied to it.

**The sample (`SampleDemo.jsx`, `sample-demo.css`).** A `useReducer` component with only
sample values: step, weight, reps, logged set, meal added, recovery horizon. Three steps
(Log one set · Add a sample meal · Explore recovery) and a recap that lists only what was
actually tried. Same header (Back · “1 of 3” · Skip), a “Sample data” label and one bottom
action in a fixed position; the sheet keeps one height on phones. A press that arrives within
350 ms of the action changing (Log set → Continue) is ignored, so a double tap can’t log and
advance. Reuses `MacroRing` (new optional `identity`, so sample rings never share animation
state with real ones) and the recovery `Body`/`Segments`/`Legend` (now also exported as
`RecoveryBody`/`RecoverySegments`/`RecoveryLegend`; the live map is unchanged). No `update`,
`runAction`, timer, food log, draft, permission, file, PDF, analytics event or request.
`avalen.ui.demo.v1` (`skipped`/`completed`) is written only on Skip, close or finish; if
storage is blocked it is kept in memory.

**Where it appears.** Connected welcome: Let’s go (unchanged), then “Try a workout” and “I have
a coach code” (straight to the client sign-up, step 2 of 3, then the code). Preview welcome:
the same two, where the coach-code path is the existing join modal. Client More: “Try the
sample workout” (replay; ends with Back to Home). Connect to my coach hands off to the real
path and marks nothing as joined, onboarded or seen; the walkthrough and check-in gating are
untouched.

**Intake handoff.** Measured frame by frame (`tests/.mb-frames-intake.mjs`, Vite, 375 × 812):

| | Before | After |
| --- | --- | --- |
| Join → intake | Home visible, intake slides 812 → 0 px over ~400 ms while its first question fades and slides 28 px | One change: the first frame after joining shows the intake at 0 px with the first question fully drawn |
| Leave intake | — | Home is on screen the next frame (no blank frame, no extra screen) |

`IntakeFlow` takes `handoff` (from joining or `avalen.intake.open`) to skip the sheet slide;
from Home it still slides up. The first question no longer animates; later steps do (one
animation per change). Questions, validation, submission, receipt and PDF are unchanged.

**Payments.** Avalen has coach-to-client invoices (Paymob/manual) and no Avalen software
subscription in this checkout, so no offer was touched.

**Proposed experiment (existing signals only, not built).** Compare newly connected clients who
opened the sample with those who didn’t: (1) share logging a real set within 24 h of joining —
from the account’s creation time and its first stored workout set (server records);
(2) seven-day return — not measurable today: no sign-in or open events are stored;
(3) eligible payer conversion — from coach invoices marked paid. Sample interactions are not
recorded anywhere, so whether someone opened the sample is also not available without new
telemetry; this is reported as a gap rather than added.

## Phase 3 — Motion, haptics and handoffs

Each defect was reproduced with per-frame sampling (`requestAnimationFrame` in test code)
before the change and re-checked after it. Automated checks live in
`tests/master-brief-motion.spec.js`.

| Defect | Owner | Before | After |
| --- | --- | --- | --- |
| Empty set slots highlighted | `WorkoutLogger.jsx` row class | `s?.id === saved?.id` was `undefined === undefined` for every empty slot | `saved?.id != null && s?.id === saved.id && !s.skipped`: zero rows before input, exactly one after an acknowledged save, zero after it expires or after Undo |
| Next button turns green after a save | `SetEditor justLogged` | The new editor for set 2 got `set-just-logged` | Prop no longer passed; the next button stays neutral and correctly numbered |
| Save confirmation | `.logger-feedback` | “Set 1 saved · Set 2 is ready”, plus a second untranslated live region | “Set 1 saved · 62.5 kg × 10”, read from the accepted row by ID (never from the new editor). One polite region speaks for a save; skip, edit and undo announcements are translated |
| Result counts up from zero | `WorkoutSummary` `MotionNumber from={0}` | Review → “0 · 0 · 0” → count up | Accepted totals on the first visible frame (sampled for 2.5 s: one value, never 0). “1 minutes” → “1 minute” |
| Start → Resume collapse | `editorial.jsx` Home hero | Starting today’s session swapped the photo hero for a ~80 px Resume bar | Same photo container stays, with “SESSION IN PROGRESS”, sets logged and Resume workout (same accessible name as before). The compact bar remains for drafts of other days |
| Progress sub-tab blank frame | `settleInPlace` (`motion.jsx`) + `useSectionReveal` scope | Strength content at opacity 0 on its first frame, and the screen reveal re-ran per sub-tab | One owner per change: sub-tabs no longer replay the screen reveal; the in-place swap starts at 0.4 opacity / 4 px. Minimum sampled opacity 0.4 |
| Demonstration pushes the form away | `details.logger-demo` | Opening it moved Log set from 612 to 877 px (off screen at 812) | Media is bounded (`clamp(132px, 24dvh, 200px)`, `object-fit: cover`) and opening scrolls just enough to keep Log set above the dock, never hiding the toggle under the header. 812: toggle 84 px, Log set 652–710 (dock 722). 667: toggle visible; Log set one short scroll away |
| `target[key] || 1` in the Nutrition glance | `nutrition-home.jsx` | A missing target drew a full bar and “30/undefinedg” | No target: empty bar and the logged amount only |
| Ring first frame | `Ring` (`ui.jsx`) | Counted from 0 on first hydration | Real value first; only genuine changes animate. Geometry (r 35, 2π r ≈ 219.9) unchanged |
| Entrances | `useSectionReveal` | 14 px travel, 55 ms steps for every section | ≤ 6 px, 0/35/70 ms for the first three, once per screen |
| Press scale | `--press-scale` | 0.97 / 0.98 on the logger primary | 0.985 everywhere standard; steppers keep their own response |

**Not changed (and why).** Header collapse (item 12): no collapsing header exists and adding
one touches every screen’s layout and many visual tests; left for a dedicated pass. Haptic
policy (item 11): audited the existing priority (record → exercise complete → set) and the
single invalid-form guard; no duplicate intent was found in the paths changed here, so no
haptic code was changed. The `Ring` bump on any increase is unchanged. Frame-time budgets
(8.3/16.7 ms) were not measured on a device; desktop Chrome sampling is not evidence of iOS
cadence.

## Phase 4 — Arabic, accessibility, the iOS keyboard and release checks

Automated checks: `tests/master-brief-release.spec.js`.

| Defect | Owner | Before | After |
| --- | --- | --- | --- |
| Arabic macros truncate (protein 118/180 g, carbs 175/280 g, fat 50/75 g) | `NutritionGlance` + `refresh.css` | One `nowrap` line with ellipsis: protein, carbs and fat cut off at 320 px; protein and carbs at 375 px | Label above value; the value is one isolated unit (`<bdi>`, no-break space before the unit). Nothing clipped at 320 or 375 px in Arabic dark; English light unchanged in meaning |
| Untranslated “kcal … remaining”, “entry/entries” | `CoachNutritionHome` | Raw English strings left to DOM translation | `t()` for each, using the existing Arabic entries |
| Nutrition template: the same error twice and a lingering bubble | `NutritionTemplateEditor` | Inline field message plus the browser’s own validation bubble, which could stay over the closing sheet | Bubble suppressed for this form only (`onInvalidCapture`); each field keeps its single linked message (`aria-invalid`, `aria-describedby`); the first invalid field is focused once; required rules and submit blocking are unchanged; the existing invalid haptic still fires |
| Ask Avalen composer under the keyboard | `assistant.css` | Layer fixed to the full window; with the keyboard over the WebView (Capacitor has no Keyboard resize plugin here) the composer sat underneath | The layer follows the visible viewport already measured by `viewport.js` (no second listener); the sheet is a grid (header · transcript `minmax(0, 1fr)` · prompts · composer) bounded by that height; no bottom safe-area padding while the keyboard is open. With a 336 px keyboard emulated through those variables, composer and Send end at the visible edge and the transcript keeps its own scroll |
| Business blank → skeleton → data | `Suspense` fallback CSS (`motion-language.css`) | Placeholder bars and an infinite shimmer from the first frame | Space reserved at once; bars appear only after 180 ms pending, one 1.25 s shimmer, none with reduced motion. Per-frame sampling Chats → Business: the main area is never empty, the bottom bar never leaves |

| Controls left under the bottom bar | page scroller (`refresh.css`) | “Log planned Breakfast” could sit just under the bar while counting as on screen, so scroll-into-view did nothing and a tap reached the bar (reproduced 2 in 10 under load after Phase 1 moved it a few pixels) | `scroll-padding-block-end` on the real scroller while the bar is shown (16 px while the keyboard is open). 0 in 20 probe runs, 16/16 stress runs of the two affected suites |

**Reduced motion.** The new sample, the logger demo scroll and the route skeleton use the
existing `motionReduced()` / `[data-motion="reduced"]` / media-query paths; the sample CSS
has no animations of its own.

**Not changed.** RTL chart geometry and the logger’s `translateX(direction * 12)` were
inspected through the existing Arabic suites only; no defect was reproduced, so they were
left alone. Arabic-Indic digit input parsing was not changed (would alter validation).
At 320 px the Nutrition glance’s “Log food” / “Meal plan” buttons wrap to two lines (also
true before this work).

## Gates, checks and undo

| Gate | Status | Evidence |
| --- | --- | --- |
| 1 · Visual system and daily workflows | Pass | Commit 33fe382; one-tap paths (Start, Log set, Resume, Log food, Chat, coach Start review) in `master-brief.spec.js` |
| 2 · Sample and coach connection | Pass | Commit ebae40d; zero workspace writes and zero `/api/` requests across all three sample steps; Skip at every step; Back, double tap, blocked storage, replay; intake handoff measured as one change |
| 3 · Motion and handoffs | Pass (desktop Chrome) / unverified on iOS | Commit 92f97e0; per-frame sampling in `master-brief-motion.spec.js`. Frame-time budgets and ProMotion cadence not measured on a device |
| 4 · Arabic, accessibility, keyboard, release | Pass (desktop Chrome) / WebKit and device unverified | Phase 4 commit; `master-brief-release.spec.js`; full Chrome regression 252/252. WebKit could not launch (the Playwright WebKit build for this version is not installed; not downloaded). Keyboard checked by emulating the visible viewport, not on an iPhone |

**Tap counts (client, 375 × 812).** Start Workout 1 · Log set 1 · Resume 1 · Log food 1 ·
Chat 1 · Try the sample from Welcome 1 · Coach code path from Welcome 1 (was: Let’s go →
client → details → code). Coach: Start review 1.

**Final commands.** `pnpm build` ✓ · `pnpm test` 251 tests: 238 pass, 0 fail, 13 skipped ·
`pnpm exec playwright test --project=chrome` 252 passed (12.2 min) ·
`node --test tests/i18n.test.js` 6/6 · WebKit project: could not launch.

**Undo.** Each phase is one local commit on `ux-overhaul-phase-1` (nothing pushed):
`git revert <hash>` for one phase, newest first if reverting several — Phase 4 (this commit),
Phase 3 92f97e0, Phase 2 ebae40d, Phase 1 33fe382. No data, schema, server, persistence,
payment, PDF or export code changed; nothing to migrate back.
