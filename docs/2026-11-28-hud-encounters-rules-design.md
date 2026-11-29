# HUD: Encounters and Rules panels — design

Status: APPROVED (Ian, 2026-11-28). Built 2026-11-28; Callisto and double-click tests pending.
Extends the approved HUD v1 (`docs/2026-11-22-dm-hud-design.md`). It replaces the roadmap's
separate "rules lookup" tool with two HUD panels, per Ian's answers below.

## Decisions from Ian (2026-11-28)

- Encounters and the rules viewer are **new HUD panels**, not a separate page.
- Spells come from **Spells — Unified Library (Pilot)**.
- Full text is **baked for offline use, with a live fallback**: a separate, slow build copies
  every description, and a card with no text yet fetches it when opened while online.

## Sources (token access checked 2026-11-28)

| Panel | Source | Rows | Content |
| --- | --- | --- | --- |
| Encounters | Brackenwall — City Encounters (Noti; DB `57efe8ecae8f83a99efe813a39edecd1`) | 24 | All in fields |
| Encounters | Brackenwall — Building Index (DB `426fe8ecae8f81818095cd361b60ac4d`) | 856 | Fields. Only the ~12 buildings that encounters link to are read |
| Rules | Spells — Unified Library (Pilot) (DB `448fe8ecae8f82cdb21f81d5168a8f54`) | 483 | Stats in fields, text in body |
| Rules | Open5e Items (DB `425fe8ecae8f81219220e0ae2e363de6`) | 203 | Fields plus a short body |
| Rules | Open5e Bestiary (DB `425fe8ecae8f81939e8ffc2c6ac8171a`) | 331 | Stats in fields, actions in body |

Reading all rows takes about 21 calls and under 10 s. The bodies take about 1,000 calls,
roughly 6–8 minutes at Notion's rate limit, which is why they are built separately.

## Encounters panel (key 7)

- **Card list** sorted by Card ID. Each card has a Ready/Draft badge, Location, Style, Table
  Time, and linked building (Building ID, street, venue, use) when there is one.
- **Card body**: Hook, Approaches and Possible Outcomes, with Situation set apart as
  DM-only. Every card links to its Notion row.
- **Filters**: All / Roaming d12 / Building cards, plus a search box.
- **Roll d12** picks 1–12 at random on this device, then shows and opens the matching
  roaming card. A short roll history lasts for the session only.
- **Writes nothing.** Rolling or opening a card does not mark it played, change canon or move
  the clock (Noti's boundary). Actual outcomes go in session records, as now.
- **Data:** part of the main snapshot and Refresh. It adds about 14 calls (24 rows, plus the
  linked building pages).

## Rules panel (key 8)

- Tabs: **Spells · Items · Bestiary**, each with its own search box.
- **Filters:** spells by level and class; items by category, magic and rarity; bestiary by CR
  and type. The list shows the first 100 matches and says "100 of N" when there are more.
- **Card:** a stat line from the fields, then the full text from the body:
  - spells: level, school, casting time, range, components, duration, concentration and ritual;
  - bestiary: AC, HP, speed, ability scores, CR and XP;
  - items: category, cost, weight, damage, AC, rarity and attunement.
  Each card links to Notion.
- **Spells pilot labels:** each card shows Edition, Preferred Source and Match Status. Only
  26 of 483 rows are verified matches, and the HUD says so; it does not hide or fix them.
- **Items gap:** the panel says that only the 203 Open5e SRD items are imported (the magic
  items are not; items consolidation is paused).
- **Writes nothing.**

## Rules data: bake plus live fallback

- New `npm run rules` writes `hud/data/rules.js` (git-ignored). This file holds D&D Beyond
  text, so it never goes in the public repo.
- **Incremental:** the script reads the previous `rules.js` and re-fetches a page body only
  when that page's last-edited time changed. The first run is slow (6–8 min); later runs
  fetch only what changed.
- `--rows-only` builds lists and stats without bodies, in under 10 s, for a quick start.
- The HUD's Refresh button does **not** touch the rules, so Refresh stays fast.
- **Live fallback:** a card whose text is not baked fetches its page body when opened while
  online and keeps it for the session. Offline, it says "Text not downloaded yet — run
  `npm run rules`".
- If `rules.js` is missing, the Rules panel says how to build it; the other panels work as now.

## Non-goals

No encounter state, "played" marks or write-back. No building map or pins (that is the
interactive map tool). No initiative or combat tracking. No editing rules data. No player view.

## Build outline (plan to follow approval)

1. `lib/rows.js`: database query with pagination, plus typed property readers. Tested with
   fakes.
2. Encounters added to `buildSnapshot`, with the linked building pages joined. Encounters panel
   and Roll d12.
3. `scripts/build-rules.js`: rows, incremental bodies, and `--rows-only`.
4. Rules panel: tabs, search, filters, cards, live fallback.
5. Checked in Chrome as before, then docs and a Comms note to Noti answering her encounter
   access check.

## Verified (2026-11-28, Jupiter, Windows Chrome served from localhost)

- 76 unit tests pass.
- Snapshot: 24 encounters, 12 on the roaming d12, all 12 linked buildings readable.
- Rules build: 1,017 entries; the full text fetch took 214 s, and a re-run reused everything in about 3 s.
- Encounters panel: the filters and search work; Roll d12 opened the matching roaming card;
  the DM-only Situation section shows.
- Rules panel: counts 483/203/331, search, filters and the 100-match cap work; cards show stats
  and full text, with no unsupported blocks.
- With a card's text removed in memory, the live fallback fetched it from Notion in 0.6 s.
- No console errors, and the existing panels still render.
- Change during build: spell summaries show the edition, because the Unified Library has
  same-name spells (for example two Fireball rows).
- Not verified: double-click (`file://`) and Callisto. Magic items: none in Open5e Items
  (as expected).
