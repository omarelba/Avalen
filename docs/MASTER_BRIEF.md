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
