# Chat upgrades (UX overhaul Phase 5)

What changed in coach ↔ client chat, where it's stored, and what was deliberately left out.

## Added

| Feature | Where | Stored |
| --- | --- | --- |
| Profile photos (coach and client) | You / More → Profile photo; shown in chat header, chat list, Clients, Home, review mode, contact info | Private media upload (`purpose: 'profile'`), referenced as `coach.photo` / `client.photo` `{id, type}`. A client can set only their own photo; the server validates the reference. |
| Contact info | Tap the name in a chat header, or the ⓘ button | — (reads existing records): photo (tap to enlarge), role and goal, phone and email with copy, coach-only "Open profile", photos and videos, documents, links, starred messages, shared intake and check-ins |
| Unread divider | Opening a chat with unread messages starts at "N unread messages" | Snapshot taken when the chat opens, before messages are marked read |
| "Jump to latest" count | Shows how many messages arrived while you were reading earlier ones | — |
| Search in a chat | 🔍 in the chat header, or Contact info → Search | — Highlights matches, steps through them newest first (Enter or the arrows) |
| Links | `http(s)` links in messages open in the browser (`rel="noopener noreferrer"`) | — No link previews: those would make the server fetch third-party pages |
| Starred messages | Press and hold (or right-click) a message → Star / Unstar | `message.starred[role] = true`. Stars are personal: the server only lets you change your own, and a new message can't arrive pre-starred. Messages stay otherwise immutable. |
| PDF documents | ＋ → Document (PDF, up to 20 MB) | Private media upload, shown as a file chip that opens the PDF |
| Chat wallpaper | Contact info → Wallpaper | This device only (`localStorage: avalen.chat.wallpaper.v1`): six presets, six colours, your own photo (downscaled to 1080 px), dim 0–70%, for this chat or all chats. Never uploaded. |
| Pin, mute, archive (coach) | "…" on each row in Chats, or Contact info → Mute | `coach.chatPrefs = {pinned, muted, archived}` on the coach's workspace. Stripped from what clients receive. Muted chats don't count towards the Chats badge; archiving hides a chat without touching its messages. |

Broadcast already exists: Clients → Select → Message.

Arabic is provided for every new string; layouts mirror in RTL.

## Not built, and why

- **Typing indicator, online / last seen, delivered ticks:** need a realtime channel (WebSocket or SSE); the server only has request/response sync today. Sent and read ticks already exist.
- **Push notifications and quick reply from a notification:** no push service is configured (see the project's rule on unconfigured integrations).
- **Link previews:** the server would have to fetch arbitrary third-party URLs (privacy and SSRF risk).
- **Edit, delete for everyone, forward:** messages are immutable history by design; changing that is a product decision.
- **Block / report, privacy controls:** every chat is a private coach ↔ client relationship the coach manages through membership.
- **Message pagination and an offline send queue:** larger sync changes, best done with the realtime channel.

## Tests

- `tests/chat.test.js`: stars are personal, a new message can't be starred, a client can set only their own valid profile photo, `chatPrefs` never reaches a client.
- `tests/chat-plus.spec.js`: unread divider, link attributes, search highlight, star / unstar, contact info, per-chat wallpaper, pin / mute (badge) / archive.
