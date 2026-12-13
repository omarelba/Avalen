# Avalen UX audit — Phase 1

Branch `ux-overhaul-phase-1`. Severity: **P0** blocker · **P1** major · **P2** polish.
Status: **Fixed** (in this branch), **Verified OK** (checked, no change needed), **Open** (planned
for a later phase or needs a decision).

How this was checked: the issues listed in the developer handoff were each traced to the code and
reproduced; the changed screens were then checked in an isolated browser profile at phone size
(390×844) against the demo workspace. A full persona walk-through on real iPhones in all four
EN/AR × dark/light combinations is part of Phase 7 and has not been done yet. Haptics can only be
confirmed on a real iPhone (the simulator and browser have none).

| # | Screen | Role | Issue | Why it hurts the user | Sev | Fix | Status |
|---|---|---|---|---|---|---|---|
| 1 | Welcome, sign-up, sign-in and every screen | Both | **No haptic on Let's go** (and on most buttons). Root cause: haptics were only fired by the few handlers that called them by hand; the generic `Button` never did. The plugin was also loaded lazily on the first haptic, so the first one after launch could arrive late. | The first tap in the app feels dead; the app feels less native than it is. | P0 | `installTapHaptics()` (haptics.js) runs at launch, before sign-in, and gives every control a light tap through one document listener. Text-field labels, disabled controls and duplicate label→input clicks are skipped; a control's own selection tick right after it is coalesced. The native plugin is warmed at launch. No-op in the browser. | Fixed — needs a real-iPhone check |
| 2 | Home, Nutrition, coach Home, Business, More | Both | **Assistant button covers content**: Meal plan, Message, list chevrons, payment amounts, the Arabic language button, Review nutrition. | Controls under it can't be tapped; numbers can't be read. | P1 | The button now steps aside whenever a control, text, icon or image is underneath it (checked when scrolling stops, on resize and every 0.7 s) and returns once the space is clear. Works for both sides (RTL puts it bottom-left). The button itself is unchanged. | Fixed |
| 3 | App-wide | Both | **Mixed spelling**: "Programs" tab vs "Programme", "Programme builder", "Edit programme", "Customise", "Favourites", "Colour theme". | Looks unfinished; terms look like different things. | P1 | One convention: **US English** (the tab already said "Programs"; "Realize your potential"). 44 visible strings changed (Program, Customize, Favorites, Color, personalized, labeled…). Arabic already uses one word (برنامج); old English keys are kept in the Arabic files so records saved with the old wording still translate. Code identifiers and CSS class names are unchanged. | Fixed |
| 4 | Check-in → weight (and any ruler typed value) | Client | **"77,8 kg"** in the check-in while the rest shows "77.8 kg". Number inputs follow the browser's region. | Inconsistent numbers; a comma can read as a different value. | P1 | Typed decimals are text fields with the decimal keypad: a comma or Arabic digits are read as the same value, and the app always shows a point (`decimal.js`). Range checks still happen in the check-in model. | Fixed |
| 5 | Check-in settings, payments, any date field | Coach | **Dates in two formats**: native date fields show "17/09/2026" next to the app's "Dec 5". | Inconsistent and ambiguous (17/09 vs 09/17). | P1 | `Field` date inputs show the date in the app's format ("Sep 17, 2026", Arabic in Arabic); the native picker still opens on tap. | Fixed (fields built with `Field`; a few raw date inputs in less-used editors remain — Open, P2) |
| 6 | Clients → Awaiting plan | Coach | A client with no plan showed **"—% Training"** and a green **"On track"**. | Contradicts itself; a coach could miss that the client is waiting. | P1 | No plan → no percentages ("—"), an amber status saying what's missing ("Training and nutrition not sent yet"), and excluded from the On track filter. | Fixed |
| 7 | Clients → Awaiting plan | Coach | **Row chevron drops onto its own line** under the name. | Looks broken. | P1 | The "New · No plan sent" badge became the card's first child, so the row's `:first-child` layout rule stopped matching; now `:first-of-type`. | Fixed |
| 8 | Program builder | Coach | Every exercise had a **"No video" chip** and a full white **"Add form video"** button. | Many identical primary buttons compete with "Save program"; the screen feels noisy and judgemental about optional videos. | P1 | Only "Video ready" shows a chip; "Add form video" is a secondary outline button. | Fixed |
| 9 | Check-in settings | Coach | Dropdown truncated: **"Every 7 days after sub…"**. | Coach can't read the option. | P1 | Options shortened ("7 days after each check-in") and the scheduling fields stack full width. | Fixed |
| 10 | Check-in settings | Coach | Developer wording: **"External push and email need a delivery service."** | Jargon; reads like an error. | P1 | "When a check-in is due, your client sees a reminder in their Avalen app." (true today: in-app only). | Fixed |
| 11 | More → Coach code | Coach | Demo showed "Your code appears here once you sign in". | Unclear whether something is broken. | P1 | Signed-in coaches already get the code with Copy, Share and Get a new code (verified in `CoachCode.jsx`). The demo text now says that plainly and that the demo has no code (no fake code invented). | Fixed |
| 12 | Coach Home → review card | Coach | "Message" was a small text link cramped beside "Review check-in"; "Review options" a tiny disclosure. | Hard to tap; secondary actions easy to miss. | P1 | "Message" is a 44 pt secondary button with an icon; the primary keeps its label on one line; the options row is a full-height (44 pt) row. | Fixed |
| 13 | Clients filters | Coach | **Filter set changed** depending on data ("Awaiting plan" appeared and disappeared). | The coach can't build a habit; tabs jump. | P1 | The filter set is now fixed: All · Awaiting plan · Needs attention · On track · Check-in due · Ending soon · Paused (scrollable, clear selected underline). Phase 3 renames "Awaiting plan" to "New". | Fixed |
| 14 | Clients filters | Coach | Count stuck to the label: **"Awaiting plan1"**. | Reads as a typo. | P2 | Same count pill as the review-queue tabs on every tab row. | Fixed |
| 15 | Coach Home → review queue | Coach | "6 clients in this view" was **not translated** in Arabic (hard-coded "client/clients"). | Mixed languages in the Arabic app. | P1 | Proper translated strings with the count. | Fixed |
| 16 | Chats list | Coach | Check that real previews show the latest message, sender and time. | — | P2 | Verified: latest message, "You:" for the coach's own, unread count. Added: today's messages show the time instead of the date. | Fixed |
| 17 | Program builder / plan editors | Coach | Static **"Changes are up to date"** save status. | Doesn't reassure while editing. | P2 | Live autosave status — Phase 3.5. | Open |
| 18 | Settings | Both | No **Haptics on/off** setting. | Some people prefer no vibration. | P2 | Phase 2 (haptic tokens + setting, on by default). | Open |
| 19 | Dense screens (Home, Clients) | Both | With item 2 the assistant button is hidden more often on dense screens. | Fewer chances to open the assistant. | P2 | Consider a dedicated place for it in Phase 2/3; ask before changing it. | Open — decision |
| 20 | Whole app | Both | Persona walk-throughs (new client, returning client, new coach, busy coach) on iPhone SE → Pro Max and desktop, EN/AR × dark/light. | — | — | Phase 7 checklist. | Open |
| 21 | Workout logger, water | Client | The logger's weight/reps and the water amount are still number inputs, so a browser set to a comma region would show "62,5" there. The steppers are the main way in; typing is rare. | Same inconsistency as item 4, less visible. | P2 | Move to the same decimal text field as the check-in. | Open |

## Notes
- **Notifications**: push and email have no delivery service configured, so reminders are in-app
  only. Nothing in the copy now suggests otherwise.
- **Analytics** (Phase 4 events): no analytics service is configured.
- **Source videos** for Phase 4 are in `videos-to-use/` (git-ignored); only compressed versions will
  be committed.
