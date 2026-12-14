# Coach journeys (UX overhaul Phase 3)

The coach's daily jobs, where each one lives now, and how many taps it takes, starting from coach Home after the app opens. A "tap" is one press. Typing doesn't count.

## Principles applied

- **One clear place per job.** Home answers "what needs me right now?". Clients is the full list. A client's profile is everything about one person.
- **Act where you are.** A new member's welcome, intake review and first check-in schedule open as sheets on Home. Check-in reviews and message replies happen inside review mode.
- **Never lose your place.** Sheets close back to the same scroll position. Review mode keeps its list fixed while you work. Drafts in the builders save on the device after every change, and the save bar shows "Draft saved · just now".
- **Same patterns everywhere.** These patterns repeat across screens:
  - avatar, name, then a status line;
  - one primary button per row;
  - a success haptic and toast only after the save is acknowledged;
  - text stays in place if a save fails.

## Daily jobs: before and after

| Job | Before (path, taps) | After (path, taps) |
|---|---|---|
| See what needs me today | Home, then expand Review queue, then pick a type tab: **2** | Home summary line plus To do today: **0** |
| Review the next check-in | Home queue row, Check-ins tab, open check-in, Mark reviewed: **4** | Start review, Mark reviewed: **2** |
| Review every check-in and message in a row | Per item: open client, tab, act, back to Home: **~4 per item** | Start review, then one tap per item (Mark reviewed / Send reply / Done for today): **1 + 1 per item** |
| Reply to an unread message | Chats, conversation, type, Send: **3** | Start review (message item), type, Send reply: **2**; or Chats as before |
| Onboard a new client: review intake | Clients, find client, Overview, scroll to intake, Mark reviewed: **4** | Home New members card, Review intake, Mark reviewed: **2** |
| Onboard a new client: send welcome | Chats, find client, type, Send: **3** | New members card, Send welcome message, Send welcome: **2** (text prefilled) |
| Onboard a new client: send plan | Clients, Awaiting plan tab, client, Plan: **3** | New members card, Send plan: **1** (opens Plan tab) |
| Onboard a new client: schedule first check-in | Clients, client, More, Check-ins, Schedule, Save: **5** | New members card, Schedule first check-in, Save: **2** |
| Share my coach code | More, Coach code: **2** | Quick action Share coach code: **1** |
| Create a program | Programs, Create: **2** | Quick action Create program (builder opens directly): **1** |
| Request payments | Business, Payments: **2** | Quick action Request payments: **1** |
| Message the same thing to several clients | One chat at a time: **3 per client** | Clients, Select, tick each, Message, Send: **3 + 1 per client** (delivered as separate private chats) |
| Assign a template to several clients | One client at a time: **4 per client** | Clients, Select, tick each, Assign template, Assign: **3 + 1 per client** |
| Find clients who need me | Clients, Needs attention tab: **2** | Clients, Sort, Needs me first: **3**; or the Needs attention tab: **2** |
| Write a private note about a client | Not available | Client, Overview, Private notes, Save notes: **2** |

Every daily job is now 3 taps or fewer, except the per-client part of bulk actions, which is one tap per client.

## What changed, by screen

- **Home**
  - A greeting with a one-line summary ("1 new client · 2 check-ins to review · 3 unread"), or "You're all caught up."
  - New members come first.
  - "To do today" lists items in order of urgency. Each row has one button to the exact place, and resolved items disappear.
  - Start review opens review mode.
  - Quick actions: Share coach code, Create program, Request payments.
  - Coaching insights and client progress stay as collapsed sections. Customize still shows, hides and reorders every section.
  - The existing "Your review queue" (by type: check-ins, messages, technique, with inline review cards) stays below, unchanged. Customize can hide it.
- **New members**
  - Who counts: anyone who joined in the last 14 days (`NEW_MEMBER_DAYS` in `coach-today.js`) or is still waiting for a plan.
  - Each card shows the join date, goal, the "New · No plan sent" badge and a progress ring.
  - The checklist reads the real records: intake reviewed, a coach message sent, training and nutrition set, a check-in schedule.
  - A member leaves the list when every step is done, or when the coach taps "Mark as onboarded" (stored privately as `onboardedAt`).
  - A count badge appears on the Home and Clients tabs, and the notifications panel lists new members.
- **Review mode**
  - Shows one item at a time with "N left", a progress bar, and the client's training, nutrition, weight and last check-in.
  - Check-ins and messages are handled inline; other items open their place or are marked "Done for today".
  - Skip moves on. Each completed item gets a check animation and a success haptic, and the last one gets a celebration.
- **Clients**
  - Filters: All · New · Needs attention · On track · Check-in due · Ending soon · Paused.
  - Sort options: Date added (default, the order you added them), Needs me first, Name, Last active, Newest first, Lowest adherence.
  - Each row shows last activity and an unread count.
  - Select mode supports bulk Message and Assign template.
- **Client profile:** "Message {name}" and "Next review" stay at the top. Private notes on Overview are coach-only: the server already strips coach fields from the client's copy.
- **Builders:** the save bar shows live draft status ("Draft saved · just now", "Draft saved · 3 min ago") and, after publishing, "Your client sees the new version".

## Navigation check

The coach tab bar is unchanged: Home, Clients, Programs, Chats, Business, More. The handoff asks for approval before any tab change, so no tabs were added, removed or renamed. One proposal for later, not implemented: fold Business into More and promote Chats. That needs your approval first.

## Not done in this phase

- Swipe actions on client rows, and client tags.
- In the builder: superset grouping, "preview as client", and true autosave to the server. Drafts autosave on the device; publishing to the client is still an explicit Save.
- Bulk "request payments" and bulk "mark done". Payments aren't configured, so there is nothing real to request in bulk.
